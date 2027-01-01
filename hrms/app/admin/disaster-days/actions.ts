"use server";

import { revalidatePath } from "next/cache";
import { disasterInputSchema } from "@/lib/natural-disaster";
import { getWorkspaceContext } from "@/lib/workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function saveDisasterDay(input: unknown): Promise<{ ok: boolean; message: string }> {
  const parsed = disasterInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "請確認日期、名稱、員工設定與至少 5 字的備註。" };
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManageAttendance || !workspace.canManagePayroll) return { ok: false, message: "需要出勤與薪資管理權限才能儲存。" };
  const supabase = await createSupabaseServerClient();
  const data = parsed.data;
  const { error } = await supabase.rpc("save_natural_disaster_day", {
    p_tenant_id: workspace.tenantId, p_work_date: data.workDate, p_name: data.name, p_note: data.note, p_employees: data.employees,
  });
  if (error?.message.includes("insufficient annual leave")) return { ok: false, message: "特休餘額不足一天，本次未儲存，請重新查詢可用餘額。" };
  if (error?.message.includes("annual leave policy required")) return { ok: false, message: "請先至系統設定建立特休規則，再使用特休。" };
  if (error) return { ok: false, message: error.code === "23514"
    ? "請核對當日出勤、排班、請假、特休餘額及員工自願確認；已鎖定薪資的日期不能新增或取消特休、店內年假。"
    : "儲存失敗，請確認權限、當日薪資與已發布排班，或重新查詢後再試。" };
  for (const path of ["/admin/disaster-days", "/admin/attendance", "/admin/attendance/employees", "/admin/payroll", "/attendance", "/requests", "/admin/requests", "/admin/employees"]) revalidatePath(path);
  revalidatePath("/admin/attendance/[dayId]", "page");
  return { ok: true, message: "天災停班已儲存，出勤與薪資草稿已重新計算；若薪資仍提示待更新，請至薪資管理重新試算。已鎖定薪資保留原紀錄。" };
}
