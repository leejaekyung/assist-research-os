import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import { safeJoin } from "@/lib/paths";
import { getEvidence } from "@/lib/vault";
import type { EvidenceFile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getEvidence());
}

// 패키지 1개 저장:  PUT /api/evidence  { package: "P1", ...EvidenceFile }
export async function PUT(req: NextRequest) {
  const ev = (await req.json()) as EvidenceFile;
  if (!ev || !/^[A-Za-z0-9_]+$/.test(ev.package)) {
    return Response.json({ error: "invalid package" }, { status: 400 });
  }
  const abs = safeJoin(`_data/evidence/${ev.package}.json`);
  await fs.writeFile(abs, JSON.stringify(ev, null, 2) + "\n", "utf8");
  return Response.json({ ok: true });
}
