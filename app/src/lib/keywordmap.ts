import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "./paths";
import { getReferences, getConcepts } from "./vault";
import { buildRefContent } from "./refdoc";
import type { Reference } from "./types";
import { getProfile, researcherRef, researchContext, type Profile } from "./profile";

export const KMAP_PATH = "06_Figures_Tables/keyword-map.json";

// 논문별 키워드 맵 저장 위치 (전역 맵과 분리된 폴더)
export const KMAP_REF_DIR = "06_Figures_Tables/keyword-maps";
export function kmapPathForRef(refId: string): string {
  return `${KMAP_REF_DIR}/${refId}.json`;
}

export type KMapEvent =
  | { type: "status"; text: string }
  | { type: "thinking"; text: string }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  | { type: "done"; graph: { nodes: any[]; links: any[] } };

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
          weight: { type: "string", enum: ["1", "2", "3", "4", "5"] },
          cluster: { type: "string" },
        },
        required: ["id", "label", "weight", "cluster"],
        additionalProperties: false,
      },
    },
    links: {
      type: "array",
      items: {
        type: "object",
        properties: { source: { type: "string" }, target: { type: "string" } },
        required: ["source", "target"],
        additionalProperties: false,
      },
    },
    clusters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          journals: { type: "array", items: { type: "string" } },
        },
        required: ["name", "journals"],
        additionalProperties: false,
      },
    },
  },
  required: ["nodes", "links", "clusters"],
  additionalProperties: false,
};

const buildSystem = (p: Profile) => `당신은 ${researcherRef(p)} 연구의 키워드 네트워크 분석가다. ${researchContext(p)}
주어진 코퍼스(문헌 핵심발견·개념·누적지식)에서 핵심 키워드를 추출해 연구 지형을 보여주는 네트워크를 만든다.
- node: 키워드. weight=연구 내 중요도/빈도 1~5. cluster=주제군 이름(그 연구의 실제 주제군으로 명명). 같은 cluster끼리 색이 묶인다.
- link: 함께 등장하거나 의미적으로 강하게 연관된 키워드 쌍. node id 를 source/target 으로.
- 12~28개 노드. 너무 잘게 쪼개지 말고 연구를 대표하는 키워드로. 한국어/영어 혼용 허용.
- id 는 n1,n2,… 로 부여.
- clusters: 각 주제군(cluster)마다 그 분야의 연구가 실릴 만한 **적절한 학술지 2~4개**(journals)를 제안한다. 제공된 문헌의 venue 와 누적지식의 목표저널을 우선 참고하고, 실제 존재하는 저널명을 쓰되 적합성은 사용자가 검증해야 하는 제안임을 전제로 한다(지어내지 말 것). 모든 cluster 이름은 nodes 의 cluster 값과 정확히 일치시킨다.`;

// 단일 논문 키워드 맵 — 논문 자체(PDF/메타데이터)에서 개념 지형 추출
const SYSTEM_REF = `당신은 단일 학술 논문의 키워드 네트워크 분석가다. 주어진 논문(PDF 원문 또는 메타데이터)에서 핵심 키워드를 추출해 그 논문의 개념 지형을 네트워크로 만든다.
- node: 키워드. weight=논문 내 중요도 1~5. cluster=논문 내 주제군(예: "문제/배경", "방법론", "핵심 개념", "결과/성능", "기여/한계"). 같은 cluster끼리 색이 묶인다.
- link: 함께 등장하거나 의미적으로 강하게 연관된 키워드 쌍. node id 를 source/target 으로.
- 10~22개 노드. 너무 잘게 쪼개지 말고 이 논문을 대표하는 키워드로. 한국어/영어 혼용 허용. id 는 n1,n2,…
- clusters: 각 주제군마다 그 분야의 연구가 실릴 만한 학술지 1~3개(journals)를 제안. 논문의 게재처를 우선 참고하고 실제 존재하는 저널명을 쓰되, 적합성은 사용자가 검증해야 하는 제안임을 전제로 한다(지어내지 말 것). cluster 이름은 nodes 의 cluster 값과 정확히 일치시킨다.`;

interface KMapRaw {
  nodes: { id: string; label: string; weight: string; cluster: string }[];
  links: { source: string; target: string }[];
  clusters?: { name: string; journals: string[] }[];
}

// 공유 스트리밍 코어: 콘텐츠 블록을 받아 AI 로 맵을 만들고 savePath 에 저장.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function* runKeywordMap(content: any[], system: string, savePath: string): AsyncGenerator<KMapEvent> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const client = new Anthropic();

  yield { type: "status", text: "AI가 키워드 네트워크 구성 중…" };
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

  const raw = JSON.parse(text) as KMapRaw;
  const ids = new Set(raw.nodes.map((n) => n.id));
  const graph = {
    nodes: raw.nodes.map((n) => ({ id: n.id, label: n.label, weight: Number(n.weight) || 1, cluster: n.cluster })),
    links: raw.links.filter((l) => ids.has(l.source) && ids.has(l.target) && l.source !== l.target),
    clusters: raw.clusters ?? [],
  };
  await fs.mkdir(path.dirname(safeJoin(savePath)), { recursive: true });
  await fs.writeFile(safeJoin(savePath), JSON.stringify(graph, null, 2) + "\n", "utf8");
  yield { type: "done", graph };
}

// 전역(코퍼스 전체) 키워드 맵
export async function* keywordMapStream(): AsyncGenerator<KMapEvent> {
  yield { type: "status", text: "코퍼스(문헌·개념·누적지식) 수집 중…" };
  const [refs, concepts] = await Promise.all([getReferences(), getConcepts()]);
  let synth = "";
  try { synth = (await fs.readFile(safeJoin("_data/knowledge-synthesis.md"), "utf8")).replace(/^---[\s\S]*?---\n/, "").slice(0, 8000); } catch {}

  const refText = refs
    .filter((r) => r.title && r.title.indexOf("예시 참조문헌") < 0)
    .map((r) => `- ${r.title} [venue: ${r.venue ?? "?"}] :: ${(r.key_finding ?? "").slice(0, 180)}`)
    .join("\n");
  const conceptText = concepts.map((c) => `- ${c.term} (${c.term_ko ?? ""})`).join("\n");
  const corpus = `[개념]\n${conceptText}\n\n[문헌]\n${refText}\n\n[누적지식 요약]\n${synth}`.slice(0, 50000);

  const content = [{ type: "text", text: `다음 코퍼스로 연구 키워드 네트워크를 만들어라.\n\n${corpus}` }];
  yield* runKeywordMap(content, buildSystem(await getProfile()), KMAP_PATH);
}

// 단일 논문 키워드 맵
export async function* keywordMapStreamForRef(ref: Reference): AsyncGenerator<KMapEvent> {
  yield { type: "status", text: ref.pdf ? "논문 원문(PDF) 읽는 중…" : "논문 메타데이터 읽는 중…" };
  const content = await buildRefContent(ref);
  content.push({ type: "text", text: "이 논문 하나의 키워드 네트워크를 만들어라." });
  yield* runKeywordMap(content, SYSTEM_REF, kmapPathForRef(ref.id));
}

export async function getKeywordMap(): Promise<{ nodes: unknown[]; links: unknown[] } | null> {
  try { return JSON.parse(await fs.readFile(safeJoin(KMAP_PATH), "utf8")); } catch { return null; }
}

export async function getKeywordMapForRef(refId: string): Promise<{ nodes: unknown[]; links: unknown[] } | null> {
  try { return JSON.parse(await fs.readFile(safeJoin(kmapPathForRef(refId)), "utf8")); } catch { return null; }
}
