import type { FlowRecord } from "@/lib/punch-flow";
import { MEAL_DURATION_MS } from "@/lib/punch-flow";

export type AutomaticMealRecord = {
  id: string; employee_id: string; work_date: string; started_at: string; resumes_at: string;
  origin_punch_id: string | null; origin_correction_id: string | null;
};

export function attendanceTimeline<T extends { id: string; occurred_at: string }>(punches: T[], meals: AutomaticMealRecord[]) {
  return [
    ...punches.map(record => ({ kind: "punch" as const, record, time: record.occurred_at })),
    ...meals.map(record => ({ kind: "automatic" as const, record, time: record.started_at })),
  ].sort((a, b) => a.time.localeCompare(b.time) || (a.kind === b.kind ? a.record.id.localeCompare(b.record.id) : a.kind === "punch" ? -1 : 1));
}

// Today's live panel can immediately show the system event from the server's
// stamped lunch-end response; historical pages read persisted evidence.
export function liveAutomaticMeals(records: FlowRecord[]): AutomaticMealRecord[] {
  return records.filter(record => record.starts_afternoon_meal).map(record => {
    const start = Date.parse(record.occurred_at);
    const next = records.filter(other => Date.parse(other.occurred_at) > start).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))[0];
    return {
      id: `automatic:${record.id}`, employee_id: "", work_date: record.work_date, started_at: record.occurred_at,
      resumes_at: new Date(Math.min(start + MEAL_DURATION_MS, next ? Date.parse(next.occurred_at) : Infinity)).toISOString(),
      origin_punch_id: record.id, origin_correction_id: null,
    };
  });
}
