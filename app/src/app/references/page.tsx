import { getReferences } from "@/lib/vault";
import ReferencesClient from "@/components/ReferencesClient";

export const dynamic = "force-dynamic";

export default async function ReferencesPage() {
  const refs = await getReferences();
  return (
    <div className="p-8">
      <h1 className="text-2xl font-semibold">Literature Matrix</h1>
      <p className="text-sm text-[var(--muted)] mt-1 mb-6">
        문헌 매트릭스 — PRISMA식 스크리닝 로그 겸용. 셀을 직접 편집하면 자동 저장됩니다.
      </p>
      <ReferencesClient initial={refs} />
    </div>
  );
}
