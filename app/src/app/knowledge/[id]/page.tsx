import Link from "next/link";
import { notFound } from "next/navigation";
import { getKnowledge } from "@/lib/vault";
import LiveEditor from "@/components/LiveEditor";

export const dynamic = "force-dynamic";

export default async function KnowledgeEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const note = (await getKnowledge()).find((n) => n.id === id);
  if (!note) notFound();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/knowledge" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">
          ← 지식 노트
        </Link>
        <h1 className="font-medium">{note.title}</h1>
      </div>
      <div className="flex-1 min-h-0">
        <LiveEditor path={note.file} />
      </div>
    </div>
  );
}
