"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

interface Msg {
  role: "user" | "assistant";
  content: string;
  thinking?: string;
  tools?: string[];
}

// 전용(임베디드) 채팅이 이미 있는 상세/캔버스 경로에서는 숨김 — 그 외 모든 페이지에 노출
const HIDE = /^\/(thesis|theory|ontology|artifacts|concepts|defense|canvas)\/|^\/(assistant|setup)/;

const STORE = "_data/chat/_agent-global.json";

export default function GlobalChat() {
  const pathname = usePathname();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [height, setHeight] = useState(320);
  const [showThink, setShowThink] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 저장된 스레드 로드 (파일=DB)
  useEffect(() => {
    fetch(`/api/file?path=${encodeURIComponent(STORE)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.content) {
          try {
            const p = JSON.parse(d.content);
            if (Array.isArray(p.messages)) setMsgs(p.messages);
          } catch {}
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs, open]);

  const save = (messages: Msg[]) => {
    fetch("/api/file", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: STORE, content: JSON.stringify({ messages, updated: new Date().toISOString() }, null, 2) }),
    }).catch(() => {});
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      const h = window.innerHeight - ev.clientY;
      setHeight(Math.max(160, Math.min(window.innerHeight - 120, h)));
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

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    const history: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs([...history, { role: "assistant", content: "", thinking: "", tools: [] }]);
    setBusy(true);

    let accText = "", accThink = "";
    const accTools: string[] = [];
    const apply = () => setMsgs([...history, { role: "assistant", content: accText, thinking: accThink, tools: [...accTools] }]);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ route: pathname, messages: history.map((m) => ({ role: m.role, content: m.content })) }),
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
    save(finalMsgs);
    setBusy(false);
  };

  if (HIDE.test(pathname)) return null;

  return (
    <div
      className="fixed bottom-0 left-60 right-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] flex flex-col shadow-[0_-8px_24px_rgba(0,0,0,0.15)]"
      style={{ height: open ? height : 38 }}
    >
      {open && (
        <div onMouseDown={startResize} title="드래그하여 높이 조절" className="h-1.5 shrink-0 cursor-row-resize hover:bg-[var(--accent)] transition-colors" />
      )}
      <div className="flex items-center gap-2 px-4 py-2 text-xs text-[var(--muted)] border-b border-[var(--border)]">
        <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 hover:text-[var(--foreground)]">
          <span className="text-[var(--accent)]">✦</span> Vault 에이전트 {open ? "▾" : "▸"}
          <span className="ml-1 text-[10px]">— 이 페이지·연구 자료를 정리·작성·호출</span>
        </button>
        {busy && <span className="text-[10px] text-yellow-400">● 작업 중</span>}
        <span className="ml-auto flex items-center gap-3">
          {msgs.length > 0 && (
            <button onClick={() => { if (confirm("대화를 비울까요?")) { setMsgs([]); save([]); } }} className="text-[10px] hover:text-red-400">비우기</button>
          )}
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={showThink} onChange={(e) => setShowThink(e.target.checked)} /> 생각
          </label>
        </span>
      </div>

      {open && (
        <>
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-3 text-sm">
            {msgs.length === 0 && (
              <p className="text-xs text-[var(--muted)]">
                예: “_inbox 자료를 위키로 정리해줘” · “이 페이지에 보이는 사업들 요약해줘” · “냉간성형 사업계획에 채널 섹션 채워줘”
              </p>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-right" : ""}>
                {m.thinking && showThink && (
                  <div className="mb-1 text-[10px] text-[var(--muted)] whitespace-pre-wrap font-mono bg-[var(--background)] rounded p-2 max-h-32 overflow-y-auto">🧠 {m.thinking}</div>
                )}
                {m.tools && m.tools.length > 0 && (
                  <div className="mb-1 flex flex-wrap gap-1">
                    {m.tools.map((t, j) => (
                      <span key={j} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--accent-2)]">{t}</span>
                    ))}
                  </div>
                )}
                <span className={`inline-block rounded-lg px-3 py-2 whitespace-pre-wrap text-left ${m.role === "user" ? "bg-[var(--accent)] text-white" : "bg-[var(--surface-2)]"}`}>
                  {m.content || (busy && i === msgs.length - 1 ? "…" : "")}
                </span>
              </div>
            ))}
          </div>
          <div className="p-2 border-t border-[var(--border)] flex gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="회사 자료를 정리·작성·호출하라고 시켜보세요… (Enter 전송)"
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
