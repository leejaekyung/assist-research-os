"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import SearchBox from "./SearchBox";

type NavItem = { href: string; label: string; ko: string; icon: string };
type NavSection = { heading?: string; items: NavItem[] };

const SECTIONS: NavSection[] = [
  { items: [{ href: "/", label: "Dashboard", ko: "대시보드", icon: "◆" }] },
  {
    heading: "Research",
    items: [
      { href: "/inbox", label: "Inbox", ko: "파일 인테이크", icon: "⬇" },
      { href: "/references", label: "References", ko: "문헌 매트릭스", icon: "❝" },
      { href: "/evidence", label: "Evidence", ko: "실증 데이터", icon: "▤" },
      { href: "/thesis", label: "Thesis", ko: "논문 (버전관리)", icon: "✍" },
      { href: "/theory", label: "Algorithm/Theory", ko: "수학·알고리즘 정제", icon: "∑" },
      { href: "/ontology", label: "Ontology", ko: "구조 다이어그램", icon: "◈" },
      { href: "/defense", label: "Defense", ko: "심사 평가", icon: "🧑‍⚖️" },
    ],
  },
  {
    heading: "Brain · 지식 도구",
    items: [
      { href: "/assistant", label: "Assistant", ko: "RAG 어시스턴트", icon: "✦" },
      { href: "/artifacts", label: "Insight", ko: "인사이트 + 상담", icon: "✺" },
      { href: "/knowledge", label: "Knowledge", ko: "지식 노트", icon: "✎" },
      { href: "/synthesis", label: "Synthesis", ko: "연구 누적 지식", icon: "❖" },
      { href: "/keywords", label: "Keyword Map", ko: "키워드 네트워크", icon: "🕸" },
      { href: "/canvas", label: "Canvas", ko: "온톨로지 캔버스", icon: "⬡" },
    ],
  },
];

export default function Sidebar() {
  const path = usePathname();
  const [brand, setBrand] = useState<{ title: string; sub: string }>({
    title: "Research OS",
    sub: "AI-native research workspace",
  });

  // 연구자 프로필(설정값)로 브랜드 표기. 미설정이면 기본값 유지.
  useEffect(() => {
    let alive = true;
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (!alive || !p) return;
        setBrand({
          title: p.brandTitle || "Research OS",
          sub: p.topic || p.field || "AI-native research workspace",
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <aside className="w-60 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] flex flex-col">
      <div className="px-5 py-4 border-b border-[var(--border)]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold tracking-wide">{brand.title}</div>
            <div className="text-xs text-[var(--muted)] mt-0.5">{brand.sub}</div>
          </div>
          {/* 설정 — 프로필 · GitHub 동기화 */}
          <Link
            href="/settings"
            title="설정 — 프로필 · GitHub 동기화"
            className={`shrink-0 w-7 h-7 -mr-1 flex items-center justify-center rounded-lg text-base transition-colors ${
              path.startsWith("/settings")
                ? "bg-[var(--surface-2)] text-[var(--foreground)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
            }`}
          >
            ⚙
          </Link>
        </div>
      </div>

      <Suspense>
        <SearchBox />
      </Suspense>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {SECTIONS.map((section, si) => (
          <div key={section.heading ?? `s${si}`} className={section.heading ? "pt-3" : ""}>
            {section.heading && (
              <div className="px-3 pb-1 text-[10px] uppercase tracking-wider text-[var(--muted)]">
                {section.heading}
              </div>
            )}
            {section.items.map((n) => {
              const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                    active
                      ? "bg-[var(--surface-2)] text-[var(--foreground)]"
                      : "text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
                  }`}
                >
                  <span className="w-4 text-center text-[var(--accent)]">{n.icon}</span>
                  <span className="flex flex-col leading-tight">
                    <span>{n.label}</span>
                    <span className="text-[10px] text-[var(--muted)]">{n.ko}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-4 text-[10px] text-[var(--muted)] border-t border-[var(--border)]">
        파일 = 단일 진실 공급원<br />
        File = single source of truth
      </div>
    </aside>
  );
}
