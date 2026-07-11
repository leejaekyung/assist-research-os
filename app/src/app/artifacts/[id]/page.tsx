import Link from "next/link";
import { notFound } from "next/navigation";
import { getArtifacts } from "@/lib/vault";
import LiveEditor from "@/components/LiveEditor";
import ChatPanel from "@/components/ChatPanel";
import AutoNoteButton from "@/components/AutoNoteButton";

export const dynamic = "force-dynamic";

export default async function ArtifactEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const art = (await getArtifacts()).find((a) => a.id === id);
  if (!art) notFound();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/artifacts" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">
          ← 인사이트
        </Link>
        <h1 className="font-medium">{art.title}</h1>
        {art.status && <span className="text-xs text-[var(--muted)]">{art.status}</span>}
        <span className="ml-auto">
          <AutoNoteButton path={art.file} domain="research" label={`인사이트: ${art.title}`} />
        </span>
      </div>
      <div className="flex-1 min-h-0">
        <LiveEditor path={art.file} />
      </div>
      <ChatPanel path={art.file} mode="advisor" />
    </div>
  );
}
