"use server";

import { z } from "zod";
import { attendanceExceptionLabels } from "@/lib/attendance-contract";
import { payrollExceptionSnapshot, type PayrollExceptionsResult } from "@/lib/payroll-exceptions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";

export async function loadPayrollExceptions(entryId: string): Promise<PayrollExceptionsResult> {
  if (!z.uuid().safeParse(entryId).success) return { ok: false, message: "薪資資料格式不正確，請重新整理後再試。" };
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) return { ok: false, message: "目前帳號沒有查看薪資例外的權限。" };
  try {
    const supabase = await createSupabaseServerClient();
    const { data: allowed, error: permissionError } = await supabase.rpc("current_user_has_permission", {
      p_permission_code: "payroll.manage", p_tenant_id: workspace.tenantId,
    });
    if (permissionError || allowed !== true) return { ok: false, message: "目前帳號沒有查看薪資例外的權限。" };
    const { data: entry, error: entryError } = await supabase.from("payroll_entries")
      .select("employee_id,source_snapshot").eq("tenant_id", workspace.tenantId).eq("id", entryId).maybeSingle();
    if (entryError || !entry) return { ok: false, message: "找不到這筆薪資資料，請重新整理後再試。" };
    const snapshot = payrollExceptionSnapshot(entry.source_snapshot);
    if (!snapshot) return { ok: false, message: "這筆薪資沒有完整的出勤來源紀錄，請重新試算後再查看。" };
    if (!snapshot.days.length) return { ok: true, count: snapshot.count, days: [] };

    // Payroll permission allows only the employee and day IDs saved in this entry.
    // Attendance tables otherwise require separate attendance management permission.
    const admin = createSupabaseAdminClient();
    const { data: days, error: daysError } = await admin.from("attendance_days")
      .select("id").eq("tenant_id", workspace.tenantId).eq("employee_id", entry.employee_id)
      .in("id", snapshot.days.map(day => day.id));
    if (daysError) throw daysError;
    const allowedIds = (days ?? []).map(day => day.id);
    const result: Extract<PayrollExceptionsResult, { ok: true }> = {
      ok: true, count: snapshot.count,
      days: snapshot.days.map(day => ({
        id: day.id, date: day.work_date, expectedCount: day.exception_count,
        canViewAttendance: workspace.canManageAttendance && allowedIds.includes(day.id),
        items: [],
      })),
    };
    if (!allowedIds.length) return result;
    const byDay = new Map(result.days.map(day => [day.id, day]));
    // Paginate to avoid silently dropping rows at the API's default row limit.
    for (let offset = 0; ; offset += 500) {
      const { data: exceptions, error } = await admin.from("attendance_exceptions")
        .select("id,attendance_day_id,exception_type,minutes,detail")
        .eq("tenant_id", workspace.tenantId).in("attendance_day_id", allowedIds)
        .order("created_at").order("id").range(offset, offset + 499);
      if (error) throw error;
      for (const item of exceptions ?? []) {
        const detail = item.detail && typeof item.detail === "object" && !Array.isArray(item.detail) ? item.detail : {};
        byDay.get(item.attendance_day_id)?.items.push({
          id: item.id, label: attendanceExceptionLabels[item.exception_type] ?? "出勤例外",
          minutes: item.minutes, message: typeof detail.message === "string" ? detail.message : null,
        });
      }
      if ((exceptions?.length ?? 0) < 500) break;
    }
    return result;
  } catch {
    return { ok: false, message: "例外明細讀取失敗，請稍後再試。" };
  }
}
