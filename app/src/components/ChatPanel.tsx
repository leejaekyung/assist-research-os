"use client";
import { useEffect, useRef, useState } from "react";

interface Msg {
  role: "user" | "assistant";
  content: string;
  thinking?: string;
  tools?: string[];
}

const HEADER: Record<string, { label: string; hint: string }> = {
  chapter: { label: "AI 공동 저자", hint: "이 장을 함께 편집 (수정은 위 에디터에 실시간 반영)" },
  ontology: { label: "AI 공동 설계", hint: "구조를 함께 설계 (수정은 위 다이어그램에 실시간 반영)" },
  advisor: { label: "AI 연구 어드바이저", hint: "연구 갭·영향력 분석 → 아이디어 유효성 평가·발전" },
  theory: { label: "AI 이론 정형화", hint: "산문을 수학·알고리즘 구조로 증류 (수식 실시간 렌더)" },
};

export default function ChatPanel({
  path,
  mode = "chapter",
}: {
  path: string;
  mode?: "chapter" | "ontology" | "advisor" | "theory";
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const [height, setHeight] = useState(300); // 패널 높이(드래그로 조절)
  const [showThink, setShowThink] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [refs, setRefs] = useState<string[]>([]);
  const [availableRefs, setAvailableRefs] = useState<{ label: string; path: string }[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 첨부 가능한 참조 문서(심사평·루브릭) 목록
  useEffect(() => {
    fetch("/api/refs")
      .then((r) => r.json())
      .then((d) => setAvailableRefs([...(d.evaluations ?? []), ...(d.rubrics ?? [])]))
      .catch(() => {});
  }, []);

  // 대화 스레드를 vault에 영속화 (파일=DB) → 페이지를 나갔다 와도 유지
  const storageKey = `_data/chat/${path.replace(/[\\/]/g, "__").replace(/\.[^.]+$/, "")}.json`;

  const saveThread = (messages: Msg[]) => {
    fetch("/api/file", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: storageKey,
        content: JSON.stringify({ path, mode, messages, refs, updated: new Date().toISOString() }, null, 2),
      }),
    }).catch(() => {});
  };

  // 마운트 시 저장된 스레드 로드
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/file?path=${encodeURIComponent(storageKey)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        if (d?.content) {
          try {
            const parsed = JSON.parse(d.content);
            if (Array.isArray(parsed.messages)) setMsgs(parsed.messages);
            if (Array.isArray(parsed.refs)) setRefs(parsed.refs);
          } catch {}
        }
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
    return () => { cancelled = true; };
  }, [storageKey]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs, open]);

  // 생성 중 페이지 이탈 경고
  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [busy]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    const history: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs([...history, { role: "assistant", content: "", thinking: "", tools: [] }]);
    setBusy(true);

    // 로컬 누적 — 컴포넌트가 언마운트돼도 끝까지 받아 vault에 저장
    let accText = "", accThink = "";
    const accTools: string[] = [];
    const apply = () =>
      setMsgs([...history, { role: "assistant", content: accText, thinking: accThink, tools: [...accTools] }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path, mode, references: refs, messages: history.map((m) => ({ role: m.role, content: m.content })) }),
      });
      if (!res.body) throw new Error("스트림 없음");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const p of parts) {
          const line = p.replace(/^data: /, "").trim();
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "thinking") accThink += ev.text;
          else if (ev.type === "text") accText += ev.text;
          else if (ev.type === "tool") accTools.push(ev.label);
          else if (ev.type === "error") accText += `\n⚠ ${ev.error}`;
          apply();
        }
      }
    } catch (e) {
      accText += `\n⚠ ${e instanceof Error ? e.message : "오류"}`;
      apply();
    }
    const finalMsgs: Msg[] = [...history, { role: "assistant", content: accText, thinking: accThink, tools: accTools }];
    saveThread(finalMsgs); // send() 스코프 → 언마운트돼도 저장됨
    setBusy(false);
  };

  const clearThread = () => {
    if (!confirm("이 대화를 비울까요? (논문 본문 편집 내용은 그대로 유지됩니다)")) return;
    setMsgs([]);
    saveThread([]);
  };

  // 상단 경계를 드래그해 에디터↔채팅 비율 조절 (패널은 화면 하단 고정)
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      const h = window.innerHeight - ev.clientY;
      setHeight(Math.max(140, Math.min(window.innerHeight - 140, h)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      document.body.style.userSelect = "";
    };
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  return (
    <div className="border-t border-[var(--border)] bg-[var(--surface)] flex flex-col" style={{ height: open ? height : 40 }}>
      {open && (
        <div
          onMouseDown={startResize}
          title="드래그하여 높이 조절"
          className="h-1.5 shrink-0 cursor-row-resize bg-transparent hover:bg-[var(--accent)] transition-colors"
        />
      )}
      <div className="flex items-center gap-2 px-4 py-2 text-xs text-[var(--muted)] border-b border-[var(--border)]">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 hover:text-[var(--foreground)]"
        >
          <span className="text-[var(--accent)]">✦</span> {HEADER[mode].label} {open ? "▾" : "▸"}
          <span className="ml-1 text-[10px]">— {HEADER[mode].hint}</span>
        </button>
        {busy && <span className="text-[10px] text-yellow-400">● 생성 중 (떠나도 작업은 저장됩니다)</span>}
        <span className="ml-auto flex items-center gap-3">
          {msgs.length > 0 && <button onClick={clearThread} className="text-[10px] hover:text-red-400">비우기</button>}
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={showThink} onChange={(e) => setShowThink(e.target.checked)} />
            생각 과정
          </label>
        </span>
      </div>

      {open && (
        <>
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 text-sm">
            {loaded && msgs.length === 0 && (
              <p className="text-xs text-[var(--muted)]">
                {mode === "ontology"
                  ? "예: “장 구조를 read_context로 읽어서 7개 장을 노드로 그려줘”"
                  : mode === "advisor"
                  ? "예: “이 아이디어가 기존 연구의 어떤 갭을 메우는지 평가해줘” · “심사에서 공격받을 약점과 보강 방향은?”"
                  : mode === "theory"
                  ? "예: “5장 사례분석 산문을 읽어서 핵심 모델을 수식으로 정리해줘”"
                  : "예: “3장 핵심 주장 문단을 써줘” · “이 장의 약한 주장을 찾아줘”"}
              </p>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-right" : ""}>
                {m.thinking && showThink && (
                  <div className="mb-1 text-[10px] text-[var(--muted)] whitespace-pre-wrap font-mono bg-[var(--background)] rounded p-2 max-h-32 overflow-y-auto">
                    🧠 {m.thinking}
                  </div>
                )}
                {m.tools && m.tools.length > 0 && (
                  <div className="mb-1 flex flex-wrap gap-1">
                    {m.tools.map((t, j) => (
                      <span key={j} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--accent-2)]">{t}</span>
                    ))}
                  </div>
                )}
                <span
                  className={`inline-block rounded-lg px-3 py-2 whitespace-pre-wrap text-left ${
                    m.role === "user" ? "bg-[var(--accent)] text-white" : "bg-[var(--surface-2)]"
                  }`}
                >
                  {m.content || (busy && i === msgs.length - 1 ? "…" : "")}
                </span>
              </div>
            ))}
          </div>

          {/* 참조 첨부 (심사평·루브릭) */}
          <div className="px-2 pt-2 flex flex-wrap items-center gap-1.5">
            {refs.map((p) => {
              const r = availableRefs.find((a) => a.path === p);
              return (
                <span key={p} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--accent-2)] flex items-center gap-1">
                  📋 {(r?.label ?? p).replace(/^[^\s]+\s/, "").slice(0, 28)}
                  <button onClick={() => setRefs((x) => x.filter((q) => q !== p))} className="hover:text-red-400">×</button>
                </span>
              );
            })}
            {availableRefs.length > 0 && (
              <select
                value=""
                onChange={(e) => { if (e.target.value && !refs.includes(e.target.value)) setRefs((x) => [...x, e.target.value]); }}
                className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--muted)] outline-none"
              >
                <option value="">＋ 참조 첨부 (심사평·루브릭)</option>
                {availableRefs.filter((a) => !refs.includes(a.path)).map((a) => (
                  <option key={a.path} value={a.path}>{a.label}</option>
                ))}
              </select>
            )}
          </div>

          <div className="p-2 border-t border-[var(--border)] flex gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="이 문서에 대해 요청하세요… (Enter 전송, Shift+Enter 줄바꿈)"
              rows={1}
              className="flex-1 resize-none rounded-lg bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-sm outline-none"
            />
            <button onClick={send} disabled={busy} className="px-3 py-2 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">
              {busy ? "…" : "전송"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
