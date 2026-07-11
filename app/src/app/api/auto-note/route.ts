import type { NextRequest } from "next/server";
import { autoNoteFromSource, type NoteDomain } from "@/lib/auto-note";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// POST /api/auto-note { domain, path?, text?, label } → { ok, notes: string[] }
export async function POST(req: NextRequest) {
  try {
    const { path, text, label } = (await req.json()) as {
      path?: string;
      text?: string;
      label?: string;
    };
    const d: NoteDomain = "research";
    const notes = await autoNoteFromSource(d, { path, text, label: label ?? path ?? "자료" });
    return Response.json({ ok: true, notes });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
