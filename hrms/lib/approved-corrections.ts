import type { Database } from "@/lib/database";
import { attendanceTimeline, type AutomaticMealRecord } from "@/lib/automatic-meals";

type CorrectionRequest = Database["public"]["Tables"]["punch_correction_requests"]["Row"];

export type ApprovedCorrection = Pick<CorrectionRequest,
  "id" | "tenant_id" | "employee_id" | "work_date" | "punch_action" | "proposed_event_type" | "proposed_occurred_at" | "reason"
> & { decided_at: string; decision_id: string };

// Match the calculation's approval precedence; legacy unlabelled corrections
// remain separate evidence because their segment cannot be identified.
export function latestApprovedCorrections(corrections: ApprovedCorrection[]): ApprovedCorrection[] {
  const latest = new Map<string, ApprovedCorrection>();
  const ordered = [...corrections].sort((a, b) =>
    Date.parse(b.decided_at) - Date.parse(a.decided_at) || b.decision_id.localeCompare(a.decision_id));
  for (const correction of ordered) {
    const key = JSON.stringify([correction.tenant_id, correction.employee_id, correction.work_date,
      correction.punch_action ?? correction.id]);
    if (!latest.has(key)) latest.set(key, correction);
  }
  return [...latest.values()];
}

export function hasApprovedCorrection(record: {
  tenant_id: string; employee_id: string; work_date: string; punch_action: string | null;
}, corrections: ApprovedCorrection[]): boolean {
  return record.punch_action !== null && corrections.some(correction =>
    correction.tenant_id === record.tenant_id && correction.employee_id === record.employee_id
    && correction.work_date === record.work_date && correction.punch_action === record.punch_action);
}

export function attendanceDetailTimeline<T extends { id: string; occurred_at: string }>(
  punches: T[], meals: AutomaticMealRecord[], corrections: ApprovedCorrection[],
) {
  const rank = { punch: 0, correction: 1, automatic: 2 };
  return [
    ...attendanceTimeline(punches, meals),
    ...corrections.map(record => ({ kind: "correction" as const, record, time: record.proposed_occurred_at })),
  ].sort((a, b) => Date.parse(a.time) - Date.parse(b.time)
    || rank[a.kind] - rank[b.kind] || a.record.id.localeCompare(b.record.id));
}
