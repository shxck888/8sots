import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc: mock.rpc }) }));
import { getEmployeeAttendanceContext } from "../lib/employee-attendance-context-server";

beforeEach(() => vi.resetAllMocks());
describe("employee attendance context read", () => {
  it("uses the session-scoped bounded employee RPC and validates the response", async () => {
    const days = [{ date: "2026-10-01", schedule: null, holiday: null, disaster: null, requests: [] }];
    mock.rpc.mockResolvedValue({ data: days, error: null });
    expect(await getEmployeeAttendanceContext("tenant", "employee", "2026-10-01", "2026-10-31")).toEqual(days);
    expect(mock.rpc).toHaveBeenCalledWith("get_employee_attendance_context", {
      p_tenant_id: "tenant", p_employee_id: "employee", p_date_from: "2026-10-01", p_date_to: "2026-10-31",
    });
  });
  it("surfaces database and response errors instead of returning an empty schedule", async () => {
    mock.rpc.mockResolvedValueOnce({ data: null, error: new Error("permission denied") });
    await expect(getEmployeeAttendanceContext("tenant", "employee", "2026-10-01", "2026-10-31")).rejects.toThrow("permission denied");
    mock.rpc.mockResolvedValueOnce({ data: { error: "unavailable" }, error: null });
    await expect(getEmployeeAttendanceContext("tenant", "employee", "2026-10-01", "2026-10-31")).rejects.toThrow();
  });
});
