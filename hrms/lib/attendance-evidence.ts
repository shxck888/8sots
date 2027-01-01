import type { Database } from "@/lib/database";
import type { AutomaticMealRecord } from "@/lib/automatic-meals";
import { attendanceDetailTimeline, hasApprovedCorrection, type ApprovedCorrection } from "@/lib/approved-corrections";

export type AttendanceEvidencePunch = Pick<Database["public"]["Tables"]["punch_records"]["Row"],
  "id" | "tenant_id" | "employee_id" | "work_date" | "punch_action" | "event_type" | "occurred_at"
  | "source" | "location_verification" | "accuracy_m">;

export type AttendanceEvidenceItem =
  | { kind: "punch"; corrected: boolean; record: Omit<AttendanceEvidencePunch, "tenant_id" | "employee_id" | "work_date"> }
  | { kind: "automatic"; record: Pick<AutomaticMealRecord, "id" | "started_at" | "resumes_at"> }
  | { kind: "correction"; record: Pick<ApprovedCorrection,
    "id" | "punch_action" | "proposed_event_type" | "proposed_occurred_at" | "reason" | "decided_at"> };

/** Return only the fields displayed in the evidence list, without GPS coordinates. */
export function attendanceEvidenceItems(
  punches: AttendanceEvidencePunch[], meals: AutomaticMealRecord[], corrections: ApprovedCorrection[],
): AttendanceEvidenceItem[] {
  return attendanceDetailTimeline(punches, meals, corrections).map(item => {
    if (item.kind === "automatic") {
      const { id, started_at, resumes_at } = item.record;
      return { kind: "automatic", record: { id, started_at, resumes_at } };
    }
    if (item.kind === "correction") {
      const { id, punch_action, proposed_event_type, proposed_occurred_at, reason, decided_at } = item.record;
      return { kind: "correction", record: { id, punch_action, proposed_event_type, proposed_occurred_at, reason, decided_at } };
    }
    const { id, punch_action, event_type, occurred_at, source, location_verification, accuracy_m } = item.record;
    return { kind: "punch", corrected: hasApprovedCorrection(item.record, corrections),
      record: { id, punch_action, event_type, occurred_at, source, location_verification, accuracy_m } };
  });
}

export type PayrollAttendanceEvidenceResult =
  | { ok: true; date: string; items: AttendanceEvidenceItem[] }
  | { ok: false; message: string };
