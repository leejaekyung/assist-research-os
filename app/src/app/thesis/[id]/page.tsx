import Link from "next/link";
import { notFound } from "next/navigation";
import { getChapters } from "@/lib/vault";
import LiveEditor from "@/components/LiveEditor";
import VersionsPanel from "@/components/VersionsPanel";
import ChatPanel from "@/components/ChatPanel";

export const dynamic = "force-dynamic";

export default async function ChapterEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const chapters = await getChapters();
  const chapter = chapters.find(
    (c) => c.id === id || c.file.split("/").pop()?.replace(/\.md$/, "") === id,
  );
  if (!chapter) notFound();

  return (
    <div className="flex flex-col h-full relative">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/thesis" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">
          ← 논문
        </Link>
        <h1 className="font-medium">
          <span className="text-[var(--muted)] mr-2">Ch.{chapter.number}</span>
          {chapter.title}
        </h1>
        <span className="ml-auto text-xs text-[var(--muted)]">status: {chapter.status}</span>
      </div>
      <div className="flex flex-1 min-h-0">
        <div className="flex-1 min-w-0">
          <LiveEditor path={chapter.file} snapshot />
        </div>
        <VersionsPanel chapterId={chapter.id} />
      </div>
      <ChatPanel path={chapter.file} />
    </div>
  );
}
