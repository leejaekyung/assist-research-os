import Link from "next/link";
import { notFound } from "next/navigation";
import { getEvaluations, getRubrics } from "@/lib/vault";
import LiveEditor from "@/components/LiveEditor";

export const dynamic = "force-dynamic";

export default async function DefenseDoc({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [evals, rubrics] = await Promise.all([getEvaluations(), getRubrics()]);
  const doc = evals.find((e) => e.id === id) ?? rubrics.find((r) => r.id === id);
  if (!doc) notFound();
  const isRubric = rubrics.some((r) => r.id === id);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/defense" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">← 심사 평가</Link>
        <h1 className="font-medium">{doc.title}</h1>
        <span className="text-xs text-[var(--muted)]">{isRubric ? "루브릭" : "평가 결과"}</span>
      </div>
      <div className="flex-1 min-h-0">
        <LiveEditor path={doc.file} />
      </div>
    </div>
  );
}
