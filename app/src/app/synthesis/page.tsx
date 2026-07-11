import { ensureSynthesis, SYNTH_PATH } from "@/lib/synthesize";
import LiveEditor from "@/components/LiveEditor";
import SynthesizeButton from "@/components/SynthesizeButton";

export const dynamic = "force-dynamic";

export default async function SynthesisPage() {
  await ensureSynthesis();
  return (
    <div className="flex flex-col h-full">
      <div className="px-5 pt-4">
        <h1 className="text-xl font-semibold">누적 지식 (Knowledge Synthesis)</h1>
        <p className="text-sm text-[var(--muted)] mt-0.5 mb-1">
          흩어진 지식 노트·문헌·개념을 하나의 살아있는 문서로 통합. 자료가 쌓일 때마다 갱신하면 기존 내용을 보존·발전시킵니다.
        </p>
      </div>
      <SynthesizeButton />
      <div className="flex-1 min-h-0">
        <LiveEditor path={SYNTH_PATH} />
      </div>
    </div>
  );
}
