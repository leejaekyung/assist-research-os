import Link from "next/link";
import { notFound } from "next/navigation";
import { getDiagrams } from "@/lib/vault";
import OntologyEditor from "@/components/OntologyEditor";
import ChatPanel from "@/components/ChatPanel";

export const dynamic = "force-dynamic";

export default async function DiagramEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const diagram = (await getDiagrams()).find((d) => d.id === id);
  if (!diagram) notFound();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/ontology" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">
          ← 온톨로지
        </Link>
        <h1 className="font-medium">{diagram.title}</h1>
      </div>
      <div className="flex-1 min-h-0">
        <OntologyEditor path={diagram.file} />
      </div>
      <ChatPanel path={diagram.file} mode="ontology" />
    </div>
  );
}
