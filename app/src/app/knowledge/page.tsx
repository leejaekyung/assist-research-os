import Link from "next/link";
import { getKnowledge } from "@/lib/vault";
import CreateButton from "@/components/CreateButton";

export const dynamic = "force-dynamic";

export default async function KnowledgePage() {
  const notes = await getKnowledge();
  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Knowledge Notes</h1>
          <p className="text-sm text-[var(--muted)] mt-1">회의록·메모·아이디어·GPT 대화 요약 — 검색 가능한 연구 기억</p>
        </div>
        <CreateButton kind="knowledge" label="새 노트" routeBase="/knowledge" />
      </div>

      <div className="mt-6 grid gap-2">
        {notes.map((n) => (
          <Link
            key={n.id}
            href={`/knowledge/${n.id}`}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="font-medium">{n.title}</span>
              {n.source && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--muted)]">
                  {n.source}
                </span>
              )}
              <span className="ml-auto text-xs text-[var(--muted)]">{n.created}</span>
            </div>
            {n.tags && n.tags.length > 0 && (
              <div className="mt-1.5 flex gap-1.5 flex-wrap">
                {n.tags.map((t) => (
                  <span key={t} className="text-[10px] text-[var(--accent)]">
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </Link>
        ))}
        {notes.length === 0 && <p className="text-sm text-[var(--muted)]">아직 노트가 없습니다.</p>}
      </div>
    </div>
  );
}
