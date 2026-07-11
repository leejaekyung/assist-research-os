import Anthropic from "@anthropic-ai/sdk";
import { getReferences, getConcepts, getChapters, saveReferences } from "./vault";
import type { Reference } from "./types";
import { getProfile, researcherRef, researchContext, type Profile } from "./profile";

export type RateEvent =
  | { type: "status"; text: string }
  | { type: "thinking"; text: string }
  | { type: "done"; refs: Reference[] };

const SCHEMA = {
  type: "object",
  properties: {
    ratings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          stars: { type: "string", enum: ["1", "2", "3", "4", "5"] },
          reason: { type: "string" },
        },
        required: ["id", "stars", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["ratings"],
  additionalProperties: false,
};

const buildSystem = (p: Profile) => `당신은 ${researcherRef(p)}의 문헌 평가자다. ${researchContext(p)}
각 참고문헌에 대해 (1) 이 연구와의 **관련성**과 (2) 그 논증에 대한 **중요도·영향력**을 종합해 1~5 별점을 매긴다.
- 5 = 핵심 직접 근거(이론/방법/실증의 기둥), 4 = 강한 관련, 3 = 보통(맥락·배경), 2 = 주변적, 1 = 거의 무관
- reason 은 한 문장(왜 그 점수인지, 어느 개념/장에 닿는지).
- §9 거버넌스: 피인용수를 지어내지 말 것. 영향력은 일반적 학술 중요도로 정성 평가. 미검증 문헌도 평가하되 불확실하면 reason에 표기.
- 제공된 모든 문헌 id 에 대해 평점을 반환하라.`;

export async function* rateRefsStream(): AsyncGenerator<RateEvent> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const client = new Anthropic();
  const system = buildSystem(await getProfile());

  yield { type: "status", text: "문헌·연구맥락 수집 중…" };
  const refs = await getReferences();
  const real = refs.filter((r) => r.title && r.title.indexOf("예시 참조문헌") < 0);
  if (!real.length) { yield { type: "done", refs }; return; }

  const [concepts, chapters] = await Promise.all([getConcepts(), getChapters()]);
  const context = [
    "핵심 개념: " + concepts.map((c) => c.term).join(", "),
    "논문 장: " + chapters.map((c) => `Ch${c.number} ${c.title}`).join(", "),
  ].join("\n");

  const list = real.map((r) => `- id:${r.id} | ${(r.authors ?? []).join(", ")} (${r.year}) ${r.title} — ${(r.key_finding ?? "").slice(0, 300)}`).join("\n");

  yield { type: "status", text: `${real.length}편 별점 평가 중…` };

  const stream = client.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 8000,
    thinking: { type: "adaptive", display: "summarized" },
    system,
    messages: [{ role: "user", content: `=== 내 연구 맥락 ===\n${context}\n\n=== 평가할 문헌 ===\n${list}\n\n각 문헌에 1~5 별점과 이유를 매겨라.` }],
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

  const parsed = JSON.parse(text) as { ratings: { id: string; stars: string; reason: string }[] };
  const byId = new Map(parsed.ratings.map((r) => [r.id, r]));
  const updated = refs.map((r) => {
    const rt = byId.get(r.id);
    return rt ? { ...r, relevance_stars: Number(rt.stars), relevance_reason: rt.reason } : r;
  });
  await saveReferences(updated);
  yield { type: "done", refs: updated };
}
