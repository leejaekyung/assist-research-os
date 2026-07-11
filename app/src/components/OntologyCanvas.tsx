"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ReactFlow, ReactFlowProvider, Background, Controls, MiniMap,
  useNodesState, useEdgesState, addEdge, Handle, Position,
  type Node, type Edge, type Connection, type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

export interface Entity { kind: string; label: string; path: string }

const KIND: Record<string, { label: string; color: string; bg: string }> = {
  chapter: { label: "장", color: "#a78bfa", bg: "#241f3a" },
  section: { label: "섹션", color: "#94a3b8", bg: "#1f2733" },
  concept: { label: "개념", color: "#6366f1", bg: "#1c2046" },
  claim: { label: "주장", color: "#f59e0b", bg: "#332813" },
  evidence: { label: "실증", color: "#10b981", bg: "#0f2c25" },
  idea: { label: "인사이트", color: "#ec4899", bg: "#341c2b" },
  theory: { label: "이론", color: "#22d3ee", bg: "#0d2c37" },
};
const KIND_ORDER = Object.keys(KIND);

const rid = () => "n" + Math.random().toString(36).slice(2, 9);

function refToRoute(ref?: string): string | null {
  if (!ref) return null;
  const base = ref.split("/").pop()?.replace(/\.[^.]+$/, "") ?? "";
  if (ref.startsWith("05_Thesis_Chapters/")) return `/thesis/${base}`;
  if (ref.startsWith("03_Concepts/")) return `/concepts/${base}`;
  if (ref.startsWith("_data/artifacts/")) return `/artifacts/${base}`;
  if (ref.startsWith("_data/theory/")) return `/theory/${base}`;
  if (ref.startsWith("06_Figures_Tables/diagrams/")) return `/ontology/${base}`;
  if (ref.startsWith("_data/evidence/")) return `/evidence`;
  return null;
}

// 마크다운을 문단 블록으로 분리 (frontmatter 제거, 빈 줄 기준)
function splitParagraphs(md: string): string[] {
  const body = md.replace(/^---\n[\s\S]*?\n---\n?/, "");
  return body
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && !/^[-=*]{3,}$/.test(s) && !/^<!--/.test(s));
}

// AI가 반환한 그래프를 컬럼별로 자동 배치
const COLX: Record<string, number> = { concept: 40, theory: 40, idea: 40, claim: 380, section: 380, chapter: 720, evidence: 1040 };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function layoutGraph(g: { nodes: any[]; edges: any[] }): { nodes: Node[]; edges: Edge[] } {
  const cnt: Record<number, number> = {};
  const ids = new Set(g.nodes.map((n) => n.id));
  const nodes: Node[] = g.nodes.map((n) => {
    const x = COLX[n.kind] ?? 380;
    const idx = (cnt[x] = (cnt[x] ?? 0) + 1) - 1;
    return { id: n.id, type: "card", position: { x, y: 30 + idx * 90 }, data: { label: n.label, kind: n.kind, ...(n.ref ? { ref: n.ref } : {}) } };
  });
  const edges: Edge[] = g.edges
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e, i) => ({ id: `e${i}_${Math.random().toString(36).slice(2, 6)}`, source: e.source, target: e.target, label: e.label }));
  return { nodes, edges };
}

function CardNode({ data, selected }: NodeProps) {
  const d = data as { label?: string; kind?: string; ref?: string; paragraph?: string };
  const k = KIND[d.kind ?? "section"] ?? KIND.section;
  return (
    <div
      style={{ borderColor: k.color, background: k.bg }}
      className={`rounded-lg border-2 px-3 py-2 min-w-[130px] max-w-[230px] ${selected ? "ring-2 ring-white/50" : ""}`}
    >
      <Handle type="target" position={Position.Left} style={{ background: k.color }} />
      <div className="text-[9px] uppercase tracking-wide" style={{ color: k.color }}>
        {k.label}{d.ref ? " · 📎" : ""}{d.paragraph ? " · ¶" : ""}
      </div>
      <div className="text-xs text-white leading-snug mt-0.5 whitespace-pre-wrap break-words">{d.label || "(빈 카드)"}</div>
      <Handle type="source" position={Position.Right} style={{ background: k.color }} />
    </div>
  );
}
const nodeTypes = { card: CardNode };

