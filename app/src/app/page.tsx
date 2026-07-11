import Link from "next/link";
import { redirect } from "next/navigation";
import { getStats } from "@/lib/vault";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

function Card({
  href,
  title,
  big,
  sub,
}: {
  href: string;
  title: string;
  big: string;
  sub: string;
}) {
  return (
    <Link
      href={href}
      className="block rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 hover:border-[var(--accent)] transition-colors"
    >
      <div className="text-xs text-[var(--muted)]">{title}</div>
      <div className="text-3xl font-semibold mt-2">{big}</div>
      <div className="text-xs text-[var(--muted)] mt-1">{sub}</div>
    </Link>
  );
}

export default async function Dashboard() {
  const profile = await getProfile();
  // 최초 설치(프로필 미설정) → 대화형 셋업으로 안내
  if (!profile.configured) redirect("/setup");
  const s = await getStats();
  return (
    <div className="p-8 max-w-5xl">
      <h1 className="text-2xl font-semibold">Research Dashboard</h1>
      <p className="text-sm text-[var(--muted)] mt-1">
        {profile.researcher ? `${profile.researcher} · ` : ""}
        {profile.topic ? <em>{profile.topic}</em> : "연구 지식을 한곳에서 — 파일이 곧 단일 진실 공급원"}
      </p>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-6">
        <Card href="/knowledge" title="지식 노트" big={`${s.knowledge}`} sub="회의·메모·아이디어·GPT 로그" />
        <Card
          href="/references"
          title="문헌"
          big={`${s.references}`}
          sub={`검증 ${s.referencesVerified} · 포함 ${s.referencesIncluded}`}
        />
        <Card
          href="/concepts"
          title="핵심 개념"
          big={`${s.concepts}`}
          sub={`확정(locked) ${s.conceptsLocked} / ${s.concepts}`}
        />
        <Card
          href="/evidence"
          title="실증 데이터 행"
          big={`${s.evidenceRows}`}
          sub={`보완 필요 ${s.pendingEvidence}`}
        />
        <Card
          href="/thesis"
          title="논문 장"
          big={`${s.chapters}`}
          sub={`완료 ${s.chaptersDone} / ${s.chapters}`}
        />
      </div>

      <div className="mt-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="text-sm font-medium mb-2">데이터 거버넌스 상태 (§9)</div>
        <ul className="text-sm text-[var(--muted)] space-y-1.5">
          <li>
            • 미검증 인용:{" "}
            <span className="text-[var(--foreground)]">
              {s.references - s.referencesVerified}건
            </span>{" "}
            — 검증 전 논거 사용 금지
          </li>
          <li>
            • 보완 필요 실증 데이터:{" "}
            <span className="text-[var(--foreground)]">{s.pendingEvidence}건</span> — 원자료·계산식 연결
            필요
          </li>
          <li>
            • 개념 확정률:{" "}
            <span className="text-[var(--foreground)]">
              {s.concepts ? Math.round((s.conceptsLocked / s.concepts) * 100) : 0}%
            </span>
          </li>
        </ul>
      </div>

      <p className="mt-6 text-xs text-[var(--muted)] font-mono">Vault: {s.vaultRoot}</p>
    </div>
  );
}
