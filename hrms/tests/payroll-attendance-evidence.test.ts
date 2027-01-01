import { beforeEach, describe, expect, it, vi } from "vitest";
import { attendanceEvidenceItems, type AttendanceEvidencePunch } from "../lib/attendance-evidence";

const mock = vi.hoisted(() => ({ workspace: vi.fn(), rpc: vi.fn(), from: vi.fn(), meals: vi.fn(), corrections: vi.fn() }));
vi.mock("../lib/workspace", () => ({ getWorkspaceContext: mock.workspace }));
vi.mock("../lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ from: mock.from, rpc: mock.rpc }) }));
vi.mock("../lib/automatic-meals-server", () => ({ getAutomaticMealRecords: mock.meals }));
vi.mock("../lib/approved-corrections-server", () => ({ getApprovedCorrections: mock.corrections }));
import { loadPayrollAttendanceEvidence } from "../app/admin/payroll/attendance-evidence-actions";

const entryId = "8c49eab4-b2c3-4638-9ac9-dcb256a2422f";
const dayId = "4d47da55-bde4-4f5f-9b78-5bc17b3c86d1";
const date = "2026-10-01";
const raw: AttendanceEvidencePunch = { id: "punch", tenant_id: "tenant", employee_id: "employee", work_date: date,
  punch_action: "clock_in", event_type: "clock_in", occurred_at: `${date}T02:05:00Z`, source: "web_gps", location_verification: "inside_geofence", accuracy_m: 12 };
const correction = { id: "correction", tenant_id: "tenant", employee_id: "employee", work_date: date,
  punch_action: "clock_in", proposed_event_type: "clock_in" as const, proposed_occurred_at: `${date}T02:00:00Z`, reason: "主管核對上班時間", decided_at: `${date}T08:00:00Z`, decision_id: "decision" };
const meal = { id: "meal", employee_id: "employee", work_date: date, started_at: `${date}T08:30:00Z`, resumes_at: `${date}T09:00:00Z`, origin_punch_id: "lunch", origin_correction_id: null };

function query(data: unknown) {
  return { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), maybeSingle: vi.fn(async () => ({ data, error: null as Error | null })), range: vi.fn(async () => ({ data, error: null as Error | null })) };
}
let entry: ReturnType<typeof query>, day: ReturnType<typeof query>, punches: ReturnType<typeof query>;
beforeEach(() => {
  vi.resetAllMocks();
  mock.workspace.mockResolvedValue({ tenantId: "tenant", canManagePayroll: true, canManageAttendance: true });
  mock.rpc.mockResolvedValue({ data: true, error: null });
  entry = query({ employee_id: "employee", source_snapshot: { attendance: { exception_count: 1, days: [{ id: dayId, work_date: date, exception_count: 1 }] } } });
  day = query({ id: dayId, work_date: date });
  punches = query([raw]);
  mock.from.mockImplementation(table => table === "payroll_entries" ? entry : table === "attendance_days" ? day : punches);
  mock.meals.mockResolvedValue([meal]);
  mock.corrections.mockResolvedValue([correction]);
});

