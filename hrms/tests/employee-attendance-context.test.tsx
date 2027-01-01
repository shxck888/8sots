import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { attendanceEmptyMessage, attendanceLeaveSummary, attendanceRequestPeriod, employeeAttendanceContextSchema,
  type AttendanceDayRequest, type EmployeeAttendanceContext } from "../lib/employee-attendance-context";
import { EmployeeAttendanceDayContext, EmployeeAttendanceLeaveSummary } from "../app/admin/attendance/employees/day-context";

const request: AttendanceDayRequest = { id: "4d47da55-bde4-4f5f-9b78-5bc17b3c86d1", kind: "leave", label: "病假", status: "approved",
  startsAt: "2026-10-01T00:00:00+08:00", endsAt: "2026-10-02T00:00:00+08:00", timezone: "Asia/Taipei",
  decidedAt: "2026-09-30T02:00:00Z", reviewer: "測試主管" };
const day: EmployeeAttendanceContext = { date: "2026-10-01", schedule: { kind: "work", shiftName: "平日班",
  segments: [{ startMinute: 600, endMinute: 870 }, { startMinute: 990, endMinute: 1260 }] }, holiday: null, disaster: null, requests: [] };

describe("employee attendance schedule and approvals", () => {
  it("lists the actual dates of published rest days and approved leave, without counting pending/rejected/withdrawn requests", () => {
    const days: EmployeeAttendanceContext[] = [
      { ...day, requests: [request, { ...request, id: crypto.randomUUID() }] },
      { ...day, date: "2026-10-02", schedule: { kind: "day_off", shiftName: null, segments: [] }, requests: [{ ...request, label: "特別休假", status: "pending" }] },
      { ...day, date: "2026-10-03", requests: [{ ...request, status: "rejected" }, { ...request, status: "withdrawn" }] },
      { ...day, date: "2026-10-05", schedule: { kind: "store_closed", shiftName: null, segments: [] } },
      { ...day, date: "2026-10-06", requests: [{ ...request, label: "特別休假", startsAt: "2026-10-06T10:00:00+08:00", endsAt: "2026-10-06T12:00:00+08:00" }] },
    ];
    expect(attendanceLeaveSummary(days)).toEqual([
      { label: "病假", dates: ["2026-10-01"] }, { label: "休息日（休假）", dates: ["2026-10-02"] },
      { label: "例假（店休）", dates: ["2026-10-05"] }, { label: "特別休假", dates: ["2026-10-06"] },
    ]);
    const html = renderToStaticMarkup(<EmployeeAttendanceLeaveSummary days={days}/>);
    expect(html).toContain('href="#attendance-2026-10-06"');
    expect(html).toContain("請假天數包含當日部分時段");
    expect(attendanceRequestPeriod(request)).toBe("整日");
    expect(attendanceRequestPeriod(days[4].requests[0])).toContain("10:00");
    expect(attendanceRequestPeriod(days[4].requests[0])).not.toBe("整日");
  });

  it("does not infer leave from a missing punch, an unassigned day or a national holiday", () => {
    expect(attendanceEmptyMessage(day, false)).toContain("已排班");
    expect(attendanceEmptyMessage({ ...day, schedule: null, holiday: { name: "雙十節", kind: "national" } }, false)).toContain("未排班");
    expect(attendanceEmptyMessage({ ...day, requests: [{ ...request, status: "pending" }] }, false)).not.toContain("已核准病假");
    expect(attendanceEmptyMessage({ ...day, requests: [request] }, false)).toContain("已核准病假");
    expect(attendanceEmptyMessage({ ...day, schedule: { kind: "store_closed", shiftName: null, segments: [] } }, false)).toContain("例假（店休）");
    expect(attendanceEmptyMessage(day, true)).toContain("尚未到日");
    expect(attendanceEmptyMessage(undefined, false)).toContain("暫時無法取得");
  });

  it("renders shifts, holiday labels, approved leave and pending corrections alongside their review details", () => {
    const html = renderToStaticMarkup(<EmployeeAttendanceDayContext day={{ ...day, holiday: { name: "雙十節", kind: "national" }, requests: [request,
      { ...request, id: crypto.randomUUID(), kind: "correction", label: "補卡 · 下班", status: "pending", decidedAt: null, reviewer: null }] }}/>);
    for (const text of ["平日班", "10:00–14:30", "16:30–21:00", "國定假日", "雙十節", "病假", "已核准", "測試主管", "補卡 · 下班", "待審核", "尚待主管審核"]) expect(html).toContain(text);
  });

  it("fails malformed context data instead of presenting a failed sync as an unassigned day", () => {
    expect(employeeAttendanceContextSchema.safeParse([day]).success).toBe(true);
    expect(employeeAttendanceContextSchema.safeParse(null).success).toBe(false);
    expect(employeeAttendanceContextSchema.safeParse([{ ...day, schedule: { kind: "draft" } }]).success).toBe(false);
  });
});
