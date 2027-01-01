import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  workspace: vi.fn(), rpc: vi.fn(), userFrom: vi.fn(), adminFrom: vi.fn(), admin: vi.fn(),
}));
vi.mock("../lib/workspace", () => ({ getWorkspaceContext: mock.workspace }));
vi.mock("../lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc: mock.rpc, from: mock.userFrom }) }));
vi.mock("../lib/supabase/admin", () => ({ createSupabaseAdminClient: mock.admin }));

import { loadPayrollExceptions } from "../app/admin/payroll/exception-actions";
import { payrollExceptionSnapshot } from "../lib/payroll-exceptions";

const entryId = "8c49eab4-b2c3-4638-9ac9-dcb256a2422f";
const dayId = "4d47da55-bde4-4f5f-9b78-5bc17b3c86d1";
const snapshot = { attendance: { exception_count: 2, days: [
  { id: dayId, work_date: "2026-10-01", exception_count: 2 },
  { id: "28ef4a02-4524-4862-9989-250706bcc09e", work_date: "2026-10-02", exception_count: 0 },
] } };

function query(result: unknown) {
  const chain = {
    select: vi.fn(), eq: vi.fn(), in: vi.fn(), order: vi.fn(),
    maybeSingle: vi.fn(async () => result), range: vi.fn(async () => result),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of [chain.select, chain.eq, chain.in, chain.order]) method.mockReturnValue(chain);
  return chain;
}

let entry: ReturnType<typeof query>;
let days: ReturnType<typeof query>;
let exceptions: ReturnType<typeof query>;
beforeEach(() => {
  vi.resetAllMocks();
  mock.workspace.mockResolvedValue({ tenantId: "tenant-a", canManagePayroll: true, canManageAttendance: false });
  mock.rpc.mockResolvedValue({ data: true, error: null });
  entry = query({ data: { employee_id: "employee-a", source_snapshot: snapshot }, error: null });
  days = query({ data: [{ id: dayId }], error: null });
  exceptions = query({ data: [
    { id: "late", attendance_day_id: dayId, exception_type: "late", minutes: 14, detail: {} },
    { id: "missing", attendance_day_id: dayId, exception_type: "missing_clock_out", minutes: null, detail: { message: "下午班未找到下班卡" } },
  ], error: null });
  mock.userFrom.mockReturnValue(entry);
  mock.admin.mockReturnValue({ from: mock.adminFrom });
  mock.adminFrom.mockImplementation(name => name === "attendance_days" ? days : exceptions);
});

describe("payroll exception details", () => {
  it("uses only the saved snapshot days, scoped to the tenant and employee", async () => {
    const result = await loadPayrollExceptions(entryId);
    expect(result).toMatchObject({ ok: true, count: 2, days: [{ date: "2026-10-01", canViewAttendance: false, items: [
      { label: "晚於排班", minutes: 14 }, { label: "缺下班卡", message: "下午班未找到下班卡" },
    ] }] });
    expect(entry.eq).toHaveBeenCalledWith("tenant_id", "tenant-a");
    expect(entry.eq).toHaveBeenCalledWith("id", entryId);
    expect(days.eq).toHaveBeenCalledWith("employee_id", "employee-a");
    expect(days.eq).toHaveBeenCalledWith("tenant_id", "tenant-a");
    expect(days.in).toHaveBeenCalledWith("id", [dayId]);
    expect(exceptions.in).toHaveBeenCalledWith("attendance_day_id", [dayId]);
    expect(exceptions.eq).toHaveBeenCalledWith("tenant_id", "tenant-a");
  });
  it("allows the attendance dialog only with attendance permission", async () => {
    mock.workspace.mockResolvedValue({ tenantId: "tenant-a", canManagePayroll: true, canManageAttendance: true });
    expect(await loadPayrollExceptions(entryId)).toMatchObject({ days: [{ canViewAttendance: true }] });
  });
  it("denies unsigned users, invalid IDs and users without payroll permission before elevated reads", async () => {
    expect((await loadPayrollExceptions("invalid")).ok).toBe(false);
    mock.workspace.mockResolvedValue(null);
    expect((await loadPayrollExceptions(entryId)).ok).toBe(false);
    mock.workspace.mockResolvedValue({ tenantId: "tenant-a", canManagePayroll: false });
    expect((await loadPayrollExceptions(entryId)).ok).toBe(false);
    expect(mock.admin).not.toHaveBeenCalled();
  });
  it("rechecks permission and refuses entries hidden by tenant RLS", async () => {
    mock.rpc.mockResolvedValueOnce({ data: false });
    expect((await loadPayrollExceptions(entryId)).ok).toBe(false);
    entry.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect((await loadPayrollExceptions(entryId)).ok).toBe(false);
    expect(mock.admin).not.toHaveBeenCalled();
  });
  it("does not read exceptions for a day that fails the employee/tenant check", async () => {
    days = query({ data: [], error: null });
    expect(await loadPayrollExceptions(entryId)).toMatchObject({ ok: true, count: 2, days: [{ items: [], canViewAttendance: false }] });
    expect(mock.adminFrom).not.toHaveBeenCalledWith("attendance_exceptions");
  });
  it("preserves the saved count when exception rows were removed", async () => {
    exceptions = query({ data: [], error: null });
    expect(await loadPayrollExceptions(entryId)).toMatchObject({ ok: true, count: 2, days: [{ expectedCount: 2, items: [] }] });
  });
  it("returns a recoverable error instead of showing a failed read as zero exceptions", async () => {
    exceptions = query({ data: null, error: new Error("database unavailable") });
    expect(await loadPayrollExceptions(entryId)).toEqual({ ok: false, message: "例外明細讀取失敗，請稍後再試。" });
  });
  it("reads subsequent pages instead of truncating exception details", async () => {
    const item = { id: "late", attendance_day_id: dayId, exception_type: "late", minutes: 1, detail: {} };
    exceptions.range.mockResolvedValueOnce({ data: Array.from({ length: 500 }, (_, i) => ({ ...item, id: String(i) })) })
      .mockResolvedValueOnce({ data: [{ ...item, id: "last" }] });
    const result = await loadPayrollExceptions(entryId);
    expect(result.ok && result.days[0].items).toHaveLength(501);
    expect(exceptions.range).toHaveBeenLastCalledWith(500, 999);
  });
  it("rejects missing or malformed source snapshots", () => {
    expect(payrollExceptionSnapshot({})).toBeNull();
    expect(payrollExceptionSnapshot({ attendance: { exception_count: 2, days: [{ id: "not-a-day" }] } })).toBeNull();
    expect(payrollExceptionSnapshot(snapshot)?.days).toHaveLength(1);
  });
});