function Inner({ path, title, initialNodes, initialEdges, entities, refId, autoSeed }: {
  path: string; title: string; initialNodes: Node[]; initialEdges: Edge[]; entities: Entity[]; refId?: string; autoSeed?: boolean;
}) {
  const router = useRouter();
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selNode, setSelNode] = useState<string | null>(null);
  const [selEdge, setSelEdge] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [paraOptions, setParaOptions] = useState<string[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const first = useRef(true);

  const persist = useCallback((ns: Node[], es: Edge[]) => {
    setSaveState("saving");
    fetch("/api/file", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path,
        content: JSON.stringify({
          title,
          nodes: ns.map((n) => ({ id: n.id, type: n.type, position: n.position, data: n.data })),
          edges: es.map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label, data: e.data })),
        }, null, 2),
      }),
    }).then(() => { setSaveState("saved"); setTimeout(() => setSaveState((s) => s === "saved" ? "idle" : s), 1200); })
      .catch(() => setSaveState("idle"));
  }, [path, title]);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => persist(nodes, edges), 700);
  }, [nodes, edges, persist]);

  // 선택된 카드의 연결 항목이 .md면 그 문단 목록을 불러와 드롭다운 제공
  const selRef = nodes.find((n) => n.id === selNode)?.data?.ref as string | undefined;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!selRef || !selRef.endsWith(".md")) { setParaOptions([]); return; }
    let cancelled = false;
    fetch(`/api/file?path=${encodeURIComponent(selRef)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d?.content) setParaOptions(splitParagraphs(d.content)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [selRef]);

  const onConnect = useCallback((c: Connection) =>
    setEdges((eds) => addEdge({ ...c, id: "e" + Math.random().toString(36).slice(2, 9), label: "관련" }, eds)), [setEdges]);

  const addCard = (kind: string, label?: string, ref?: string) => {
    const node: Node = {
      id: rid(), type: "card",
      position: { x: 80 + Math.random() * 240, y: 80 + Math.random() * 240 },
      data: { label: label ?? KIND[kind].label, kind, ...(ref ? { ref } : {}) },
    };
    setNodes((ns) => [...ns, node]);
    setSelNode(node.id); setSelEdge(null);
  };

  const updateNode = (id: string, patch: Record<string, unknown>) =>
    setNodes((ns) => ns.map((n) => n.id === id ? { ...n, data: { ...n.data, ...patch } } : n));
  const deleteNode = (id: string) => {
    setNodes((ns) => ns.filter((n) => n.id !== id));
    setEdges((es) => es.filter((e) => e.source !== id && e.target !== id));
    setSelNode(null);
  };
  const updateEdge = (id: string, label: string) =>
    setEdges((es) => es.map((e) => e.id === id ? { ...e, label } : e));
  const deleteEdge = (id: string) => { setEdges((es) => es.filter((e) => e.id !== id)); setSelEdge(null); };

  const runGen = async () => {
    if (aiBusy) return;
    if (nodes.length && !confirm("AI가 생성한 그래프로 현재 캔버스를 대체합니다. 계속할까요?")) return;
    setAiBusy(true); setAiStatus("연결 중…");
    try {
      const res = await fetch("/api/graph-gen", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: aiPrompt, ...(refId ? { ref: refId } : {}) }),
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
          if (ev.type === "status") setAiStatus(ev.text);
          else if (ev.type === "graph") {
            const g = layoutGraph(ev.graph);
            setNodes(g.nodes); setEdges(g.edges);
            setAiStatus(`완성: 노드 ${g.nodes.length} · 관계 ${g.edges.length}`);
            setSelNode(null); setSelEdge(null);
            setTimeout(() => setAiOpen(false), 800);
          } else if (ev.type === "error") setAiStatus("오류: " + ev.error);
        }
      }
    } catch {
      setAiStatus("네트워크 오류");
    }
    setAiBusy(false);
  };

  // 논문별 캔버스: 비어 있으면 PDF 원문 기반으로 초기 그래프를 한 번 자동 생성
  const autoSeeded = useRef(false);
  useEffect(() => {
    if (autoSeed && refId && initialNodes.length === 0 && !autoSeeded.current) {
      autoSeeded.current = true;
      runGen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const node = nodes.find((n) => n.id === selNode);
  const edge = edges.find((e) => e.id === selEdge);
  const nd = (node?.data ?? {}) as { label?: string; kind?: string; ref?: string; paragraph?: string };

  return (
    <div className="flex h-full">
      <div className="flex-1 relative">
        {/* 툴바 */}
        <div className="absolute z-10 top-2 left-2 right-2 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--surface)]/90 border border-[var(--border)] px-2 py-1.5 backdrop-blur text-xs">
          <span className="text-[var(--muted)]">+ 카드:</span>
          {KIND_ORDER.map((k) => (
            <button key={k} onClick={() => addCard(k)} style={{ color: KIND[k].color, borderColor: KIND[k].color }} className="px-1.5 py-0.5 rounded border">
              {KIND[k].label}
            </button>
          ))}
          <select value="" onChange={(e) => { const en = entities.find((x) => x.path === e.target.value); if (en) addCard(en.kind in KIND ? en.kind : "concept", en.label, en.path); }}
            className="ml-2 px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-[var(--muted)] outline-none max-w-44">
            <option value="">＋ 기존 항목 재사용</option>
            {entities.map((en) => <option key={en.path} value={en.path}>[{KIND[en.kind]?.label ?? en.kind}] {en.label.slice(0, 30)}</option>)}
          </select>
          <button onClick={() => setAiOpen((o) => !o)} className="ml-2 px-2 py-0.5 rounded bg-[var(--accent)] text-white">
            🤖 AI 생성
          </button>
          <span className="ml-auto text-[var(--muted)]">
            {saveState === "saving" ? "저장 중…" : saveState === "saved" ? "✓ 저장됨" : "노드 연결: 카드 우측 점을 드래그"}
          </span>
        </div>

        {/* AI 자동 생성 바 */}
        {aiOpen && (
          <div className="absolute z-10 top-12 left-2 right-2 flex flex-wrap items-center gap-2 rounded-lg bg-[var(--surface)] border border-[var(--accent)] px-2 py-2 text-xs">
            <input
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") runGen(); }}
              placeholder="예: 7개 장과 핵심 개념을 관계로 / ch5 사례분석을 세부 카드로 분해 / 비워두면 전체 구조 자동 생성"
              className="flex-1 min-w-72 rounded bg-[var(--background)] border border-[var(--border)] px-2 py-1.5 outline-none"
            />
            <button onClick={runGen} disabled={aiBusy} className="px-3 py-1.5 rounded bg-[var(--accent)] text-white disabled:opacity-50">
              {aiBusy ? "생성 중…" : "생성 → 캔버스 대체"}
            </button>
            {(aiBusy || aiStatus) && <span className="text-[var(--accent-2)]">{aiStatus}{aiBusy && <span className="ml-1 animate-pulse">●</span>}</span>}
          </div>
        )}

        <div style={{ width: "100%", height: "100%" }}>
          <ReactFlow
            nodes={nodes} edges={edges}
            onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
            nodeTypes={nodeTypes} colorMode="dark" fitView
            onNodeClick={(_, n) => { setSelNode(n.id); setSelEdge(null); }}
            onEdgeClick={(_, e) => { setSelEdge(e.id); setSelNode(null); }}
            onPaneClick={() => { setSelNode(null); setSelEdge(null); }}
          >
            <Background />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        </div>
      </div>

      {/* 상세 패널 */}
      {(node || edge) && (
        <div className="w-72 shrink-0 border-l border-[var(--border)] bg-[var(--surface)] p-3 overflow-y-auto text-sm">
          {node && (
            <div className="space-y-3">
              <div className="text-xs text-[var(--muted)]">카드 편집</div>
              <textarea value={nd.label ?? ""} onChange={(e) => updateNode(node.id, { label: e.target.value })} rows={2}
                className="w-full resize-none rounded bg-[var(--background)] border border-[var(--border)] px-2 py-1.5 text-sm outline-none" placeholder="라벨" />
              <label className="block text-xs text-[var(--muted)]">유형
                <select value={nd.kind ?? "section"} onChange={(e) => updateNode(node.id, { kind: e.target.value })}
                  className="mt-1 w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none">
                  {KIND_ORDER.map((k) => <option key={k} value={k}>{KIND[k].label}</option>)}
                </select>
              </label>
              <label className="block text-xs text-[var(--muted)]">연결 항목(재사용)
                <select value={nd.ref ?? ""} onChange={(e) => updateNode(node.id, { ref: e.target.value })}
                  className="mt-1 w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none">
                  <option value="">없음</option>
                  {entities.map((en) => <option key={en.path} value={en.path}>{en.label.slice(0, 34)}</option>)}
                </select>
              </label>
              {paraOptions.length > 0 && (
                <label className="block text-xs text-[var(--muted)]">문단 선택 ({paraOptions.length}개)
                  <select value="" onChange={(e) => { if (e.target.value) updateNode(node.id, { paragraph: e.target.value }); }}
                    className="mt-1 w-full px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none">
                    <option value="">— 연결할 문단 고르기 —</option>
                    {paraOptions.map((p, i) => <option key={i} value={p}>{p.replace(/\n/g, " ").slice(0, 60)}</option>)}
                  </select>
                </label>
              )}
              <label className="block text-xs text-[var(--muted)]">연결된 문단{nd.ref && !nd.ref.endsWith(".md") ? "(스니펫)" : nd.ref ? " (위에서 선택/수정)" : "(스니펫)"}
                <textarea value={nd.paragraph ?? ""} onChange={(e) => updateNode(node.id, { paragraph: e.target.value })} rows={4}
                  className="mt-1 w-full resize-none rounded bg-[var(--background)] border border-[var(--border)] px-2 py-1.5 text-xs outline-none font-mono" placeholder="연결 항목(장)을 고르면 위 드롭다운에서 문단 선택, 또는 직접 붙여넣기" />
              </label>
              {refToRoute(nd.ref) && (
                <button
                  onClick={() => {
                    const r = refToRoute(nd.ref)!;
                    const backId = path.split("/").pop()?.replace(".graph.json", "") ?? "";
                    const canvasRoute = `/canvas/${backId}`;
                    const from = `from=${encodeURIComponent(canvasRoute)}`;
                    const q = nd.paragraph ? `?find=${encodeURIComponent(nd.paragraph.slice(0, 120))}&${from}` : `?${from}`;
                    router.push(r + q);
                  }}
                  className="w-full px-2 py-1.5 rounded bg-[var(--accent)] text-white text-xs"
                >
                  원본 열기{nd.paragraph ? " (문단으로 ¶)" : ""} →
                </button>
              )}
              <button onClick={() => deleteNode(node.id)} className="w-full px-2 py-1.5 rounded border border-[var(--border)] text-red-400 text-xs">카드 삭제</button>
            </div>
          )}
          {edge && (
            <div className="space-y-3">
              <div className="text-xs text-[var(--muted)]">연결(관계) 편집</div>
              <input value={typeof edge.label === "string" ? edge.label : ""} onChange={(e) => updateEdge(edge.id, e.target.value)}
                className="w-full rounded bg-[var(--background)] border border-[var(--border)] px-2 py-1.5 text-sm outline-none" placeholder="관계 (예: 도출한다, 근거가 된다, 반박한다)" />
              <button onClick={() => deleteEdge(edge.id)} className="w-full px-2 py-1.5 rounded border border-[var(--border)] text-red-400 text-xs">연결 삭제</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function OntologyCanvas(props: { path: string; title: string; initialNodes: Node[]; initialEdges: Edge[]; entities: Entity[]; refId?: string; autoSeed?: boolean }) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}
