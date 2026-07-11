"use client";
import { useEffect, useState } from "react";

interface Profile {
  configured: boolean;
  researcher: string;
  field: string;
  topic: string;
  topicShort: string;
  subtopics: string[];
  language: string;
  brandTitle: string;
}

const EMPTY: Profile = {
  configured: false,
  researcher: "",
  field: "",
  topic: "",
  topicShort: "",
  subtopics: [],
  language: "ko",
  brandTitle: "Research OS",
};

export default function ProfilePanel() {
  const [p, setP] = useState<Profile>(EMPTY);
  const [subtopicsText, setSubtopicsText] = useState("");
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((d: Profile) => {
        setP({ ...EMPTY, ...d });
        setSubtopicsText((d.subtopics ?? []).join(", "));
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((cur) => ({ ...cur, [k]: v }));

  const submit = async () => {
    setSave("saving");
    const subtopics = subtopicsText.split(",").map((s) => s.trim()).filter(Boolean);
    try {
      const r = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...p, subtopics }),
      });
      if (!r.ok) throw new Error();
      setSave("saved");
      setTimeout(() => setSave("idle"), 1500);
    } catch {
      setSave("error");
    }
  };

  if (!loaded) return <div className="text-sm text-[var(--muted)]">불러오는 중…</div>;

  const Field = ({
    label,
    hint,
    value,
    onChange,
    placeholder,
  }: {
    label: string;
    hint?: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
  }) => (
    <label className="block">
      <div className="text-sm font-medium">{label}</div>
      {hint && <div className="text-xs text-[var(--muted)] mb-1">{hint}</div>}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none"
      />
    </label>
  );

  return (
    <div className="space-y-4 max-w-xl">
      <p className="text-sm text-[var(--muted)]">
        이 값들은 <code>vault/_data/profile.json</code> 에 저장되며, 모든 AI 어시스턴트·문헌 평가·키워드
        분석의 맥락과 사이드바 표기에 쓰입니다.
      </p>

      <Field label="연구자 이름 / 호칭" hint="AI가 당신을 지칭할 때 사용 (비워도 됩니다)" value={p.researcher} onChange={(v) => set("researcher", v)} placeholder="예: Jane Doe" />
      <Field label="분야 / 학문 영역" value={p.field} onChange={(v) => set("field", v)} placeholder="예: Manufacturing · AI" />
      <Field label="연구 주제 (한 줄)" hint="논문 제목 등 — AI 프롬프트의 핵심 맥락" value={p.topic} onChange={(v) => set("topic", v)} placeholder="예: Machine learning for protein folding" />
      <label className="block">
        <div className="text-sm font-medium">핵심 하위 주제</div>
        <div className="text-xs text-[var(--muted)] mb-1">쉼표로 구분 — 키워드 군집·문헌 평가 맥락에 쓰임</div>
        <input
          value={subtopicsText}
          onChange={(e) => setSubtopicsText(e.target.value)}
          placeholder="예: supervised learning, structure prediction, benchmarks"
          className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none"
        />
      </label>
      <Field label="사이드바 브랜드 제목" value={p.brandTitle} onChange={(v) => set("brandTitle", v)} placeholder="Research OS" />

      <div className="flex items-center gap-3 pt-2">
        <button onClick={submit} disabled={save === "saving"} className="px-4 py-2 rounded bg-[var(--accent)] text-white text-sm disabled:opacity-50">
          {save === "saving" ? "저장 중…" : "저장"}
        </button>
        {save === "saved" && <span className="text-xs text-[var(--accent-2)]">✓ 저장됨</span>}
        {save === "error" && <span className="text-xs text-red-400">저장 실패</span>}
      </div>
    </div>
  );
}
