"use server";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import { payrollAdjustmentSchema, payrollItemSchema, toCents } from "@/lib/payroll-contract";
import type { PayrollAdjustmentResult } from "@/lib/payroll-adjustments";

async function context() {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) return null;
  const supabase = await createSupabaseServerClient();
  const { data: allowed, error } = await supabase.rpc("current_user_has_permission", {
    p_permission_code: "payroll.manage", p_tenant_id: workspace.tenantId,
  });
  return !error && allowed === true ? { supabase, tenantId: workspace.tenantId } : null;
}

type Context = NonNullable<Awaited<ReturnType<typeof context>>>;

async function snapshot({ supabase, tenantId }: Context, entryId: string): Promise<PayrollAdjustmentResult> {
  const [entry, items] = await Promise.all([
    supabase.from("payroll_entries").select("id,gross_cents,deduction_cents,net_cents")
      .eq("tenant_id", tenantId).eq("id", entryId).maybeSingle(),
    supabase.from("payroll_items").select("id,name,kind,amount_cents,note,source")
      .eq("tenant_id", tenantId).eq("payroll_entry_id", entryId).order("created_at").order("id"),
  ]);
  if (entry.error || items.error || !entry.data) return { ok: false, message: "薪資明細讀取失敗，請按「重新讀取」更新此員工資料。" };
  return { ok: true, snapshot: { ...entry.data, items: items.data ?? [] } };
}

export async function loadAdjustmentEntry(entryId: string): Promise<PayrollAdjustmentResult> {
  if (!z.uuid().safeParse(entryId).success) return { ok: false, message: "薪資資料格式不正確。" };
  const auth = await context();
  if (!auth) return { ok: false, message: "目前帳號沒有調整薪資的權限，請確認登入狀態。" };
  return snapshot(auth, entryId);
}

export async function addAdjustment(formData: FormData): Promise<PayrollAdjustmentResult> {
  const parsed = payrollAdjustmentSchema.safeParse({
    entryId: formData.get("entryId"), kind: formData.get("kind"), name: formData.get("name"),
    amount: formData.get("amount"), note: formData.get("note") ?? "", idempotencyKey: formData.get("idempotencyKey"),
  });
  if (!parsed.success) return { ok: false, message: "請確認項目名稱與金額，金額四捨五入後須至少 1 元。" };
  const auth = await context();
  if (!auth) return { ok: false, message: "目前帳號沒有調整薪資的權限，請確認登入狀態。" };
  const data = parsed.data;
  const { error } = await auth.supabase.rpc("add_payroll_adjustment_once", {
    p_tenant_id: auth.tenantId, p_entry_id: data.entryId, p_kind: data.kind, p_name: data.name,
    p_amount_cents: toCents(data.amount), p_note: data.note, p_idempotency_key: data.idempotencyKey,
  });
  if (error) return { ok: false, message: "新增調整失敗，請確認本期仍為草稿後再試。" };
  const result = await snapshot(auth, data.entryId);
  return result.ok ? result : { ...result, saved: true, message: `調整已儲存。${result.message}` };
}

export async function removeAdjustment(formData: FormData): Promise<PayrollAdjustmentResult> {
  const parsed = payrollItemSchema.safeParse({ itemId: formData.get("itemId") });
  if (!parsed.success) return { ok: false, message: "調整項目格式不正確。" };
  const auth = await context();
  if (!auth) return { ok: false, message: "目前帳號沒有調整薪資的權限，請確認登入狀態。" };
  // Resolve the owner on the server; a submitted entry ID must never determine
  // which employee's totals are returned after deleting an item.
  const { data: item, error: itemError } = await auth.supabase.from("payroll_items")
    .select("payroll_entry_id").eq("tenant_id", auth.tenantId).eq("id", parsed.data.itemId).maybeSingle();
  if (itemError || !item) return { ok: false, message: "找不到此調整項目，請按「重新讀取」更新資料。" };
  const { error } = await auth.supabase.rpc("remove_payroll_adjustment", {
    p_tenant_id: auth.tenantId, p_item_id: parsed.data.itemId,
  });
  if (error) return { ok: false, message: "刪除調整失敗，請確認本期仍為草稿且此項目為人工調整。" };
  const result = await snapshot(auth, item.payroll_entry_id);
  return result.ok ? result : { ...result, saved: true, message: `調整已刪除。${result.message}` };
}
