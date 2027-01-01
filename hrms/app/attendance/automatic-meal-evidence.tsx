import { formatTaipeiDateTime } from "@/lib/schedule-display";
import type { AutomaticMealRecord } from "@/lib/automatic-meals";

export function AutomaticMealEvidence({ record }: { record: Pick<AutomaticMealRecord, "started_at" | "resumes_at"> }) {
  return <>
    <span className="attendance-event clock_out">開始下午吃飯</span>
    <div><strong>{formatTaipeiDateTime(record.started_at)}</strong><small>系統自動紀錄</small></div>
    <div><span>餐休結束：{formatTaipeiDateTime(record.resumes_at)}</span><small>{Date.parse(record.resumes_at) > Date.now() ? "餐休中，上班時間從餐休結束後起算" : "有效上班從餐休結束後起算"}</small></div>
  </>;
}
