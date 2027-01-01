"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { advanceMonthPattern, taipeiCalendarDate } from "@/lib/payroll-advances";
import { payrollSignatureSchema } from "@/lib/payroll-receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";

async function advanceContext() {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) return null;
  const supabase = await createSupabaseServerClient();
  return { supabase, tenantId: workspace.tenantId };
}

function advanceError(message: string) {
  if (/reviewed or locked/.test(message)) return "這個薪資月份已核對或鎖定。仍可退回草稿的月份，請先退回草稿。";
  if (/retry key conflict/.test(message)) return "這張表單已建立過預支。請返回紀錄核對，再新增另一筆。";
  if (/employee.*(eligible|not found|payroll|active)/.test(message)) return "此員工目前不在可預支的計薪名單。";
  if (/already paid|already signed|cancelled|not found|no confirmed payment/.test(message)) return "這筆預支的狀態已變更，請重新整理頁面後確認。";
  if (/payment.*reference|reconciliation.*evidence|paper.*reference/.test(message)) return "請填寫完整的付款或簽收憑證編號。";
  if (message.includes("requires signature before payment")) return "請先由員工本人簽名確認，再登記付款。";
  if (message.includes("payment date cannot precede signature date")) return "實際付款日期不可早於員工簽名日期。";
  if (/payment date|paid on/.test(message)) return "請確認實際付款日期，日期不可晚於今天。";
  if (/payment must be signed or reconciled/.test(message)) return "請先完成預支簽收或付款對帳。";
  if (/settlement amount invalid/.test(message)) return "本期列入金額不可超過實際預支金額。";
  if (/settlement agreement|settlement note/.test(message)) return "請確認員工已同意，並填寫剩餘款項處理方式。";
  if (/permission/.test(message)) return "目前帳號沒有管理薪資預支的權限。";
  return "目前無法確認儲存結果，請用同一張表單重試或重新整理確認。";
}

function refreshAdvance(id: string) {
  revalidatePath("/admin/payroll");
  revalidatePath("/admin/payroll/advances");
  revalidatePath(`/admin/payroll/advances/${id}`);
  revalidatePath("/payslips/advances");
  revalidatePath(`/payslips/advances/${id}`);
}

export async function setAdvanceArchived(formData: FormData): Promise<string | { href: string }> {
  const parsed = z.object({ id: z.uuid(), archived: z.enum(["yes", "no"]) }).safeParse({
    id: formData.get("advanceId"), archived: formData.get("archived"),
  });
  if (!parsed.success) return "預支紀錄資料有誤，請重新整理後再試。";
  const context = await advanceContext();
  if (!context) return "目前帳號沒有管理薪資預支的權限。";
  const { id, archived } = parsed.data;
  const { data: month, error } = await context.supabase.rpc("set_payroll_advance_archived", {
    p_tenant_id: context.tenantId, p_advance_id: id, p_archived: archived === "yes",
  });
  if (error || !month) return "無法更新清單。請確認這筆預支已取消或更正。";
  refreshAdvance(id);
  return { href: `/admin/payroll/advances?month=${month.slice(0, 7)}` };
}

const createSchema = z.object({
  advanceId: z.uuid(),
  employeeId: z.uuid(),
  periodMonth: z.string().regex(advanceMonthPattern),
  amount: z.string().regex(/^[1-9]\d{0,7}$/).transform(Number).pipe(z.number().max(10000000)),
  paymentMethod: z.enum(["cash", "transfer"]),
  agreed: z.literal("on"),
});

export async function createAdvance(formData: FormData): Promise<string | { href: string }> {
  const result = createSchema.safeParse({
    advanceId: formData.get("advanceId"), employeeId: formData.get("employeeId"),
    periodMonth: formData.get("periodMonth"), amount: formData.get("amount"),
    paymentMethod: formData.get("paymentMethod"), agreed: formData.get("agreed"),
  });
  if (!result.success) return "請選擇員工、薪資月份、付款方式，填寫整數金額並確認已約定結算月份。";
  const { advanceId, employeeId, periodMonth, amount, paymentMethod } = result.data;
  try {
    const context = await advanceContext();
    if (!context) return "目前帳號沒有管理薪資預支的權限。";
    const { error } = await context.supabase.rpc("create_payroll_advance", {
      p_tenant_id: context.tenantId, p_advance_id: advanceId, p_employee_id: employeeId,
      p_period_month: `${periodMonth}-01`, p_amount_cents: amount * 100, p_payment_method: paymentMethod,
      p_settlement_agreed: true,
    });
    if (error) return advanceError(error.message);
  } catch {
    return "連線中斷，請用同一張表單重試，系統會防止重複建立。";
  }
  refreshAdvance(advanceId);
  return { href: `/admin/payroll/advances/${advanceId}` };
}

