"use server";

import { z } from "zod";
import { getWorkspaceContext } from "@/lib/workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { payrollReceiptSchema, payrollSigningEntrySchema, signPayrollReceiptSchema,
  type PayrollReceipt, type PayrollSigningEntry, type SigningResult } from "@/lib/payroll-receipts";

async function signingContext() {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) return null;
  const supabase = await createSupabaseServerClient();
  const { data: allowed, error } = await supabase.rpc("current_user_has_permission", {
    p_tenant_id: workspace.tenantId, p_permission_code: "payroll.manage",
  });
  return !error && allowed === true ? { supabase, tenantId: workspace.tenantId } : null;
}

export async function loadSigningEntry(entryId: string): Promise<SigningResult<PayrollSigningEntry>> {
  if (!z.uuid().safeParse(entryId).success) return { ok: false, message: "薪資條格式不正確。" };
  try {
    const context = await signingContext();
    if (!context) return { ok: false, message: "目前帳號沒有薪資簽收管理權限。" };
    const { data, error } = await context.supabase.rpc("get_payroll_signing_entry", { p_tenant_id: context.tenantId, p_entry_id: entryId });
    const parsed = payrollSigningEntrySchema.safeParse(data);
    return !error && parsed.success ? { ok: true, data: parsed.data } : { ok: false, message: "薪資條讀取失敗，請確認已完成逐筆核對後再試。" };
  } catch { return { ok: false, message: "薪資條讀取失敗，請稍後重新讀取。" }; }
}

export async function signPayrollReceipt(input: unknown): Promise<SigningResult<{ receipt: PayrollReceipt; periodStatus: "reviewed" | "locked" }>> {
  const parsed = signPayrollReceiptSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "請完整簽名，並勾選已核對薪資且已領取實發薪資。" };
  try {
    const context = await signingContext();
    if (!context) return { ok: false, message: "目前帳號沒有薪資簽收管理權限。" };
    const value = parsed.data;
    const { data, error } = await context.supabase.rpc("sign_payroll_receipt", {
      p_tenant_id: context.tenantId, p_entry_id: value.entryId, p_snapshot_hash: value.snapshotHash,
      p_signature: value.signature, p_acknowledged: value.acknowledged, p_idempotency_key: value.idempotencyKey,
    });
    if (error) {
      if (/snapshot changed|retry key conflict/.test(error.message)) return { ok: false, message: "薪資版本已變更，請關閉簽名面板並重新讀取，核對後再簽名。" };
      if (/attendance changed/.test(error.message)) return { ok: false, message: "出勤資料已更新，請主管先退回草稿重新試算與核對，完成前不能簽收。" };
      return { ok: false, message: "簽收未完成，請確認本期仍可簽收後重試；簽名已保留。" };
    }
    const result = z.object({ receipt: payrollReceiptSchema, period_status: z.enum(["reviewed", "locked"]) }).safeParse(data);
    return result.success ? { ok: true, data: { receipt: result.data.receipt, periodStatus: result.data.period_status } }
      : { ok: false, message: "無法確認簽收結果，請保留此畫面並重試；系統會避免重複簽收。" };
  } catch { return { ok: false, message: "連線中斷，請重試確認簽收結果；簽名已保留，系統會避免重複簽收。" }; }
}
