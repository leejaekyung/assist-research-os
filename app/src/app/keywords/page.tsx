import { getKeywordMap } from "@/lib/keywordmap";
import KeywordMap from "@/components/KeywordMap";

export const dynamic = "force-dynamic";

export default async function KeywordsPage() {
  const g = await getKeywordMap();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <KeywordMap initial={g as any} />;
}
