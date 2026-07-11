import { execFile } from "node:child_process";
import { promisify } from "node:util";

// GitHub 동기화 헬퍼. 앱 cwd 는 app/ 이지만, vault 와 app 은 같은 monorepo git
// 저장소에 함께 추적된다 → repo 최상위에서 git 을 실행해 vault 변경까지 한 번에 동기화.

const pExecFile = promisify(execFile);

export interface GitFileChange {
  status: string; // porcelain XY 코드 (예: " M", "??", "A ")
  path: string;
}

export interface GitStatus {
  available: boolean; // git repo 인식 여부
  branch: string;
  remote: string | null; // origin URL
  lastCommit: { short: string; author: string; date: string; message: string } | null;
  changed: GitFileChange[];
  changedCount: number;
  ahead: number; // upstream 대비 앞선 커밋 수 (push 대기)
  behind: number; // upstream 대비 뒤처진 커밋 수 (pull 대기)
  clean: boolean;
  error?: string;
}

export interface GitActionResult {
  ok: boolean;
  message: string; // 사용자에게 보여줄 요약
  output?: string; // git stdout/stderr (상세)
}

let cachedRoot: string | null = null;

/** monorepo git 최상위 절대경로 (app/ 의 부모). 결과를 캐시. */
async function repoRoot(): Promise<string> {
  if (cachedRoot) return cachedRoot;
  const { stdout } = await pExecFile("git", ["rev-parse", "--show-toplevel"]);
  cachedRoot = stdout.trim();
  return cachedRoot;
}

/** repo 최상위에서 git 실행. throw 하지 않고 {stdout, stderr, code} 반환. */
async function git(
  args: string[],
): Promise<{ stdout: string; stderr: string; code: number }> {
  const cwd = await repoRoot();
  try {
    const { stdout, stderr } = await pExecFile("git", args, {
      cwd,
      maxBuffer: 10 * 1024 * 1024,
    });
    return { stdout, stderr, code: 0 };
  } catch (e) {
    const err = e as { stdout?: string; stderr?: string; code?: number };
    return {
      stdout: err.stdout ?? "",
      stderr: err.stderr ?? String(e),
      code: typeof err.code === "number" ? err.code : 1,
    };
  }
}

export async function getGitStatus(): Promise<GitStatus> {
  const empty: GitStatus = {
    available: false,
    branch: "",
    remote: null,
    lastCommit: null,
    changed: [],
    changedCount: 0,
    ahead: 0,
    behind: 0,
    clean: true,
  };

  const top = await git(["rev-parse", "--is-inside-work-tree"]);
  if (top.code !== 0 || top.stdout.trim() !== "true") {
    return { ...empty, error: "git 저장소가 아닙니다." };
  }

  const branchRes = await git(["rev-parse", "--abbrev-ref", "HEAD"]);
  const branch = branchRes.stdout.trim() || "(detached)";

  const remoteRes = await git(["remote", "get-url", "origin"]);
  const remote = remoteRes.code === 0 ? remoteRes.stdout.trim() : null;

  // 마지막 커밋 — 단위 구분자(\x1f)로 안전 파싱
  const logRes = await git(["log", "-1", "--date=short", "--format=%h%x1f%an%x1f%ad%x1f%s"]);
  let lastCommit: GitStatus["lastCommit"] = null;
  if (logRes.code === 0 && logRes.stdout.trim()) {
    const [short, author, date, message] = logRes.stdout.trim().split("\x1f");
    lastCommit = { short, author, date, message };
  }

  // 변경 파일 (staged + unstaged + untracked)
  const statusRes = await git(["status", "--porcelain"]);
  const changed: GitFileChange[] = statusRes.stdout
    .split("\n")
    .filter((l) => l.length > 0)
    .map((l) => ({ status: l.slice(0, 2), path: l.slice(3) }));

  // upstream 대비 ahead/behind (upstream 없으면 0)
  let ahead = 0;
  let behind = 0;
  const counts = await git(["rev-list", "--left-right", "--count", "@{upstream}...HEAD"]);
  if (counts.code === 0) {
    const m = counts.stdout.trim().split(/\s+/);
    behind = parseInt(m[0] ?? "0", 10) || 0;
    ahead = parseInt(m[1] ?? "0", 10) || 0;
  }

  return {
    available: true,
    branch,
    remote,
    lastCommit,
    changed: changed.slice(0, 200), // 페이로드 보호
    changedCount: changed.length,
    ahead,
    behind,
    clean: changed.length === 0,
  };
}

/** 모든 변경을 스테이징 → 커밋 → 푸시. 변경/앞선 커밋이 없으면 그대로 보고. */
export async function commitAndPush(message: string): Promise<GitActionResult> {
  const add = await git(["add", "-A"]);
  if (add.code !== 0) {
    return { ok: false, message: "스테이징 실패", output: add.stderr };
  }

  // 스테이징된 변경이 있는지 확인 (있을 때만 커밋)
  const staged = await git(["status", "--porcelain"]);
  const hasChanges = staged.stdout.trim().length > 0;

  if (hasChanges) {
    const msg = message.trim() || "Research OS 동기화";
    const commit = await git(["commit", "-m", msg]);
    if (commit.code !== 0) {
      return { ok: false, message: "커밋 실패", output: commit.stderr || commit.stdout };
    }
  }

  // 앞선 커밋이 없고 방금 커밋도 안 했으면 푸시할 게 없음
  const status = await getGitStatus();
  if (!hasChanges && status.ahead === 0) {
    return { ok: true, message: "변경사항이 없어 이미 최신 상태입니다." };
  }

  // 푸시 — upstream 미설정 시 -u 로 재시도
  let push = await git(["push"]);
  if (push.code !== 0 && /no upstream|set-upstream/i.test(push.stderr)) {
    push = await git(["push", "-u", "origin", status.branch]);
  }
  if (push.code !== 0) {
    return { ok: false, message: "푸시 실패 (원격 인증/충돌 확인)", output: push.stderr || push.stdout };
  }

  return {
    ok: true,
    message: hasChanges ? "커밋 후 GitHub 로 푸시 완료." : "대기 중이던 커밋을 GitHub 로 푸시 완료.",
    output: push.stderr || push.stdout,
  };
}

/** 원격에서 가져오기 (pull). 로컬 변경은 autostash 로 보호. */
export async function pull(): Promise<GitActionResult> {
  const res = await git(["pull", "--no-rebase", "--autostash"]);
  if (res.code !== 0) {
    return { ok: false, message: "풀 실패 (충돌 시 수동 해결 필요)", output: res.stderr || res.stdout };
  }
  return { ok: true, message: "GitHub 에서 최신 변경을 가져왔습니다.", output: res.stdout || res.stderr };
}
