import Link from "next/link";
import { notFound } from "next/navigation";
import { getConcepts } from "@/lib/vault";
import LiveEditor from "@/components/LiveEditor";

export const dynamic = "force-dynamic";

export default async function ConceptEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const concept = (await getConcepts()).find((c) => c.id === id);
  if (!concept) notFound();

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <Link href="/concepts" className="text-[var(--muted)] hover:text-[var(--foreground)] text-sm">
          ← 개념
        </Link>
        <h1 className="font-medium">{concept.term}</h1>
        {concept.term_ko && <span className="text-sm text-[var(--muted)]">{concept.term_ko}</span>}
      </div>
      <div className="flex-1 min-h-0">
        <LiveEditor path={concept.file} />
      </div>
    </div>
  );
}
