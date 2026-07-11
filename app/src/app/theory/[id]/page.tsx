import Link from "next/link";
import { notFound } from "next/navigation";
import { getTheory } from "@/lib/vault";
import LiveEditor from "@/components/LiveEditor";
import ChatPanel from "@/components/ChatPanel";

export const dynamic = "force-dynamic";

export default async function TheoryEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const note = (await getTheory()).find((n) => n.id === id);
  if (!note) notFound();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/theory" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">← 이론/알고리즘</Link>
        <h1 className="font-medium">{note.title}</h1>
      </div>
      <div className="flex-1 min-h-0">
        <LiveEditor path={note.file} />
      </div>
      <ChatPanel path={note.file} mode="theory" />
    </div>
  );
}
