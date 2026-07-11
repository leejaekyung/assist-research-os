import Link from "next/link";
import { notFound } from "next/navigation";
import { getGraph, getEntities } from "@/lib/vault";
import OntologyCanvas from "@/components/OntologyCanvas";

export const dynamic = "force-dynamic";

export default async function CanvasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [graph, entities] = await Promise.all([getGraph(id), getEntities()]);
  if (!graph) notFound();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/canvas" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">← 캔버스</Link>
        <h1 className="font-medium">{graph.title}</h1>
        <span className="ml-auto text-xs text-[var(--muted)]">자동 저장</span>
      </div>
      <div className="flex-1 min-h-0">
        <OntologyCanvas
          path={graph.file}
          title={graph.title}
          initialNodes={graph.nodes}
          initialEdges={graph.edges}
          entities={entities}
        />
      </div>
    </div>
  );
}
