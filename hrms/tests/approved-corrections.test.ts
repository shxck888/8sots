import { describe, expect, it } from "vitest";
import { attendanceDetailTimeline, hasApprovedCorrection, latestApprovedCorrections, type ApprovedCorrection } from "../lib/approved-corrections";

const correction: ApprovedCorrection = {
  id: "correction", tenant_id: "tenant", employee_id: "employee", work_date: "2026-10-28",
  punch_action: "clock_in", proposed_event_type: "clock_in", proposed_occurred_at: "2026-10-28T01:50:00Z",
  reason: "主管確認上班時間", decided_at: "2026-10-29T05:25:00Z", decision_id: "decision-b",
};

describe("approved corrections in attendance details", () => {
  it("uses approval order rather than proposed time and keeps employees, dates and legacy events separate", () => {
    const records = latestApprovedCorrections([
      { ...correction, id: "older", proposed_occurred_at: "2026-10-28T02:30:00Z", decided_at: "2026-10-29T05:24:00Z" },
      correction,
      { ...correction, id: "other-employee", employee_id: "other" },
      { ...correction, id: "other-date", work_date: "2026-10-27" },
      { ...correction, id: "legacy-1", punch_action: null },
      { ...correction, id: "legacy-2", punch_action: null },
    ]);
    expect(records.map(record => record.id).sort()).toEqual(["correction", "legacy-1", "legacy-2", "other-date", "other-employee"]);
    const tied = latestApprovedCorrections([correction, { ...correction, id: "tie", decision_id: "decision-c" }]);
    expect(tied.map(record => record.id)).toEqual(["tie"]);
  });

  it("shows approved-only days and merges raw, corrected and automatic records chronologically", () => {
    expect(attendanceDetailTimeline([], [], [correction]).map(item => item.kind)).toEqual(["correction"]);
    const lunch = { id: "lunch", occurred_at: "2026-10-28T08:30:00Z" };
    const meal = {
      id: "meal", employee_id: "employee", work_date: "2026-10-28", started_at: lunch.occurred_at,
      resumes_at: "2026-10-28T09:00:00Z", origin_punch_id: "lunch", origin_correction_id: null,
    };
    const raw = { id: "raw", occurred_at: "2026-10-28T10:30:00+08:00" };
    const timeline = attendanceDetailTimeline([lunch, raw], [meal], [correction]);
    expect(timeline.map(item => item.record.id)).toEqual(["correction", "raw", "lunch", "meal"]);
    expect(timeline.find(item => item.kind === "punch" && item.record.id === "raw")?.record).toBe(raw);
  });

  it("marks only the original punch for the same employee, day and explicit action as corrected", () => {
    const raw = { tenant_id: "tenant", employee_id: "employee", work_date: "2026-10-28", punch_action: "clock_in" };
    expect(hasApprovedCorrection(raw, [correction])).toBe(true);
    expect(hasApprovedCorrection({ ...raw, employee_id: "other" }, [correction])).toBe(false);
    expect(hasApprovedCorrection({ ...raw, punch_action: "clock_out" }, [correction])).toBe(false);
    expect(hasApprovedCorrection({ ...raw, work_date: "2026-10-27" }, [correction])).toBe(false);
    expect(hasApprovedCorrection({ ...raw, punch_action: null }, [{ ...correction, punch_action: null }])).toBe(false);
  });
});
