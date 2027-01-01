"use server";

import { z } from "zod";
import { attendanceEvidenceItems, type AttendanceEvidencePunch, type PayrollAttendanceEvidenceResult } from "@/lib/attendance-evidence";
import { getApprovedCorrections } from "@/lib/approved-corrections-server";
import { getAutomaticMealRecords } from "@/lib/automatic-meals-server";
import { payrollExceptionSnapshot } from "@/lib/payroll-exceptions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";

export async function loadPayrollAttendanceEvidence(entryId: string, dayId: string): Promise<PayrollAttendanceEvidenceResult> {
  if (!z.uuid().safeParse(entryId).success || !z.uuid().safeParse(dayId).success) {
    return { ok: false, message: "出勤資料格式不正確，請重新開啟後再試。" };
  }
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll || !workspace.canManageAttendance) {
    return { ok: false, message: "目前帳號沒有查看當日出勤的權限。" };
  }
  const tenantId = workspace.tenantId;
  try {
    const supabase = await createSupabaseServerClient();
    const permissions = await Promise.all(["payroll.manage", "attendance.manage"].map(p_permission_code =>
      supabase.rpc("current_user_has_permission", { p_tenant_id: tenantId, p_permission_code })));
    if (permissions.some(result => result.error || result.data !== true)) {
      return { ok: false, message: "目前帳號沒有查看當日出勤的權限。" };
    }
    const { data: entry, error: entryError } = await supabase.from("payroll_entries")
      .select("employee_id,source_snapshot").eq("tenant_id", tenantId).eq("id", entryId).maybeSingle();
    if (entryError || !entry) return { ok: false, message: "找不到這筆薪資資料，請重新開啟後再試。" };
    const savedDay = payrollExceptionSnapshot(entry.source_snapshot)?.days.find(day => day.id === dayId);
    if (!savedDay) return { ok: false, message: "這一天不在本次薪資試算的出勤例外中，請重新開啟例外清單。" };
    const { data: day, error: dayError } = await supabase.from("attendance_days").select("id,work_date")
      .eq("tenant_id", tenantId).eq("employee_id", entry.employee_id)
      .eq("id", dayId).eq("work_date", savedDay.work_date).maybeSingle();
    if (dayError || !day) return { ok: false, message: "找不到這一天的出勤紀錄，請重新開啟後再試。" };

    const [punches, meals, corrections] = await Promise.all([
      (async () => {
        const records: AttendanceEvidencePunch[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase.from("punch_records")
            .select("id,tenant_id,employee_id,work_date,punch_action,event_type,occurred_at,source,location_verification,accuracy_m")
            .eq("tenant_id", tenantId).eq("employee_id", entry.employee_id).eq("work_date", day.work_date)
            .is("voided_at", null).order("occurred_at").order("id").range(offset, offset + 499);
          if (error) throw error;
          records.push(...(data ?? []));
          if ((data?.length ?? 0) < 500) break;
        }
        return records;
      })(),
      getAutomaticMealRecords(tenantId, day.work_date, day.work_date, entry.employee_id),
      getApprovedCorrections(tenantId, entry.employee_id, day.work_date, day.work_date),
    ]);
    return { ok: true, date: day.work_date, items: attendanceEvidenceItems(punches, meals, corrections) };
  } catch {
    return { ok: false, message: "當日打卡與系統紀錄讀取失敗，請稍後再試。" };
  }
}
