import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), range: vi.fn(), eq: vi.fn(), gte: vi.fn(), lte: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ from: mocks.from }) }));
import { getApprovedCorrections } from "../lib/approved-corrections-server";

const request = {
  id: "request", tenant_id: "tenant", employee_id: "employee", work_date: "2026-10-28",
  punch_action: "clock_in", proposed_event_type: "clock_in", proposed_occurred_at: "2026-10-28T01:50:00Z",
  reason: "確認實際上班時間",
};

beforeEach(() => {
  vi.resetAllMocks();
  const query = { select: vi.fn().mockReturnThis(), eq: mocks.eq, gte: mocks.gte, lte: mocks.lte,
    order: vi.fn().mockReturnThis(), range: mocks.range };
  mocks.from.mockReturnValue(query);
  for (const method of [mocks.eq, mocks.gte, mocks.lte]) method.mockReturnValue(query);
});

describe("approved correction reads", () => {
  it("scopes both sides of the join and reads beyond one page before choosing the latest approval", async () => {
    const older = Array.from({ length: 500 }, (_, index) => ({ id: `decision-${index}`, decided_at: "2026-10-28T05:00:00Z",
      request: { ...request, id: `request-${index}`, employee_id: `employee-${index}` } }));
    mocks.range.mockResolvedValueOnce({ data: older, error: null }).mockResolvedValueOnce({
      data: [{ id: "new-decision", decided_at: "2026-10-29T05:00:00Z", request: { ...request, employee_id: "employee-0" } }], error: null,
    });
    const corrections = await getApprovedCorrections("tenant", "employee", "2026-10-01", "2026-10-31");
    expect(mocks.eq).toHaveBeenCalledWith("decision", "approved");
    expect(mocks.eq).toHaveBeenCalledWith("tenant_id", "tenant");
    expect(mocks.eq).toHaveBeenCalledWith("request.tenant_id", "tenant");
    expect(mocks.eq).toHaveBeenCalledWith("request.employee_id", "employee");
    expect(mocks.gte).toHaveBeenCalledWith("request.work_date", "2026-10-01");
    expect(mocks.lte).toHaveBeenCalledWith("request.work_date", "2026-10-31");
    expect(mocks.range.mock.calls).toEqual([[0, 499], [500, 999]]);
    expect(corrections).toHaveLength(500);
    expect(corrections.find(record => record.employee_id === "employee-0")?.id).toBe("request");
  });

  it("fails visibly on query errors instead of showing an incomplete list of punches", async () => {
    const error = new Error("corrections unavailable");
    mocks.range.mockResolvedValue({ data: null, error });
    await expect(getApprovedCorrections("tenant", "employee", "2026-10-01", "2026-10-31")).rejects.toBe(error);
  });
});
