"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ProfilePanel from "@/components/ProfilePanel";
import GitSyncPanel from "@/components/GitSyncPanel";

type Tab = "profile" | "sync";

const TABS: { id: Tab; label: string; ko: string; icon: string }[] = [
  { id: "profile", label: "Profile", ko: "연구자 프로필", icon: "☺" },
  { id: "sync", label: "GitHub Sync", ko: "GitHub 동기화", icon: "⇅" },
];

function SettingsInner() {
  const params = useSearchParams();
  const initial = params.get("tab") === "sync" ? "sync" : "profile";
  const [tab, setTab] = useState<Tab>(initial);

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="text-2xl font-semibold">설정 — Settings</h1>
      <p className="text-sm text-[var(--muted)] mt-1">연구자 프로필과 GitHub 동기화를 한곳에서 관리합니다.</p>

      {/* 탭 */}
      <div className="mt-6 flex gap-1 border-b border-[var(--border)]">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 text-sm -mb-px border-b-2 transition-colors ${
              tab === t.id
                ? "border-[var(--accent)] text-[var(--foreground)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <span className="text-[var(--accent)]">{t.icon}</span>
            <span>{t.ko}</span>
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "profile" ? <ProfilePanel /> : <GitSyncPanel />}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <SettingsInner />
    </Suspense>
  );
}
