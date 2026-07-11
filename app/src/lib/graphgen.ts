import Anthropic from "@anthropic-ai/sdk";
import { getChapters, getConcepts, getEvidence, getArtifacts, getTheory } from "./vault";
import { buildRefContent } from "./refdoc";
import type { Reference } from "./types";
import { getProfile, type Profile } from "./profile";

export type GraphGenEvent =
  | { type: "status"; text: string }
  | { type: "thinking"; text: string }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  | { type: "graph"; graph: { nodes: any[]; edges: any[] } };

const SCHEMA = {
  type: "object",
  properties: {
    nodes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          kind: { type: "string", enum: ["chapter", "section", "concept", "claim", "evidence", "idea", "theory"] },
          ref: { type: "string" },
        },
        required: ["id", "label", "kind"],
        additionalProperties: false,
      },
    },
    edges: {
      type: "array",
      items: {
        type: "object",
        properties: {
          source: { type: "string" },
          target: { type: "string" },
          label: { type: "string" },
        },
        required: ["source", "target", "label"],
        additionalProperties: false,
      },
    },
  },
  required: ["nodes", "edges"],
  additionalProperties: false,
};

const buildSystem = (p: Profile) => `당신은 이 연구${p.topic ? ` "${p.topic}"` : ""}의 구조를 온톨로지 그래프로 설계하는 전문가다.
주어진 실제 장·개념·실증·아이디어·이론 목록을 바탕으로 카드(노드)와 관계(엣지)를 생성한다.
- node.kind: chapter(장) | section(섹션) | concept(개념) | claim(주장) | evidence(실증) | idea(아이디어) | theory(이론)
- 실제 목록 항목은 제공된 ref 경로를 정확히 채운다. 새로 만든 주장/섹션 카드는 ref 없이 둔다.
- node.id 는 n1, n2, … 로 부여하고, edge.source/target 은 반드시 그 id 를 사용한다(라벨 아님).
- edge.label 은 의미 관계: 도출한다 / 정의됨 / 근거가 된다 / 검증 대상 / 반박한다 / 다음 / 포함한다 등.
- 사용자 지시를 우선 반영한다. 과하게 많이 만들지 말고 핵심 구조 위주(노드 6~24개).`;

// 단일 논문을 온톨로지 그래프로 — 논문 내부 요소(개념·주장·결과·이론)를 카드로
const SYSTEM_REF = `당신은 단일 학술 논문을 온톨로지 그래프로 구조화하는 전문가다. 주어진 논문(PDF 원문 또는 메타데이터)에서 핵심 요소를 카드(노드)로, 그 사이의 의미 관계를 엣지로 만든다.
- node.kind: concept(핵심 개념) | claim(주장/핵심 발견) | evidence(실증/실험 결과) | theory(이론/수식/모델) | section(문제정의·방법 등 구성요소)
- 논문의 문제 정의·방법론·핵심 개념·주요 결과·기여·한계를 노드로 만든다. 이 노드들은 논문 내부 요소이므로 ref 는 비워둔다.
- node.id 는 n1, n2, … 로 부여하고, edge.source/target 은 반드시 그 id 를 사용한다(라벨 아님).
- edge.label 은 의미 관계: 도출한다 / 근거가 된다 / 검증한다 / 구성한다 / 개선한다 / 한계 / 다음 등.
- 핵심 위주로 노드 8~20개. 과하게 많이 만들지 말 것.`;

// 공유 스트리밍 코어
async function* runGraphGen(
  system: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  content: any[],
): AsyncGenerator<GraphGenEvent> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const client = new Anthropic();

  yield { type: "status", text: "AI가 그래프 설계 중…" };
  const stream = client.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 8000,
    thinking: { type: "adaptive", display: "summarized" },
    system,
    messages: [{ role: "user", content }],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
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
  const graph = JSON.parse(text);
  yield { type: "graph", graph };
}

// 전역: 논문 전체 구조(장·개념·실증·아이디어·이론)에서 그래프 설계
export async function* graphGenStream(instruction: string): AsyncGenerator<GraphGenEvent> {
  yield { type: "status", text: "논문 구조(장·개념·실증) 수집 중…" };
  const [chapters, concepts, evidence, artifacts, theory] = await Promise.all([
    getChapters(), getConcepts(), getEvidence(), getArtifacts(), getTheory(),
  ]);

  const lines: string[] = ["[장 chapter]"];
  chapters.forEach((c) => lines.push(` ref:${c.file} | Ch${c.number} ${c.title}`));
  lines.push("[개념 concept]");
  concepts.forEach((c) => lines.push(` ref:${c.file} | ${c.term} (${c.term_ko ?? ""})`));
  lines.push("[실증 evidence]");
  evidence.forEach((e) => lines.push(` ref:_data/evidence/${e.package}.json | ${e.package} ${e.label ?? ""}`));
  if (artifacts.length) { lines.push("[아이디어 idea]"); artifacts.forEach((a) => lines.push(` ref:${a.file} | ${a.title}`)); }
  if (theory.length) { lines.push("[이론 theory]"); theory.forEach((t) => lines.push(` ref:${t.file} | ${t.title}`)); }

  const prompt = `${instruction || "논문의 장 구조와 핵심 개념을 카드로 만들고, 그 사이를 의미 관계 엣지로 연결해 그래프화하라."}\n\n=== 실제 항목 목록 (ref 경로를 정확히 그대로 사용) ===\n${lines.join("\n")}`;
  yield* runGraphGen(buildSystem(await getProfile()), [{ type: "text", text: prompt }]);
}

// 단일 논문: 논문 자체(PDF)에서 온톨로지 그래프 설계
export async function* graphGenStreamForRef(ref: Reference, instruction?: string): AsyncGenerator<GraphGenEvent> {
  yield { type: "status", text: ref.pdf ? "논문 원문(PDF) 읽는 중…" : "논문 메타데이터 읽는 중…" };
  const content = await buildRefContent(ref);
  content.push({
    type: "text",
    text: instruction?.trim()
      ? instruction
      : "이 논문 하나를 온톨로지 그래프로 구조화하라. 핵심 개념·주장·결과·이론을 카드로, 의미 관계를 엣지로.",
  });
  yield* runGraphGen(SYSTEM_REF, content);
}
