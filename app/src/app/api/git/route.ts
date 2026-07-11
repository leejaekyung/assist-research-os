import type { NextRequest } from "next/server";
import { getGitStatus, commitAndPush, pull } from "@/lib/git";

export const dynamic = "force-dynamic";

// GitHub 동기화 — 로컬 서버에서 monorepo git 을 직접 조작.
export async function GET() {
  return Response.json(await getGitStatus());
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    message?: string;
  };

  switch (body.action) {
    case "push":
      return Response.json(await commitAndPush(body.message ?? ""));
    case "pull":
      return Response.json(await pull());
    default:
      return Response.json({ ok: false, message: "알 수 없는 작업" }, { status: 400 });
  }
}
