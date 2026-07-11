import { getEvaluations, getRubrics } from "@/lib/vault";

export const dynamic = "force-dynamic";

// 채팅에 첨부 가능한 참조 문서 목록 (심사평 + 루브릭)
export async function GET() {
  const [evals, rubrics] = await Promise.all([getEvaluations(), getRubrics()]);
  return Response.json({
    evaluations: evals.map((e) => ({ label: `🧑‍⚖️ ${e.title}${e.score ? ` (${e.score})` : ""}`, path: e.file })),
    rubrics: rubrics.map((r) => ({ label: `▤ ${r.title}`, path: r.file })),
  });
}
