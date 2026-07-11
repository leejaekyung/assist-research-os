import Link from "next/link";
import { getDiagrams } from "@/lib/vault";
import CreateButton from "@/components/CreateButton";

export const dynamic = "force-dynamic";

export default async function OntologyPage() {
  const diagrams = await getDiagrams();
  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Ontology / Structure</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            논문 구조·개념 관계를 Mermaid 다이어그램으로. 소스↔다이어그램 실시간 + AI와 공동 작성.
          </p>
        </div>
        <CreateButton kind="diagram" label="새 다이어그램" routeBase="/ontology" />
      </div>

      <div className="mt-6 grid gap-2">
        {diagrams.map((d) => (
          <Link
            key={d.id}
            href={`/ontology/${d.id}`}
            className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors"
          >
            <span className="text-[var(--accent)]">◈</span>
            <span>{d.title}</span>
            <span className="ml-auto text-xs text-[var(--muted)] font-mono">{d.id}.mmd</span>
          </Link>
        ))}
        {diagrams.length === 0 && <p className="text-sm text-[var(--muted)]">아직 다이어그램이 없습니다.</p>}
      </div>
    </div>
  );
}
