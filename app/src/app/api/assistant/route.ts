import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "@/lib/paths";
import { searchVault } from "@/lib/search";
import { getConcepts, getReferences, getChapters, getEvidence, getArtifacts, getKnowledge, getTheory } from "@/lib/vault";
import { getProfile, researcherRef, researchContext, type Profile } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface ChatMsg { role: "user" | "assistant"; content: string }

const buildSystem = (p: Profile) => `당신은 ${researcherRef(p)}의 연구 어시스턴트다. ${researchContext(p)}
이 연구 운영체제(Research OS)의 모든 지식을 도구로 검색·열람해 대화한다.
접근 가능한 지식: 아이디어(artifacts)·지식노트·문헌(references)·개념(concepts)·실증(evidence)·논문 장(chapters)·이론(theory)·누적지식(synthesis).

작업 방식:
- 질문에 답하기 전, **search_vault 로 먼저 관련 근거를 찾고**, 필요하면 read_doc 으로 해당 파일 전문을 읽어라. 전체 지형이 궁금하면 list_library 사용.
- 답변에는 **출처(파일 제목/경로)를 괄호로 표기**하라. 근거가 없으면 "라이브러리에 근거 없음"이라고 솔직히 말하라.
- 데이터 거버넌스(§9): 미검증(verified=false) 문헌은 단정 근거로 쓰지 말고 "(미검증)"으로 표시. 추정/실측을 구분. 인용을 지어내지 마라.
- 한국어로 간결하고 구조적으로. 연구를 발전시키는 통찰·연결·반론을 적극 제시하라.`;

const TOOLS: Anthropic.Tool[] = [
  { name: "search_vault", description: "vault 전체(아이디어·지식·문헌·개념·실증·논문·이론·누적지식)에서 키워드로 관련 자료를 검색한다.", input_schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false } },
  { name: "read_doc", description: "특정 파일의 전체 내용을 읽는다. path 는 search_vault 결과의 경로를 그대로 사용.", input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false } },
  { name: "list_library", description: "라이브러리 목록을 조회한다.", input_schema: { type: "object", properties: { kind: { type: "string", enum: ["references", "concepts", "chapters", "evidence", "artifacts", "knowledge", "theory"] } }, required: ["kind"], additionalProperties: false } },
];

async function execTool(name: string, input: Record<string, unknown>): Promise<string> {
  if (name === "search_vault") {
    const hits = await searchVault(String(input.query ?? ""));
    if (!hits.length) return "(검색 결과 없음)";
    return hits.slice(0, 14).map((h) => `[${h.module}] ${h.title} (${h.path})\n  ${h.snippets.slice(0, 2).join("\n  ")}`).join("\n\n");
  }
  if (name === "read_doc") {
    try {
      const c = await fs.readFile(safeJoin(String(input.path ?? "")), "utf8");
      return c.slice(0, 10000);
    } catch {
      return "(파일을 읽을 수 없음)";
    }
  }
  // list_library
  const kind = String(input.kind ?? "");
  if (kind === "references") return (await getReferences()).map((r) => `- [${r.verified ? "검증" : "미검증"}] ${(r.authors ?? []).join(", ")} (${r.year}). ${r.title}`).join("\n") || "(없음)";
  if (kind === "concepts") return (await getConcepts()).map((c) => `- ${c.term} (${c.term_ko ?? ""}) [${c.status}] → ${c.file}`).join("\n") || "(없음)";
  if (kind === "chapters") return (await getChapters()).map((c) => `- Ch${c.number} ${c.title} [${c.status}] → ${c.file}`).join("\n") || "(없음)";
  if (kind === "artifacts") return (await getArtifacts()).map((a) => `- ${a.title} [${a.status ?? ""}] → ${a.file}`).join("\n") || "(없음)";
  if (kind === "knowledge") return (await getKnowledge()).map((k) => `- ${k.title} → ${k.file}`).join("\n") || "(없음)";
  if (kind === "theory") return (await getTheory()).map((t) => `- ${t.title} → ${t.file}`).join("\n") || "(없음)";
  const ev = await getEvidence();
  return ev.map((e) => `## ${e.package} (${e.label})\n` + e.rows.map((r) => `  ${r.metric}: ${r.baseline}→${r.dfab} (${r.improvement}) [${r.data_type}]`).join("\n")).join("\n") || "(없음)";
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { messages?: ChatMsg[] };
  if (!body.messages) return Response.json({ error: "bad request" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: "ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요." }, { status: 500 });

  const client = new Anthropic();
  const system = buildSystem(await getProfile());
  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(o)}\n\n`));
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const messages: any[] = body.messages!.map((m) => ({ role: m.role, content: m.content }));
        for (let i = 0; i < 8; i++) {
          const stream = client.messages.stream({
            model: "claude-opus-4-8", max_tokens: 16000,
            thinking: { type: "adaptive", display: "summarized" },
            system, tools: TOOLS, messages,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
          } as any);
          for await (const ev of stream) {
            if (ev.type === "content_block_delta") {
              if (ev.delta.type === "thinking_delta") send({ type: "thinking", text: ev.delta.thinking });
              else if (ev.delta.type === "text_delta") send({ type: "text", text: ev.delta.text });
            }
          }
          const final = await stream.finalMessage();
          messages.push({ role: "assistant", content: final.content });
          if (final.stop_reason !== "tool_use") break;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const results: any[] = [];
          for (const b of final.content) {
            if (b.type === "tool_use") {
              const inp = b.input as Record<string, unknown>;
              const label = b.name === "search_vault" ? `🔎 검색: ${inp.query}` : b.name === "read_doc" ? `📄 열람: ${String(inp.path).split("/").pop()}` : `📚 목록: ${inp.kind}`;
              send({ type: "tool", label });
              results.push({ type: "tool_result", tool_use_id: b.id, content: await execTool(b.name, inp) });
            }
          }
          messages.push({ role: "user", content: results });
        }
        send({ type: "done" });
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message : String(e) });
      }
      controller.close();
    },
  });
  return new Response(sse, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
