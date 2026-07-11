import Link from "next/link";
import { notFound } from "next/navigation";
import { getReferenceById, getGraph, getEntities } from "@/lib/vault";
import OntologyCanvas from "@/components/OntologyCanvas";

export const dynamic = "force-dynamic";

export default async function ReferenceCanvasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ref = await getReferenceById(id);
  if (!ref) notFound();

  // 논문별 그래프는 기존 ontology 그래프 포맷을 그대로 재사용 (paper-<id>)
  const graphId = `paper-${id}`;
  const graphPath = `06_Figures_Tables/ontology/${graphId}.graph.json`;
  const [graph, entities] = await Promise.all([getGraph(graphId), getEntities()]);

  const initialNodes = graph?.nodes ?? [];
  const initialEdges = graph?.edges ?? [];
  const autoSeed = initialNodes.length === 0; // 비어 있으면 첫 진입 시 AI 자동 생성

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-5 py-2 border-b border-[var(--border)] bg-[var(--surface)] text-sm">
        <Link href={`/references/${id}`} className="text-[var(--muted)] hover:text-[var(--foreground)]">
          ← {ref.title.length > 50 ? ref.title.slice(0, 50) + "…" : ref.title}
        </Link>
        <span className="ml-auto text-xs text-[var(--muted)]">자동 저장</span>
      </div>
      <div className="flex-1 min-h-0">
        <OntologyCanvas
          path={graphPath}
          title={`${ref.title} — 온톨로지`}
          initialNodes={initialNodes}
          initialEdges={initialEdges}
          entities={entities}
          refId={id}
          autoSeed={autoSeed}
        />
      </div>
    </div>
  );
}
