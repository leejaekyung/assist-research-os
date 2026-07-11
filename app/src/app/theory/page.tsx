import Link from "next/link";
import { getTheory } from "@/lib/vault";
import CreateButton from "@/components/CreateButton";

export const dynamic = "force-dynamic";

export default async function TheoryPage() {
  const notes = await getTheory();
  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Algorithm / Theory</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            글에 파묻힐 때, 핵심을 <b>수학·알고리즘 구조</b>로 정제. LaTeX 수식($...$, $$...$$) 실시간 렌더 + AI 정형화.
          </p>
        </div>
        <CreateButton kind="theory" label="새 이론/알고리즘" routeBase="/theory" />
      </div>

      <div className="mt-6 grid gap-2">
        {notes.map((n) => (
          <Link key={n.id} href={`/theory/${n.id}`} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors">
            <div className="flex items-center gap-3">
              <span className="text-[var(--accent)]">∑</span>
              <span className="font-medium">{n.title}</span>
              <span className="ml-auto text-xs text-[var(--muted)]">{n.created}</span>
            </div>
          </Link>
        ))}
        {notes.length === 0 && <p className="text-sm text-[var(--muted)]">아직 없습니다. &ldquo;새 이론/알고리즘&rdquo;으로 시작하세요 (수식 템플릿 포함).</p>}
      </div>
    </div>
  );
}
