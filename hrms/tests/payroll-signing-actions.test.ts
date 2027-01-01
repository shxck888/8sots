import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ workspace: vi.fn(), rpc: vi.fn() }));
vi.mock("../lib/workspace", () => ({ getWorkspaceContext: mock.workspace }));
vi.mock("../lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc: mock.rpc }) }));
import { loadSigningEntry, signPayrollReceipt } from "../app/admin/payroll/signing-actions";
const input = { entryId: "10000000-0000-4000-8000-000000000001", snapshotHash: "a".repeat(32),
  signature: [[[0.1,0.5],[0.3,0.2],[0.6,0.7],[0.9,0.4]]], acknowledged: true, idempotencyKey: "20000000-0000-4000-8000-000000000001" };
beforeEach(() => { vi.resetAllMocks(); mock.workspace.mockResolvedValue({ tenantId: "tenant", canManagePayroll: true }); mock.rpc.mockResolvedValue({ data: true, error: null }); });
describe("salary receipt server actions", () => {
  it("checks the session and current payroll permission before reading or signing", async () => {
    mock.workspace.mockResolvedValueOnce(null);
    expect((await loadSigningEntry(input.entryId)).ok).toBe(false);
    mock.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect((await signPayrollReceipt(input)).ok).toBe(false);
    expect(mock.rpc.mock.calls.map(([name]) => name)).toEqual(["current_user_has_permission"]);
  });
  it("refuses blank signatures or missing acknowledgement before making any database call", async () => {
    expect((await signPayrollReceipt({ ...input, signature: [] })).ok).toBe(false);
    expect((await signPayrollReceipt({ ...input, acknowledged: false })).ok).toBe(false);
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it("submits only the selected entry, reviewed version and strokes to the tenant-bound atomic RPC", async () => {
    mock.rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: null, error: { message: "payroll signature snapshot changed" } });
    const result = await signPayrollReceipt(input);
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("薪資版本已變更") });
    expect(mock.rpc).toHaveBeenLastCalledWith("sign_payroll_receipt", {
      p_tenant_id: "tenant", p_entry_id: input.entryId, p_snapshot_hash: input.snapshotHash,
      p_signature: input.signature, p_acknowledged: true, p_idempotency_key: input.idempotencyKey,
    });
  });
  it("does not report an unrecognized or interrupted response as a successful payment receipt", async () => {
    mock.rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: { receipt: {} }, error: null });
    expect(await signPayrollReceipt(input)).toMatchObject({ ok: false, message: expect.stringContaining("避免重複") });
    mock.rpc.mockResolvedValueOnce({ data: true, error: null }).mockRejectedValueOnce(new Error("network"));
    expect(await signPayrollReceipt(input)).toMatchObject({ ok: false, message: expect.stringContaining("簽名已保留") });
  });
});
