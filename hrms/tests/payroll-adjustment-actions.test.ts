import { beforeEach, describe, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ workspace: vi.fn(), rpc: vi.fn(), from: vi.fn(), redirect: vi.fn(), revalidate: vi.fn() }));
vi.mock("../lib/workspace", () => ({ getWorkspaceContext: mock.workspace }));
vi.mock("../lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc: mock.rpc, from: mock.from }) }));
vi.mock("next/navigation", () => ({ redirect: mock.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: mock.revalidate }));
import { addAdjustment, loadAdjustmentEntry, removeAdjustment } from "../app/admin/payroll/adjustment-actions";

const entryId = "8c49eab4-b2c3-4638-9ac9-dcb256a2422f";
const itemId = "4d47da55-bde4-4f5f-9b78-5bc17b3c86d1";
const key = "ad26fb41-2161-43b9-aabc-7e70a4c8f12f";
const totals = { id: entryId, gross_cents: 3926700, deduction_cents: 59200, net_cents: 3867500 };
const item = { id: itemId, name: "國定假日額外加一日工資", kind: "earning", amount_cents: 126700, note: "雙十節", source: "manual" };

function form(values: Record<string, string> = {}) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ entryId, idempotencyKey: key, kind: "earning", name: item.name, amount: "1267", note: "雙十節", ...values })) data.set(name, value);
  return data;
}

function query(result: { data: unknown; error: unknown }, single = result) {
  const chain = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => single),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return chain;
}

let entry: ReturnType<typeof query>;
let items: ReturnType<typeof query>;
beforeEach(() => {
  vi.resetAllMocks();
  mock.workspace.mockResolvedValue({ tenantId: "tenant-a", canManagePayroll: true });
  mock.rpc.mockResolvedValue({ data: true, error: null });
  entry = query({ data: totals, error: null });
  items = query({ data: [item], error: null }, { data: { payroll_entry_id: entryId }, error: null });
  mock.from.mockImplementation(table => table === "payroll_entries" ? entry : items);
});

describe("payroll adjustment partial updates", () => {
  it("returns authoritative totals and items without navigating or refreshing the route", async () => {
    expect(await addAdjustment(form())).toEqual({ ok: true, snapshot: { ...totals, items: [item] } });
    expect(mock.rpc).toHaveBeenCalledWith("add_payroll_adjustment_once", expect.objectContaining({
      p_tenant_id: "tenant-a", p_entry_id: entryId, p_amount_cents: 126700, p_idempotency_key: key,
    }));
    expect(entry.eq).toHaveBeenCalledWith("tenant_id", "tenant-a");
    expect(items.eq).toHaveBeenCalledWith("tenant_id", "tenant-a");
    expect(items.eq).toHaveBeenCalledWith("payroll_entry_id", entryId);
    expect(mock.redirect).not.toHaveBeenCalled();
    expect(mock.revalidate).not.toHaveBeenCalled();
  });

  it("rejects invalid input inline without making a write", async () => {
    expect(await addAdjustment(form({ amount: "1.005" }))).toMatchObject({ ok: false });
    expect(mock.rpc).not.toHaveBeenCalled();
  });

  it("sends the rounded whole-dollar amount to storage", async () => {
    await addAdjustment(form({ amount: "1267.50" }));
    expect(mock.rpc).toHaveBeenCalledWith("add_payroll_adjustment_once", expect.objectContaining({ p_amount_cents: 126800 }));
  });

  it("checks both session and current permission before returning or changing payroll data", async () => {
    mock.workspace.mockResolvedValueOnce(null);
    expect(await addAdjustment(form())).toMatchObject({ ok: false });
    mock.workspace.mockResolvedValueOnce({ tenantId: "tenant-a", canManagePayroll: false });
    expect(await loadAdjustmentEntry(entryId)).toMatchObject({ ok: false });
    mock.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await addAdjustment(form())).toMatchObject({ ok: false });
    expect(mock.from).not.toHaveBeenCalled();
    expect(mock.rpc).not.toHaveBeenCalledWith("add_payroll_adjustment_once", expect.anything());
  });

  it("keeps failed writes distinct from saved adjustments whose refresh failed", async () => {
    mock.rpc.mockImplementation(async name => name === "current_user_has_permission"
      ? { data: true, error: null } : { error: { message: "locked" } });
    const rejected = await addAdjustment(form());
    expect(rejected).toMatchObject({ ok: false });
    expect(rejected).not.toHaveProperty("saved");
    expect(mock.from).not.toHaveBeenCalled();
    mock.rpc.mockResolvedValue({ data: true, error: null });
    entry.maybeSingle.mockResolvedValue({ data: null, error: new Error("read failed") });
    expect(await addAdjustment(form())).toMatchObject({ ok: false, saved: true });
  });

  it("resolves a deleted item's entry from tenant-scoped storage instead of trusting the submitted entry", async () => {
    expect(await removeAdjustment(form({ itemId, entryId: crypto.randomUUID() }))).toMatchObject({ ok: true, snapshot: { id: entryId } });
    expect(items.eq).toHaveBeenCalledWith("tenant_id", "tenant-a");
    expect(items.eq).toHaveBeenCalledWith("id", itemId);
    expect(mock.rpc).toHaveBeenCalledWith("remove_payroll_adjustment", { p_tenant_id: "tenant-a", p_item_id: itemId });
    expect(entry.eq).toHaveBeenCalledWith("id", entryId);
    expect(mock.redirect).not.toHaveBeenCalled();
    expect(mock.revalidate).not.toHaveBeenCalled();
  });

  it("reloads just one employee without issuing a mutation", async () => {
    expect(await loadAdjustmentEntry(entryId)).toEqual({ ok: true, snapshot: { ...totals, items: [item] } });
    expect(mock.rpc.mock.calls.map(([name]) => name)).toEqual(["current_user_has_permission"]);
  });
});
