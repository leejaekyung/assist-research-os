import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "./paths";
import { getKnowledge, getReferences, getConcepts } from "./vault";

export const SYNTH_PATH = "_data/knowledge-synthesis.md";

export type SynthEvent =
  | { type: "status"; text: string }
  | { type: "thinking"; text: string }
  | { type: "done"; updated: string };

const SYSTEM = `당신은 이 연구의 "누적 지식" 큐레이터다. 흩어진 지식 노트·문헌·개념을 하나의 살아있는 누적 지식 문서로 통합·갱신한다.
원칙:
- 기존 누적 지식을 **보존·정교화**하면서 새 자료를 통합한다. 처음부터 다시 쓰지 말고 발전시킨다.
- 중복은 합치고, 모순은 "⚠ 상충"으로 명시한다. 각 발견에는 출처(노트 제목/문헌)를 괄호로 표기한다.
- 데이터 거버넌스(§9): 미검증(verified=false) 문헌은 "(미검증)"으로 표기하고 단정하지 않는다. 추정/실측을 구분한다.
- 구조(마크다운):
  ## 핵심 테마
  ## 핵심 발견 (출처)
  ## 논문 장·개념과의 연결
  ## 미해결 질문 · 연구 갭
  ## 최근 추가/변경
- 한국어. 본문만 출력(frontmatter 제외).`;

async function read(rel: string): Promise<string> {
  try { return await fs.readFile(safeJoin(rel), "utf8"); } catch { return ""; }
}

export async function ensureSynthesis(): Promise<void> {
  const abs = safeJoin(SYNTH_PATH);
  try { await fs.access(abs); } catch {
    const today = new Date().toISOString().slice(0, 10);
    await fs.mkdir(safeJoin("_data"), { recursive: true });
    await fs.writeFile(abs, `---\ntitle: 누적 지식 (Knowledge Synthesis)\nupdated: ${today}\n---\n\n아직 누적 지식이 없습니다. 상단 **🔄 누적 갱신**을 눌러 지식 노트·문헌·개념을 통합하세요.\n`, "utf8");
  }
}

export async function* synthesizeStream(): AsyncGenerator<SynthEvent> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const client = new Anthropic();

  yield { type: "status", text: "지식 노트·문헌·개념 수집 중…" };
  const [notes, refs, concepts] = await Promise.all([getKnowledge(), getReferences(), getConcepts()]);

  const noteTexts: string[] = [];
  for (const n of notes) {
    const raw = (await read(n.file)).replace(/^---[\s\S]*?---\n/, "").trim().slice(0, 1500);
    noteTexts.push(`### [노트] ${n.title}\n${raw}`);
  }
  const refText = refs
    .filter((r) => r.title && r.title.indexOf("예시 참조문헌") < 0)
    .map((r) => `- ${r.verified ? "" : "(미검증) "}${(r.authors ?? []).join(", ")} (${r.year}). ${r.title}. — ${r.key_finding ?? ""}`)
    .join("\n");
  const conceptText = concepts.map((c) => `- ${c.term} (${c.term_ko ?? ""}) [${c.status}]`).join("\n");

  const existing = (await read(SYNTH_PATH)).replace(/^---[\s\S]*?---\n/, "").trim();

  yield { type: "status", text: `자료 통합 중… (노트 ${notes.length} · 문헌 ${refs.length} · 개념 ${concepts.length})` };

  const corpus = [
    "=== 기존 누적 지식 (이것을 보존·발전시켜라) ===",
    existing || "(없음 — 새로 작성)",
    "\n=== 지식 노트 ===",
    noteTexts.join("\n\n") || "(없음)",
    "\n=== 문헌 (라이브러리) ===",
    refText || "(없음)",
    "\n=== 핵심 개념 ===",
    conceptText || "(없음)",
  ].join("\n").slice(0, 60000);

  const stream = client.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 16000,
    thinking: { type: "adaptive", display: "summarized" },
    system: SYSTEM,
    messages: [{ role: "user", content: `아래 자료를 하나의 누적 지식 문서로 통합·갱신하라.\n\n${corpus}` }],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);

  let text = "";
  for await (const ev of stream) {
    if (ev.type === "content_block_delta") {
      if (ev.delta.type === "thinking_delta") yield { type: "thinking", text: ev.delta.thinking };
      else if (ev.delta.type === "text_delta") text += ev.delta.text;
    }
  }
  await stream.finalMessage();

  const updated = new Date().toISOString().slice(0, 10);
  const fm = `---\ntitle: 누적 지식 (Knowledge Synthesis)\nupdated: ${updated}\nsources: 노트 ${notes.length} · 문헌 ${refs.length} · 개념 ${concepts.length}\n---\n\n`;
  await fs.writeFile(safeJoin(SYNTH_PATH), fm + text.trim() + "\n", "utf8");
  yield { type: "done", updated };
}
