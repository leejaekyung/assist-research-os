import Link from "next/link";
import { searchVault } from "@/lib/search";

export const dynamic = "force-dynamic";

function Highlight({ text, term }: { text: string; term: string }) {
  const i = text.toLowerCase().indexOf(term.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="bg-[var(--accent)]/30 text-[var(--foreground)] rounded px-0.5">{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  );
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const hits = query ? await searchVault(query) : [];

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="text-2xl font-semibold">검색</h1>
      <p className="text-sm text-[var(--muted)] mt-1 mb-6">
        {query ? <>&ldquo;{query}&rdquo; — vault 전체에서 {hits.length}건{hits.length >= 80 ? "+" : ""}</> : "사이드바 검색창에 2글자 이상 입력하세요."}
      </p>

      <div className="space-y-3">
        {hits.map((h) => {
          const href = h.route ? (h.find ? `${h.route}?find=${encodeURIComponent(h.find)}` : h.route) : null;
          const inner = (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--accent)]">{h.module}</span>
                <span className="text-sm font-medium">{h.title}</span>
                <span className="ml-auto text-[10px] text-[var(--muted)] font-mono truncate max-w-[40%]">{h.path}</span>
              </div>
              <div className="mt-1.5 space-y-1">
                {h.snippets.map((s, i) => (
                  <div key={i} className="text-xs text-[var(--muted)] leading-relaxed"><Highlight text={s} term={query} /></div>
                ))}
              </div>
            </>
          );
          return href ? (
            <Link key={h.path} href={href} className="block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors">
              {inner}
            </Link>
          ) : (
            <div key={h.path} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">{inner}</div>
          );
        })}
        {query && hits.length === 0 && <p className="text-sm text-[var(--muted)]">검색 결과가 없습니다.</p>}
      </div>
    </div>
  );
}
