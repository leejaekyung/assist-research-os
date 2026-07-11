import Link from "next/link";
import { getArtifacts } from "@/lib/vault";
import CreateButton from "@/components/CreateButton";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; color: string }> = {
  seed: { label: "씨앗", color: "text-[var(--muted)]" },
  developing: { label: "발전중", color: "text-yellow-400" },
  promising: { label: "유망", color: "text-[var(--accent-2)]" },
  parked: { label: "보류", color: "text-red-400" },
};

export default async function ArtifactsPage() {
  const arts = await getArtifacts();
  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Insight — 인사이트 인큐베이터</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            사업·연구 인사이트를 기록하고, AI 어드바이저가 기존 지식의 갭·영향력에 비춰 유효성을 평가·발전시킵니다.
          </p>
        </div>
        <CreateButton kind="artifact" label="새 인사이트" routeBase="/artifacts" />
      </div>

      <div className="mt-6 grid gap-2">
        {arts.map((a) => {
          const st = STATUS[a.status ?? "seed"] ?? STATUS.seed;
          return (
            <Link
              key={a.id}
              href={`/artifacts/${a.id}`}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="font-medium">{a.title}</span>
                <span className={`ml-auto text-xs ${st.color}`}>{st.label}</span>
                <span className="text-xs text-[var(--muted)]">{a.created}</span>
              </div>
              {a.tags && a.tags.length > 0 && (
                <div className="mt-1.5 flex gap-1.5 flex-wrap">
                  {a.tags.map((t) => <span key={t} className="text-[10px] text-[var(--accent)]">#{t}</span>)}
                </div>
              )}
            </Link>
          );
        })}
        {arts.length === 0 && <p className="text-sm text-[var(--muted)]">아직 인사이트가 없습니다. &ldquo;새 인사이트&rdquo;로 시작하세요.</p>}
      </div>
    </div>
  );
}