describe("payroll attendance evidence", () => {
  it("restricts the day to the employee and date in this payroll snapshot and excludes voided punches", async () => {
    const result = await loadPayrollAttendanceEvidence(entryId, dayId);
    expect(result).toMatchObject({ ok: true, date, items: [{ kind: "correction" }, { kind: "punch", corrected: true }, { kind: "automatic" }] });
    expect(entry.eq).toHaveBeenCalledWith("tenant_id", "tenant");
    expect(entry.eq).toHaveBeenCalledWith("id", entryId);
    for (const chain of [day, punches]) {
      expect(chain.eq).toHaveBeenCalledWith("tenant_id", "tenant");
      expect(chain.eq).toHaveBeenCalledWith("employee_id", "employee");
      expect(chain.eq).toHaveBeenCalledWith("work_date", date);
    }
    expect(day.eq).toHaveBeenCalledWith("id", dayId);
    expect(punches.is).toHaveBeenCalledWith("voided_at", null);
    expect(mock.meals).toHaveBeenCalledWith("tenant", date, date, "employee");
    expect(mock.corrections).toHaveBeenCalledWith("tenant", "employee", date, date);
  });

  it("rejects invalid IDs, missing sessions and either missing management permission before reading data", async () => {
    expect(await loadPayrollAttendanceEvidence("invalid", dayId)).toMatchObject({ ok: false });
    expect(await loadPayrollAttendanceEvidence(entryId, "invalid")).toMatchObject({ ok: false });
    for (const workspace of [null, { tenantId: "tenant", canManagePayroll: false, canManageAttendance: true }, { tenantId: "tenant", canManagePayroll: true, canManageAttendance: false }]) {
      mock.workspace.mockResolvedValueOnce(workspace);
      expect(await loadPayrollAttendanceEvidence(entryId, dayId)).toMatchObject({ ok: false });
    }
    expect(mock.from).not.toHaveBeenCalled();
    expect(mock.meals).not.toHaveBeenCalled();
  });

  it("rechecks both permissions and rejects removed permissions before reading payroll", async () => {
    for (const permission of ["payroll.manage", "attendance.manage"]) {
      mock.rpc.mockImplementation(async (_, args) => ({ data: args.p_permission_code !== permission, error: null }));
      expect(await loadPayrollAttendanceEvidence(entryId, dayId)).toMatchObject({ ok: false });
    }
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("refuses unrelated days, tenant-hidden payroll and a day that fails employee/date validation", async () => {
    expect(await loadPayrollAttendanceEvidence(entryId, crypto.randomUUID())).toMatchObject({ ok: false });
    expect(mock.from).not.toHaveBeenCalledWith("attendance_days");
    entry.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await loadPayrollAttendanceEvidence(entryId, dayId)).toMatchObject({ ok: false });
    day.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await loadPayrollAttendanceEvidence(entryId, dayId)).toMatchObject({ ok: false });
    expect(mock.from).not.toHaveBeenCalledWith("punch_records");
    expect(mock.meals).not.toHaveBeenCalled();
  });

  it("distinguishes failed reads from a genuinely empty day and supports pagination", async () => {
    punches.range.mockResolvedValueOnce({ data: null, error: new Error("read failed") });
    expect(await loadPayrollAttendanceEvidence(entryId, dayId)).toMatchObject({ ok: false });
    punches.range.mockResolvedValueOnce({ data: [], error: null });
    mock.meals.mockResolvedValueOnce([]); mock.corrections.mockResolvedValueOnce([]);
    expect(await loadPayrollAttendanceEvidence(entryId, dayId)).toEqual({ ok: true, date, items: [] });
    punches.range.mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, i) => ({ ...raw, id: String(i) })), error: null })
      .mockResolvedValueOnce({ data: [{ ...raw, id: "last" }], error: null });
    const result = await loadPayrollAttendanceEvidence(entryId, dayId);
    expect(result.ok && result.items.filter(item => item.kind === "punch")).toHaveLength(501);
    expect(punches.range).toHaveBeenLastCalledWith(500, 999);
  });

  it("shares chronological evidence and corrected markers while removing coordinates and internal metadata", () => {
    const result = attendanceEvidenceItems([{ ...raw, latitude: 25, longitude: 121 } as AttendanceEvidencePunch], [meal], [correction]);
    expect(result.map(item => item.record.id)).toEqual(["correction", "punch", "meal"]);
    expect(result[1]).toMatchObject({ kind: "punch", corrected: true, record: { accuracy_m: 12 } });
    for (const item of result) {
      for (const field of ["latitude", "longitude", "tenant_id", "employee_id", "decision_id", "origin_punch_id"]) {
        expect(item.record).not.toHaveProperty(field);
      }
    }
  });
});
