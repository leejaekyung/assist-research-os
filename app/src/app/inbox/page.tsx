import { getInbox } from "@/lib/vault";
import InboxClient from "@/components/InboxClient";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const files = await getInbox();
  return (
    <div className="p-8 max-w-4xl">
      <h1 className="text-2xl font-semibold">Inbox</h1>
      <p className="text-sm text-[var(--muted)] mt-1 mb-6">
        무엇이든 던져두세요. <b>🤖 AI 정리 제안</b>을 누르면 앱이 분류·요약해 vault의 올바른 위치를 제안하고,
        승인하면 저장됩니다. 또는 대화 중에 저(Claude)에게 <code>_inbox</code> 정리를 맡기셔도 됩니다.
      </p>
      <InboxClient initial={files} />
    </div>
  );
}
