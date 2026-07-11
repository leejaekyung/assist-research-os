import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "./paths";
import { extractContentFromPath } from "./ingest";
import { collectReviews, type CollectedPaper } from "./openreview";

export type RubricEvent =
  | { type: "status"; text: string }
  | { type: "thinking"; text: string }
  | { type: "text"; text: string }
  | { type: "done"; savedPath: string; id: string };

const TEMPLATE = `=== 출력 형식 (이 구조를 그대로, 마크다운으로) ===
---
id: <kebab-case-id>
title: <루브릭 이름>
total: 100
focus: <이 평가가 무엇을 중심으로 보는지 한 줄>
persona: <평가자 페르소나 — 어떤 심사위원처럼 채점하는지>
---

# 채점 항목 (총 100점)

| 항목 | 배점 | 무엇을 보는가 |
|------|------|---------------|
| <항목1> | <점수> | <평가 관점> |
| ... (분야에 맞는 6~10개 항목, 배점 합 = 100) |

# 산출물 형식 (평가자는 이 구조로 출력한다)
1. 총점 / 100 + 한 줄 진단
2. 루브릭 점수표 (항목별 점수 + 근거)
3. 가장 큰 강점
4. Reviewer Attack Sheet — 예상 심사 비판
5. Weak Claim List — 과장된 주장 → 안전한 표현
6. Data Gap List — 실증/근거 부족 지점
7. Citation 정정 — 서지정보 의심 항목
8. Revision Priority Matrix — 우선순위(P0/P1/P2)

# 거버넌스 원칙 (§9)
- 인용을 지어내지 말 것. 라이브러리 근거와 일반지식 추정을 구분.
- 추정/실측 구분, 가상 데이터로 실증 주장하는 위반 적발.
- 비즈니스 수치와 학술 기여를 분리.`;

const SYSTEM = `당신은 학술 심사 루브릭(채점 기준) 설계 전문가입니다.
사용자의 요청(과 참고 문서가 있으면 그 분야/저널의 심사 관행)을 바탕으로, 해당 연구 유형에 맞는 채점 루브릭을 설계합니다.
- 항목과 배점은 그 분야에서 실제로 중요한 것에 맞춰 추정하세요(예: 공학 시스템 논문이면 알고리즘·실험·ablation 비중을, 이론 논문이면 기여·포지셔닝 비중을 키운다).
- 배점 합은 반드시 100. 항목은 6~10개.
- 출력은 지정된 마크다운 형식만. 설명 문장 없이 루브릭 파일 내용 그 자체를 출력하세요.`;

// 공통: 메시지로 루브릭을 스트리밍 생성하고 저장한다.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function* generateAndSave(client: Anthropic, content: any[]): AsyncGenerator<RubricEvent> {
  const stream = client.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 8000,
    thinking: { type: "adaptive", display: "summarized" },
    system: SYSTEM,
    messages: [{ role: "user", content }],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);

  let text = "";
  for await (const ev of stream) {
    if (ev.type === "content_block_delta") {
      if (ev.delta.type === "thinking_delta") yield { type: "thinking", text: ev.delta.thinking };
      else if (ev.delta.type === "text_delta") { text += ev.delta.text; yield { type: "text", text: ev.delta.text }; }
    }
  }
  await stream.finalMessage();

  let id = /^id:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? "";
  id = id.toLowerCase().replace(/[^a-z0-9가-힣-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (!id) id = `rubric-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`;
  const rel = `07_Reviewer_Defense/rubrics/${id}.md`;
  await fs.writeFile(safeJoin(rel), text, "utf8");
  yield { type: "done", savedPath: rel, id };
}

// 설명(+참고문서)으로 루브릭 추정 생성
export async function* rubricStream(instruction: string, sourcePath?: string): AsyncGenerator<RubricEvent> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const client = new Anthropic();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blocks: any[] = [];
  if (sourcePath) {
    yield { type: "status", text: "참고 문서 읽는 중…" };
    const { blocks: b } = await extractContentFromPath(sourcePath);
    blocks.push(...b);
  }
  yield { type: "status", text: "루브릭 초안 설계 중…" };
  const prompt = `${instruction}\n\n${sourcePath ? "위 참고 문서의 분야·심사 관점을 추정해 " : ""}이 요청에 맞는 채점 루브릭을 설계하라.\n\n${TEMPLATE}`;
  yield* generateAndSave(client, [...blocks, { type: "text", text: prompt }]);
}

// OpenReview 유사 논문의 실제 동료심사 리뷰에서 루브릭 합성
export async function* rubricFromReviewsStream(query: string): AsyncGenerator<RubricEvent> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  const client = new Anthropic();

  let papers: CollectedPaper[] = [];
  for await (const ev of collectReviews(query, { maxPapers: 8, maxReviewsPerPaper: 4 })) {
    if (ev.type === "status") yield { type: "status", text: ev.text };
    else papers = ev.papers;
  }
  const total = papers.reduce((a, p) => a + p.reviews.length, 0);
  if (total === 0) {
    throw new Error(`"${query}"에 대한 공개 리뷰를 OpenReview에서 찾지 못했습니다. ML/AI 분야 키워드로 다시 시도하세요 (OpenReview는 주로 ICLR·NeurIPS 등 AI 학회 리뷰를 공개합니다).`);
  }
  yield { type: "status", text: `총 ${papers.length}편 / 리뷰 ${total}개로 루브릭 합성 중…` };

  const corpus = papers
    .map((p, i) => `### 논문 ${i + 1}: ${p.title} (${p.venue})\n` + p.reviews.map((r, jx) =>
      `- 리뷰 ${jx + 1} | rating:${r.rating ?? "?"} soundness:${r.soundness ?? ""} contribution:${r.contribution ?? ""} presentation:${r.presentation ?? ""}\n  강점: ${r.strengths ?? r.summary ?? ""}\n  약점: ${r.weaknesses ?? ""}`).join("\n"))
    .join("\n\n")
    .slice(0, 40000);

  const prompt = `다음은 OpenReview에서 수집한 유사 논문 ${papers.length}편의 실제 동료심사 리뷰 ${total}개다.\n여기서 (1) 반복적으로 등장하는 평가 차원과 배점 관행, (2) 자주 지적되는 약점 유형을 분석해, 이 분야 심사 루브릭을 설계하라.\n루브릭 frontmatter의 source 필드에 "openreview: ${papers.length} papers, ${total} reviews, query=${query}"를 적어라.\n\n${corpus}\n\n${TEMPLATE}`;
  yield* generateAndSave(client, [{ type: "text", text: prompt }]);
}
