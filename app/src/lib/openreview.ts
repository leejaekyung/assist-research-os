// OpenReview API v2 — 유사 논문의 실제 동료심사 리뷰 수집.
const API = "https://api2.openreview.net";

// API v2는 {value: ...} 래핑. 벗겨낸다.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function uv(x: any): any {
  return x && typeof x === "object" && "value" in x ? x.value : x;
}
async function j(url: string) {
  const r = await fetch(url, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`OpenReview ${r.status}`);
  return r.json();
}

export interface CollectedReview {
  rating?: string;
  summary?: string;
  strengths?: string;
  weaknesses?: string;
  contribution?: string;
  soundness?: string;
  presentation?: string;
}
export interface CollectedPaper {
  title: string;
  venue: string;
  reviews: CollectedReview[];
}

export type CollectEvent =
  | { type: "status"; text: string }
  | { type: "data"; papers: CollectedPaper[] };

export async function* collectReviews(
  query: string,
  opts: { maxPapers?: number; maxReviewsPerPaper?: number; scanLimit?: number } = {},
): AsyncGenerator<CollectEvent> {
  const maxPapers = opts.maxPapers ?? 8;
  const maxReviews = opts.maxReviewsPerPaper ?? 4;
  const scanLimit = opts.scanLimit ?? 30;

  yield { type: "status", text: `OpenReview 검색: "${query}"` };
  const d = await j(`${API}/notes/search?term=${encodeURIComponent(query)}&limit=${scanLimit}&source=forum`);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const notes: any[] = d.notes ?? [];

  const papers: CollectedPaper[] = [];
  for (const n of notes) {
    if (papers.length >= maxPapers) break;
    const forum = n.forum;
    if (!forum) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let sub: any[];
    try {
      sub = (await j(`${API}/notes?forum=${forum}`)).notes ?? [];
    } catch {
      continue;
    }
    const reviews = sub
      .filter((x) => {
        const invs: string[] = x.invitations ?? [];
        const isReview =
          invs.some((i) => /Official_Review|\/Review/i.test(i)) &&
          !invs.some((i) => /Archive|Direct_Upload|Comment|Decision|Meta/i.test(i));
        const c = x.content ?? {};
        const hasFields = ["rating", "recommendation", "strengths", "weaknesses", "soundness", "review"].some((k) => k in c);
        return isReview && hasFields;
      })
      .slice(0, maxReviews);

    if (reviews.length) {
      const title = uv(n.content?.title) ?? "(제목 없음)";
      const venue = uv(n.content?.venue) ?? "";
      papers.push({
        title: String(title),
        venue: String(venue),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        reviews: reviews.map((r: any) => {
          const c = r.content ?? {};
          const g = (k: string): string | undefined => {
            const v = uv(c[k]);
            if (v == null) return undefined;
            return typeof v === "string" ? v.slice(0, 600) : String(v);
          };
          return {
            rating: g("rating") ?? g("recommendation"),
            summary: g("summary"),
            strengths: g("strengths"),
            weaknesses: g("weaknesses"),
            contribution: g("contribution"),
            soundness: g("soundness"),
            presentation: g("presentation"),
          };
        }),
      });
      const total = papers.reduce((a, p) => a + p.reviews.length, 0);
      yield { type: "status", text: `수집 ${papers.length}편 / 리뷰 ${total}개 — ${String(title).slice(0, 40)}` };
    }
  }
  yield { type: "data", papers };
}
