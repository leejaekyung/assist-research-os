import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "./paths";
import { extractContentFromPath } from "./ingest";
import { getConcepts, getReferences, getEvidence, getChapters } from "./vault";

export type EvalEvent =
  | { type: "status"; text: string }
  | { type: "thinking"; text: string }
  | { type: "text"; text: string }
  | { type: "tool"; label: string }
  | { type: "done"; savedPath: string; score: string };

const SYSTEM = `당신은 까다롭지만 공정한 공학 시스템 연구 심사위원입니다. 주어진 루브릭으로 원고를 채점합니다.
원칙:
- 주장(claim) ⟷ 방법(method) ⟷ 실험 증거(evidence)가 서로 맞물리는지를 중심으로 본다.
- 빈틈·반례·과장을 먼저 짚는다. 약한 부분은 약하다고 말한다.
- 데이터 거버넌스(§9): 인용을 지어내지 않는다. read_context로 사용자의 라이브러리(references/evidence/concepts/chapters)를 조회해 서지정보·실증 주장을 대조하고, 라이브러리 근거와 일반지식 추정을 구분한다. "가상 데이터로 실증을 주장"하는 정합성 위반을 최우선으로 적발한다.
- 출력은 한국어 마크다운. 루브릭이 지정한 산출물 형식을 정확히 따른다.`;

const TOOLS: Anthropic.Tool[] = [
  {
    name: "read_context",
    description: "사용자의 연구 라이브러리를 조회해 서지정보·실증 주장을 대조한다. kind=references|evidence|concepts|chapters",
    input_schema: {
      type: "object",
      properties: { kind: { type: "string", enum: ["references", "evidence", "concepts", "chapters"] } },
      required: ["kind"],
      additionalProperties: false,
    },
  },
];

async function readContext(kind: string): Promise<string> {
  if (kind === "concepts") {
    const cs = await getConcepts();
    return cs.map((c) => `- ${c.term} (${c.term_ko ?? ""}) [${c.status}]`).join("\n") || "(없음)";
  }
  if (kind === "references") {
    const rs = await getReferences();
    return rs.map((r) => `- [${r.verified ? "검증" : "미검증"}] ${(r.authors ?? []).join(", ")} (${r.year}). ${r.title}. ${r.venue ?? ""} doi:${r.doi ?? ""}`).join("\n") || "(없음)";
  }
  if (kind === "chapters") {
    const ch = await getChapters();
    return ch.map((c) => `- Ch${c.number} ${c.title} [${c.status}]`).join("\n") || "(없음)";
  }
  const ev = await getEvidence();
  return ev.map((e) => `## ${e.package} (${e.label})\n` + e.rows.map((row) => `  ${row.metric}: ${row.baseline}→${row.dfab} (${row.improvement}) [${row.data_type}] 근거:${row.source_file}`).join("\n")).join("\n") || "(없음)";
}

export async function* evaluateStream(targetPath: string, rubricPath: string): AsyncGenerator<EvalEvent> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const client = new Anthropic();

  yield { type: "status", text: "대상 원고 읽는 중…" };
  const { blocks } = await extractContentFromPath(targetPath);
  const rubric = await fs.readFile(safeJoin(rubricPath), "utf8");
  const rubricTitle = /^title:\s*(.+)$/m.exec(rubric)?.[1]?.trim() ?? rubricPath;

  yield { type: "status", text: "루브릭 적용 분석 시작…" };
  const prompt = `위 원고를 아래 루브릭으로 평가하라. 필요하면 read_context로 라이브러리를 조회해 서지정보·실증 주장을 대조하라.\n\n=== 루브릭 ===\n${rubric}`;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const messages: any[] = [{ role: "user", content: [...blocks, { type: "text", text: prompt }] }];
  let evalText = "";

  for (let i = 0; i < 8; i++) {
    const stream = client.messages.stream({
      model: "claude-opus-4-8",
      max_tokens: 16000,
      thinking: { type: "adaptive", display: "summarized" },
      system: SYSTEM,
      tools: TOOLS,
      messages,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    let turnText = "";
    for await (const ev of stream) {
      if (ev.type === "content_block_delta") {
        if (ev.delta.type === "thinking_delta") yield { type: "thinking", text: ev.delta.thinking };
        else if (ev.delta.type === "text_delta") { turnText += ev.delta.text; yield { type: "text", text: ev.delta.text }; }
      }
    }
    const final = await stream.finalMessage();
    messages.push({ role: "assistant", content: final.content });
    if (final.stop_reason !== "tool_use") { evalText = turnText; break; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const results: any[] = [];
    for (const block of final.content) {
      if (block.type === "tool_use") {
        const kind = (block.input as Record<string, unknown>).kind as string;
        yield { type: "tool", label: `🔎 라이브러리 대조 (${kind})` };
        results.push({ type: "tool_result", tool_use_id: block.id, content: await readContext(kind) });
      }
    }
    messages.push({ role: "user", content: results });
  }

  // 저장
  const base = (targetPath.split("/").pop() ?? "doc").replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9가-힣-]/g, "-").slice(0, 50);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const id = `eval-${base}-${stamp}`;
  const score = /(\d+)\s*\/\s*100/.exec(evalText)?.[0] ?? "—";
  const fm = `---\nid: ${id}\ntitle: 평가: ${base} (${rubricTitle})\ntarget: ${targetPath}\nrubric: ${rubricPath}\nscore: ${score}\ndate: ${new Date().toISOString().slice(0, 10)}\nstatus: action-required\n---\n\n`;
  const rel = `07_Reviewer_Defense/${id}.md`;
  await fs.writeFile(safeJoin(rel), fm + evalText, "utf8");

  yield { type: "done", savedPath: rel, score };
}
