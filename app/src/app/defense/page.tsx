import Link from "next/link";
import { getChapters, getInbox, getArtifacts, getRubrics, getEvaluations } from "@/lib/vault";
import EvaluatePanel from "@/components/EvaluatePanel";
import RubricGenerator from "@/components/RubricGenerator";

export const dynamic = "force-dynamic";

export default async function DefensePage() {
  const [chapters, inbox, artifacts, rubrics, evals] = await Promise.all([
    getChapters(),
    getInbox(),
    getArtifacts(),
    getRubrics(),
    getEvaluations(),
  ]);

  const targets = [
    ...chapters.map((c) => ({ label: `📄 Ch${c.number} ${c.title}`, path: c.file })),
    ...artifacts.map((a) => ({ label: `✺ ${a.title}`, path: a.file })),
    ...inbox.map((f) => ({ label: `⬇ ${f.name}`, path: `_inbox/${f.name}` })),
  ];

  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold">Reviewer Defense — 심사 평가</h1>
      <p className="text-sm text-[var(--muted)] mt-1 mb-6">
        원고를 루브릭으로 채점합니다. 점수표·Reviewer Attack Sheet·Weak Claim·Data Gap·Revision Priority를 생성하고,
        라이브러리(문헌·실증)와 대조해 서지 오류와 가상/실증 정합성 위반을 적발합니다.
      </p>

      {rubrics.length === 0 ? (
        <p className="text-sm text-yellow-400">아직 루브릭이 없습니다. 아래 &ldquo;AI로 새 루브릭 생성&rdquo;으로 만드세요.</p>
      ) : (
        <EvaluatePanel targets={targets} rubrics={rubrics.map((r) => ({ id: r.id, title: r.title, file: r.file }))} />
      )}

      <RubricGenerator targets={targets} />

      <div className="grid md:grid-cols-2 gap-6 mt-8">
        <div>
          <h2 className="text-sm font-medium mb-2">지난 평가 ({evals.length})</h2>
          <div className="space-y-2">
            {evals.map((e) => (
              <Link key={e.id} href={`/defense/${e.id}`} className="block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)]">
                <div className="flex items-center gap-2">
                  <span className="text-sm truncate">{e.title}</span>
                  {e.score && <span className="ml-auto text-xs text-[var(--accent-2)]">{e.score}</span>}
                </div>
                <div className="text-xs text-[var(--muted)] mt-0.5">{e.date} · {e.target}</div>
              </Link>
            ))}
            {evals.length === 0 && <p className="text-xs text-[var(--muted)]">아직 평가가 없습니다.</p>}
          </div>
        </div>
        <div>
          <h2 className="text-sm font-medium mb-2">루브릭 ({rubrics.length}) — 편집 가능</h2>
          <div className="space-y-2">
            {rubrics.map((r) => (
              <Link key={r.id} href={`/defense/${r.id}`} className="block rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)]">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--accent)]">▤</span>
                  <span className="text-sm">{r.title}</span>
                  {r.total && <span className="ml-auto text-xs text-[var(--muted)]">/{r.total}</span>}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
