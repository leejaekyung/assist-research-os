import Link from "next/link";
import { notFound } from "next/navigation";
import { getReferenceById } from "@/lib/vault";
import { getKeywordMapForRef } from "@/lib/keywordmap";
import KeywordMap from "@/components/KeywordMap";

export const dynamic = "force-dynamic";

export default async function ReferenceKeywordsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ref = await getReferenceById(id);
  if (!ref) notFound();
  const g = await getKeywordMapForRef(id);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-5 py-2 border-b border-[var(--border)] bg-[var(--surface)] text-sm">
        <Link href={`/references/${id}`} className="text-[var(--muted)] hover:text-[var(--foreground)]">
          ← {ref.title.length > 50 ? ref.title.slice(0, 50) + "…" : ref.title}
        </Link>
      </div>
      <div className="flex-1 min-h-0">
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <KeywordMap initial={g as any} refId={id} title="논문 키워드 맵" />
      </div>
    </div>
  );
}
