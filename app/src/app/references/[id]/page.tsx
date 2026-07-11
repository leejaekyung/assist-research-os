import Link from "next/link";
import { notFound } from "next/navigation";
import { getReferenceById } from "@/lib/vault";

export const dynamic = "force-dynamic";

export default async function ReferenceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ref = await getReferenceById(id);
  if (!ref) notFound();

  const meta: [string, string | undefined][] = [
    ["저자", ref.authors?.join(", ")],
    ["연도", ref.year ? String(ref.year) : undefined],
    ["게재처", ref.venue],
    ["주제축", ref.topic?.replace(/^02_\d_/, "")],
    ["DOI", ref.doi],
  ];

  return (
    <div className="p-8 max-w-3xl">
      <Link href="/references" className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]">
        ← 문헌 매트릭스
      </Link>

      <h1 className="text-2xl font-semibold mt-3 leading-snug">{ref.title}</h1>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--muted)]">
        {meta
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <span key={k}>
              <span className="text-[var(--muted)]/70">{k}:</span> <span className="text-[var(--foreground)]">{v}</span>
            </span>
          ))}
      </div>

      {ref.key_finding && (
        <p className="mt-4 text-sm leading-relaxed">
          <span className="text-[var(--muted)]">핵심 발견 — </span>
          {ref.key_finding}
        </p>
      )}

      {/* 논문별 도구 — 키워드 맵 · 온톨로지 캔버스 */}
      <div className="mt-8 grid sm:grid-cols-2 gap-3">
        <Link
          href={`/references/${id}/keywords`}
          className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--accent)] transition-colors"
        >
          <div className="text-2xl">🕸</div>
          <div className="mt-2 font-medium group-hover:text-[var(--accent)]">키워드 맵</div>
          <div className="text-xs text-[var(--muted)] mt-1">
            이 논문의 핵심 키워드 네트워크. PDF 원문에서 AI가 추출.
          </div>
        </Link>
        <Link
          href={`/references/${id}/canvas`}
          className="group rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--accent)] transition-colors"
        >
          <div className="text-2xl">⬡</div>
          <div className="mt-2 font-medium group-hover:text-[var(--accent)]">온톨로지 캔버스</div>
          <div className="text-xs text-[var(--muted)] mt-1">
            개념·주장·결과·이론을 카드와 관계로. 처음 열면 AI가 초안을 생성.
          </div>
        </Link>
      </div>

      {ref.pdf && (
        <p className="mt-6 text-[11px] text-[var(--muted)] font-mono break-all">📎 {ref.pdf}</p>
      )}
    </div>
  );
}
