import Link from "next/link";
import { getChapters } from "@/lib/vault";

export const dynamic = "force-dynamic";

const STATUS_COLOR: Record<string, string> = {
  outline: "text-[var(--muted)]",
  drafting: "text-yellow-400",
  review: "text-blue-400",
  done: "text-[var(--accent-2)]",
};

export default async function ThesisPage() {
  const chapters = await getChapters();
  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-semibold">Thesis Chapters</h1>
      <p className="text-sm text-[var(--muted)] mt-1">
        장을 열면 Claude와 실시간으로 함께 편집할 수 있습니다. 저장 시 자동으로 버전 스냅샷이 남습니다.
      </p>

      <div className="mt-6 space-y-2">
        {chapters.map((c) => (
          <Link
            key={c.id}
            href={`/thesis/${c.id}`}
            className="flex items-center gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors"
          >
            <span className="text-[var(--muted)] font-mono text-sm w-8">{c.number}</span>
            <span className="flex-1">{c.title}</span>
            <span className="text-xs text-[var(--muted)]">{c.versionCount ?? 0} versions</span>
            <span className={`text-xs ${STATUS_COLOR[c.status ?? ""] ?? "text-[var(--muted)]"}`}>
              {c.status ?? "—"}
            </span>
          </Link>
        ))}
        {chapters.length === 0 && (
          <p className="text-sm text-[var(--muted)]">아직 장이 없습니다.</p>
        )}
      </div>
    </div>
  );
}
