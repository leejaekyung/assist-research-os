"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { forceSimulation, forceManyBody, forceLink, forceCenter, forceCollide } from "d3-force";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KNode = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type KLink = any;
interface Graph { nodes: KNode[]; links: KLink[]; clusters?: { name: string; journals: string[] }[] }

const PALETTE = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#22d3ee", "#a78bfa", "#ef4444", "#84cc16", "#f97316", "#14b8a6"];
const radius = (n: KNode) => 5 + (n.weight ?? 1) * 3.2;

export default function KeywordMap({ initial, refId, title }: { initial: Graph | null; refId?: string; title?: string }) {
  const [graph, setGraph] = useState<Graph | null>(initial);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [, setTick] = useState(0);
  const [view, setView] = useState({ k: 1, tx: 0, ty: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const nodesRef = useRef<KNode[]>([]);
  const linksRef = useRef<KLink[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const simRef = useRef<any>(null);
  const drag = useRef<{ id: string } | null>(null);
  const pan = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);

  const clusters = useMemo(() => Array.from(new Set((graph?.nodes ?? []).map((n) => n.cluster))), [graph]);
  const colorOf = (c: string) => PALETTE[Math.max(0, clusters.indexOf(c)) % PALETTE.length];
  const journalsByCluster = useMemo(() => {
    const m = new Map<string, string[]>();
    (graph?.clusters ?? []).forEach((c) => m.set(c.name, c.journals ?? []));
    return m;
  }, [graph]);

  useEffect(() => {
    if (!graph) return;
    const w = wrapRef.current?.clientWidth || 900;
    const h = wrapRef.current?.clientHeight || 600;
    const nodes: KNode[] = graph.nodes.map((n) => ({ ...n }));
    const links: KLink[] = graph.links.map((l) => ({ ...l }));
    nodesRef.current = nodes;
    linksRef.current = links;
    const sim = forceSimulation(nodes)
      .force("charge", forceManyBody().strength(-260))
      .force("link", forceLink(links).id((d: KNode) => d.id).distance(85).strength(0.5))
      .force("center", forceCenter(w / 2, h / 2))
      .force("collide", forceCollide().radius((d: KNode) => radius(d) + 14))
      .on("tick", () => setTick((t) => t + 1));
    simRef.current = sim;
    setView({ k: 1, tx: 0, ty: 0 });
    return () => { sim.stop(); };
  }, [graph]);

  const toGraph = (clientX: number, clientY: number) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left - view.tx) / view.k, y: (clientY - r.top - view.ty) / view.k };
  };

  // 노드 드래그
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (drag.current) {
        const n = nodesRef.current.find((x) => x.id === drag.current!.id);
        if (n) { const p = toGraph(e.clientX, e.clientY); n.fx = p.x; n.fy = p.y; }
      } else if (pan.current) {
        setView((v) => ({ ...v, tx: pan.current!.tx + (e.clientX - pan.current!.x), ty: pan.current!.ty + (e.clientY - pan.current!.y) }));
      }
    };
    const up = () => {
      if (drag.current) {
        const n = nodesRef.current.find((x) => x.id === drag.current!.id);
        if (n) { n.fx = null; n.fy = null; }
        simRef.current?.alphaTarget(0);
        drag.current = null;
      }
      pan.current = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [view]);

  const onWheel = (e: React.WheelEvent) => {
    const r = wrapRef.current!.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setView((v) => {
      const k = Math.min(3, Math.max(0.3, v.k * factor));
      return { k, tx: mx - (mx - v.tx) * (k / v.k), ty: my - (my - v.ty) * (k / v.k) };
    });
  };

  const generate = async () => {
    if (busy) return;
    setBusy(true); setStatus("연결 중…");
    try {
      const res = await fetch("/api/keyword-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(refId ? { ref: refId } : {}),
      });
      const reader = res.body!.getReader();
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
          if (ev.type === "status") setStatus(ev.text);
          else if (ev.type === "done") { setGraph(ev.graph); setStatus(`✓ ${ev.graph.nodes.length}개 키워드`); }
          else if (ev.type === "error") setStatus("오류: " + ev.error);
        }
      }
    } catch { setStatus("네트워크 오류"); }
    setBusy(false);
  };

  const nodes = nodesRef.current;
  const links = linksRef.current;
  const neighbors = (id: string) => new Set(links.flatMap((l) => {
    const s = typeof l.source === "object" ? l.source.id : l.source;
    const t = typeof l.target === "object" ? l.target.id : l.target;
    return s === id ? [t] : t === id ? [s] : [];
  }));
  const hl = hover ? neighbors(hover) : null;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <h1 className="font-medium">🕸 {title ?? "키워드 네트워크 맵"}</h1>
        <span className="text-xs text-[var(--muted)]">
          {refId ? "이 논문의 개념 지형" : "연구 지형 한눈에"} — 노드 크기=중요도, 색=주제군. 드래그·휠 줌.
        </span>
        <button onClick={generate} disabled={busy} className="ml-auto px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">
          {busy ? "생성 중…" : graph ? "🔄 재생성" : "🤖 생성"}
        </button>
        {(busy || status) && <span className="text-xs text-[var(--accent)]">{status}{busy && <span className="ml-1 animate-pulse">●</span>}</span>}
      </div>

      {/* 클러스터 범례 + 주제군별 추천 저널 색인 */}
      {clusters.length > 0 && (
        <div className="flex flex-wrap gap-2 px-5 py-2 border-b border-[var(--border)]">
          {clusters.map((c) => {
            const journals = journalsByCluster.get(c) ?? [];
            return (
              <div key={c} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: colorOf(c) }} /> {c}
                </div>
                {journals.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 max-w-72">
                    {journals.map((j) => (
                      <span key={j} className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--muted)]">📚 {j}</span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div ref={wrapRef} className="flex-1 min-h-0 relative bg-[var(--background)] overflow-hidden">
        {!graph && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[var(--muted)]">
            아직 맵이 없습니다. 우상단 &ldquo;🤖 생성&rdquo;을 누르세요.
          </div>
        )}
        {graph && (
          <svg
            className="w-full h-full cursor-grab active:cursor-grabbing"
            onWheel={onWheel}
            onPointerDown={(e) => { pan.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty }; }}
          >
            <g transform={`translate(${view.tx},${view.ty}) scale(${view.k})`}>
              {links.map((l, i) => {
                const s = typeof l.source === "object" ? l.source : nodes.find((n) => n.id === l.source);
                const t = typeof l.target === "object" ? l.target : nodes.find((n) => n.id === l.target);
                if (!s || !t) return null;
                const dim = hover && !(hl?.has(s.id) && hl?.has(t.id)) && s.id !== hover && t.id !== hover;
                return <line key={i} x1={s.x} y1={s.y} x2={t.x} y2={t.y} stroke="var(--border)" strokeWidth={1} opacity={dim ? 0.12 : 0.5} />;
              })}
              {nodes.map((n) => {
                const dim = hover && hover !== n.id && !hl?.has(n.id);
                return (
                  <g key={n.id} transform={`translate(${n.x ?? 0},${n.y ?? 0})`}
                     onPointerDown={(e) => { e.stopPropagation(); drag.current = { id: n.id }; simRef.current?.alphaTarget(0.3).restart(); }}
                     onPointerEnter={() => setHover(n.id)} onPointerLeave={() => setHover(null)}
                     style={{ cursor: "pointer", opacity: dim ? 0.25 : 1 }}>
                    <circle r={radius(n)} fill={colorOf(n.cluster)} stroke="#0b0f17" strokeWidth={1.5} />
                    <text x={radius(n) + 3} y={4} fontSize={11 + (n.weight ?? 1)} fill="var(--foreground)" style={{ pointerEvents: "none", userSelect: "none" }}>{n.label}</text>
                  </g>
                );
              })}
            </g>
          </svg>
        )}
      </div>
    </div>
  );
}
