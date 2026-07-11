import Link from "next/link";
import { getConcepts } from "@/lib/vault";
import CreateButton from "@/components/CreateButton";

export const dynamic = "force-dynamic";

const STATUS_COLOR: Record<string, string> = {
  draft: "text-yellow-400",
  defined: "text-blue-400",
  locked: "text-[var(--accent-2)]",
};

export default async function ConceptsPage() {
  const concepts = await getConcepts();
  return (
    <div className="p-8 max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Concept Dictionary</h1>
          <p className="text-sm text-[var(--muted)] mt-1">핵심 개념 사전 — 정의·선행연구 차이·논문 역할·실증 근거</p>
        </div>
        <CreateButton kind="concept" label="새 개념" routeBase="/concepts" />
      </div>

      <div className="mt-6 grid gap-2">
        {concepts.map((c) => (
          <Link
            key={c.id}
            href={`/concepts/${c.id}`}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--accent)] transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="font-medium">{c.term}</span>
              {c.term_ko && <span className="text-sm text-[var(--muted)]">{c.term_ko}</span>}
              <span className={`ml-auto text-xs ${STATUS_COLOR[c.status ?? ""] ?? "text-[var(--muted)]"}`}>
                {c.status ?? "—"}
              </span>
              {c.category === "core-contribution" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent)]/20 text-[var(--accent)]">
                  core
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
