import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "./paths";
import { extractContentFromPath } from "./ingest";
import { SYNTH_PATH, ensureSynthesis } from "./synthesize";

export type NoteDomain = "research";

const NOTE_HEADING = "## 🤖 AI 자동 노트";

const SYSTEM = (_domain: NoteDomain) => `당신은 이 연구의 누적지식 큐레이터다.
주어진 '새 자료'에서 누적지식에 추가할 가치가 있는 **새롭거나 중요한 점만** 1~4개의 간결한 한국어 불릿으로 추출한다.
규칙:
- 이미 기존 누적지식에 있는 내용, 일반 상식, 사소한 세부는 제외한다. 정말 추가할 새 점이 없으면 아무것도 출력하지 마라(빈 출력).
- 각 불릿은 한 문장으로 핵심만.
- 추정과 사실을 구분하고, 출처에 없는 수치를 지어내지 마라.
- 출력은 불릿 목록만(각 줄 "- "로 시작). 설명·머리말 금지.`;

const stripFm = (s: string) => s.replace(/^---[\s\S]*?---\n/, "");

async function readVault(rel: string): Promise<string> {
  try {
    return await fs.readFile(safeJoin(rel), "utf8");
  } catch {
    return "";
  }
}

// 새 자료(blocks)에서 핵심점을 추출해 누적지식 문서에 날짜별로 추가. 추가된 불릿 배열 반환.
export async function appendAutoNote(
  domain: NoteDomain,
  label: string,
  blocks: Anthropic.ContentBlockParam[],
): Promise<string[]> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const synthPath = SYNTH_PATH;
  await ensureSynthesis();

  const existing = await readVault(synthPath);
  const existingBody = stripFm(existing).slice(0, 8000);

  const client = new Anthropic();
  const msg = await client.messages.create({
    model: "claude-opus-4-8",
    max_tokens: 800,
    system: SYSTEM(domain),
    messages: [
      {
        role: "user",
        content: [
          ...blocks,
          {
            type: "text",
            text: `=== 기존 누적지식 (중복 판단용) ===\n${existingBody || "(없음)"}\n\n위 '새 자료(${label})'에서 누적지식에 추가할 새롭거나 중요한 점만 불릿으로. 없으면 빈 출력.`,
          },
        ],
      },
    ],
  });

  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
  const bullets = text
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => /^[-•*]/.test(s))
    .map((s) => s.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
  if (!bullets.length) return [];

  const today = new Date().toISOString().slice(0, 10);
  const entry = `\n### ${today} · ${label}\n${bullets.map((b) => `- ${b}`).join("\n")}\n`;
  const next = existing.includes(NOTE_HEADING)
    ? existing.replace(NOTE_HEADING, `${NOTE_HEADING}\n${entry}`)
    : `${existing.trimEnd()}\n\n${NOTE_HEADING}\n${entry}`;
  await fs.writeFile(safeJoin(synthPath), next, "utf8");
  return bullets;
}

// 파일 경로 또는 직접 텍스트를 자료로 받아 자동 노트.
export async function autoNoteFromSource(
  domain: NoteDomain,
  opts: { path?: string; text?: string; label: string },
): Promise<string[]> {
  let blocks: Anthropic.ContentBlockParam[];
  if (opts.path) blocks = (await extractContentFromPath(opts.path)).blocks;
  else if (opts.text) blocks = [{ type: "text", text: opts.text }];
  else return [];
  return appendAutoNote(domain, opts.label, blocks);
}
