import { describe, expect, it } from "vitest";
import { getFourWeekCycleStart, shiftScheduleDate, type FourWeekSchedule } from "../lib/four-week-schedule";
import { computeFourWeekScheduleWarnings } from "../lib/schedule-warnings";

function cycle(): FourWeekSchedule {
  return { start: "2026-11-01", end: "2026-11-28", overtime: [], employees: [{
    id: "11111111-1111-4111-8111-111111111111", name: "測試員工", number: "E001",
    eligible: true, applies_full_cycle: true,
    days: Array.from({ length: 28 }, (_, index) => ({ date: shiftScheduleDate("2026-11-01", index),
      kind: index % 7 === 0 ? "regular_off" : index % 7 === 1 ? "rest" : "work",
      normal_minutes: index % 7 < 2 ? 0 : 480, published_rest: false })),
  }] };
}

describe("four-week publish reminders", () => {
  it("does not warn at exactly 160 hours with two regular days per half and four rest days", () => {
    expect(computeFourWeekScheduleWarnings(cycle())).toEqual([]);
  });

  it("shows daily excess even below the cycle total, with an explicit option to publish", () => {
    const data = cycle();
    data.employees[0].days.forEach(day => { day.normal_minutes = 0; });
    data.employees[0].days[2].normal_minutes = 601;
    const warnings = computeFourWeekScheduleWarnings(data);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].message).toContain("11/3 正常工時超過每日 10 小時");
    expect(warnings[0].message).toContain("仍可發布班表");
  });

  it("shows cumulative excess without requiring any single day to exceed ten hours", () => {
    const data = cycle();
    data.employees[0].days[2].normal_minutes = 481;
    expect(computeFourWeekScheduleWarnings(data)[0].message).toContain("超過 160 小時");
  });

  it("warns about each half's regular days and rest-day shortage", () => {
    const data = cycle();
    data.employees[0].days[0].kind = "unassigned";
    data.employees[0].days[15].kind = "unassigned";
    const warnings = computeFourWeekScheduleWarnings(data);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].message).toContain("前兩週例假 1/2 天、後兩週例假 2/2 天、休息日 3/4 天");
    expect(warnings[0].message).toContain("仍可發布班表");
  });

  it("does not apply full-cycle rest targets to a partial period of employment", () => {
    const data = cycle();
    data.employees[0].applies_full_cycle = false;
    data.employees[0].days = data.employees[0].days.slice(20);
    expect(computeFourWeekScheduleWarnings(data)).toEqual([]);
  });

  it("does not apply full-time targets to ineligible employees", () => {
    const data = cycle();
    data.employees[0].eligible = false;
    data.employees[0].days.forEach(day => { day.kind = "work"; day.normal_minutes = 660; });
    expect(computeFourWeekScheduleWarnings(data)).toEqual([]);
  });

  it("locates both affected cycles when a week crosses the cycle boundary", () => {
    expect(getFourWeekCycleStart("2026-11-01", "2026-11-23")).toBe("2026-11-01");
    expect(getFourWeekCycleStart("2026-11-01", "2026-11-29")).toBe("2026-11-29");
  });
});
