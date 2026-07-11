import Link from "next/link";
import { getGraphs } from "@/lib/vault";
import CreateButton from "@/components/CreateButton";

export const dynamic = "force-dynamic";

export default async function CanvasListPage() {
  const graphs = await getGraphs();
  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Ontology Canvas</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            팔란티어식 객체 그래프 — 카드(장·개념·주장·실증·아이디어)를 만들고 관계로 연결. 기존 항목 재사용 · 챕터 문단 링크.
          </p>
        </div>
        <CreateButton kind="graph" label="새 캔버스" routeBase="/canvas" />
      </div>

      <div className="mt-6 grid gap-2">
        {graphs.map((g) => (
          <Link key={g.id} href={`/canvas/${g.id}`} className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors">
            <span className="text-[var(--accent)]">⬡</span>
            <span>{g.title}</span>
            <span className="ml-auto text-xs text-[var(--muted)]">{g.nodeCount} 노드</span>
          </Link>
        ))}
        {graphs.length === 0 && <p className="text-sm text-[var(--muted)]">아직 캔버스가 없습니다. &ldquo;새 캔버스&rdquo;로 시작하세요.</p>}
      </div>
    </div>
  );
}
