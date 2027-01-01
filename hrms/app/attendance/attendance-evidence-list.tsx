import { MapPin } from "lucide-react";
import type { AttendanceEvidenceItem } from "@/lib/attendance-evidence";
import { punchActionLabels, punchActionSchema } from "@/lib/punch-flow";
import { locationVerificationLabels, punchEventLabels, punchSourceLabels } from "@/lib/punch-contract";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { AutomaticMealEvidence } from "./automatic-meal-evidence";
import { ApprovedCorrectionEvidence } from "./approved-correction-evidence";

export function AttendanceEvidenceList({ items }: { items: AttendanceEvidenceItem[] }) {
  return <div className="attendance-evidence-list">{items.map(item => {
    if (item.kind === "automatic") return <article className="automatic-meal-evidence" key={`automatic:${item.record.id}`}><AutomaticMealEvidence record={item.record}/></article>;
    if (item.kind === "correction") return <article className="approved-correction-evidence" key={`correction:${item.record.id}`}><ApprovedCorrectionEvidence record={item.record}/></article>;
    const record = item.record;
    const action = punchActionSchema.safeParse(record.punch_action);
    return <article key={`punch:${record.id}`}>
      <span className={`attendance-event ${record.event_type}`}>{action.success ? punchActionLabels[action.data] : punchEventLabels[record.event_type]}</span>
      <div><strong>{formatTaipeiDateTime(record.occurred_at)}</strong><small>{punchSourceLabels[record.source]}</small>{item.corrected ? <small>原始打卡（已有核准補卡）</small> : null}</div>
      <div><span><MapPin size={14}/> {record.source === "qr" ? "授權機器驗證" : locationVerificationLabels[record.location_verification]}</span>{record.source === "web_gps" && record.accuracy_m != null ? <small>GPS 誤差約 {Number(record.accuracy_m).toFixed(0)} 公尺</small> : null}</div>
    </article>;
  })}{!items.length ? <div className="admin-empty"><strong>當日沒有打卡或核准補卡紀錄</strong></div> : null}</div>;
}
