import { getEvidence } from "@/lib/vault";
import EvidenceClient from "@/components/EvidenceClient";

export const dynamic = "force-dynamic";

export default async function EvidencePage() {
  const evidence = await getEvidence();
  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold">Empirical Evidence</h1>
      <p className="text-sm text-[var(--muted)] mt-1 mb-6">
        5대 DFAB 패키지 실증 데이터. <span className="text-[var(--accent-2)]">실측</span> /{" "}
        <span className="text-yellow-400">추정</span> / <span className="text-red-400">미정</span>을 구분하고
        근거 파일·계산식을 함께 기록 (§9.2). 셀 편집 시 자동 저장.
      </p>
      <EvidenceClient initial={evidence} />
    </div>
  );
}
