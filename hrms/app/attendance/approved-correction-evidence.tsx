import type { ApprovedCorrection } from "@/lib/approved-corrections";
import { punchActionLabels, punchActionSchema } from "@/lib/punch-flow";
import { punchEventLabels } from "@/lib/punch-contract";
import { formatTaipeiDateTime } from "@/lib/schedule-display";

export function ApprovedCorrectionEvidence({ record }: { record: Pick<ApprovedCorrection,
  "punch_action" | "proposed_event_type" | "proposed_occurred_at" | "reason" | "decided_at"> }) {
  const action = punchActionSchema.safeParse(record.punch_action);
  return <>
    <span className={`attendance-event ${record.proposed_event_type}`}>
      {action.success ? punchActionLabels[action.data] : punchEventLabels[record.proposed_event_type]}
    </span>
    <div><strong>{formatTaipeiDateTime(record.proposed_occurred_at)}</strong><span className="correction-status approved">主管核准補卡</span></div>
    <div className="attendance-evidence"><span>補卡原因：{record.reason}</span><small>核准於 {formatTaipeiDateTime(record.decided_at)}</small></div>
  </>;
}