const transitionSchema = z.object({
  advanceId: z.uuid(),
  action: z.enum(["pay", "paper", "reconcile", "cancel", "reverse"]),
  reference: z.string().trim().max(500),
  paidOn: z.iso.date().optional(),
  acknowledged: z.boolean(),
});

export async function updateAdvance(formData: FormData): Promise<string> {
  const result = transitionSchema.safeParse({
    advanceId: formData.get("advanceId"), action: formData.get("action"),
    reference: formData.get("reference") ?? "", paidOn: formData.get("paidOn") ?? undefined,
    acknowledged: formData.get("acknowledged") === "on",
  });
  if (!result.success) return "請確認付款日期或憑證資料的格式。";
  const value = result.data;
  if (value.action === "pay" && (!value.paidOn || value.paidOn > taipeiCalendarDate(new Date()))) return "請填寫實際付款日期。";
  if (["cancel", "reverse"].includes(value.action) && value.reference.length < 5) return "請填寫至少 5 個字的原因。";
  if (["paper", "reconcile"].includes(value.action) && !value.reference) return "請填寫憑證編號。";
  if (["pay", "paper", "reconcile", "reverse"].includes(value.action) && !value.acknowledged) return "請先勾選確認。";
  try {
    const context = await advanceContext();
    if (!context) return "目前帳號沒有管理薪資預支的權限。";
    const { error } = await context.supabase.rpc("transition_payroll_advance", {
      p_tenant_id: context.tenantId, p_advance_id: value.advanceId, p_action: value.action,
      ...(value.reference ? { p_reference: value.reference } : {}),
      ...(value.paidOn ? { p_paid_on: value.paidOn } : {}), p_acknowledged: value.acknowledged,
    });
    if (error) return advanceError(error.message);
  } catch {
    return "連線中斷，請重試確認結果，並核對原付款紀錄。";
  }
  refreshAdvance(value.advanceId);
  return "";
}

const signSchema = z.object({
  advanceId: z.uuid(), signature: payrollSignatureSchema, acknowledged: z.literal(true),
});

export async function signAdvance(input: unknown): Promise<string> {
  const result = signSchema.safeParse(input);
  if (!result.success) return "請完整簽名，並勾選兩項確認。";
  try {
    const context = await advanceContext();
    if (!context) return "目前帳號沒有管理薪資預支的權限。";
    const { error } = await context.supabase.rpc("transition_payroll_advance", {
      p_tenant_id: context.tenantId, p_advance_id: result.data.advanceId, p_action: "sign",
      p_signature: result.data.signature, p_acknowledged: result.data.acknowledged,
    });
    if (error) return advanceError(error.message);
  } catch {
    return "連線中斷，簽名仍保留在畫面上。請重試確認簽名結果。";
  }
  refreshAdvance(result.data.advanceId);
  return "";
}

const resolutionSchema = z.object({
  advanceId: z.uuid(),
  applied: z.string().regex(/^(0|[1-9]\d{0,7})$/).transform(Number).pipe(z.number().max(10000000)),
  note: z.string().trim().min(5).max(500),
  acknowledged: z.literal("on"),
});

export async function resolveAdvance(formData: FormData): Promise<string> {
  const result = resolutionSchema.safeParse({
    advanceId: formData.get("advanceId"), applied: formData.get("applied"),
    note: formData.get("note"), acknowledged: formData.get("acknowledged"),
  });
  if (!result.success) return "請填寫本期列入金額和處理方式，並確認已與員工約定。";
  const { advanceId, applied, note } = result.data;
  try {
    const context = await advanceContext();
    if (!context) return "目前帳號沒有管理薪資預支的權限。";
    const { error } = await context.supabase.rpc("resolve_payroll_advance", {
      p_tenant_id: context.tenantId, p_advance_id: advanceId,
      p_applied_cents: applied * 100, p_note: note, p_acknowledged: true,
    });
    if (error) return advanceError(error.message);
  } catch {
    return "連線中斷，請重試確認結算設定。";
  }
  refreshAdvance(advanceId);
  return "";
}
