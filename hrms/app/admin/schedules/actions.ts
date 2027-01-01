"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin";
import {
  parseScheduleAssignments,
  schedulePeriodSchema,
  scheduleVersionSchema,
} from "@/lib/schedules";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function scheduleError(code?: string, message = ""): string {
  if (message.includes("accepted rest day overtime")) return "restDayAccepted";
  if (message.includes("four week normal hours")) return "fourWeekHours";
  if (message.includes("half regular days off")) return "fourWeekRegular";
  if (message.includes("four week rest days")) return "fourWeekRest";
  if (message.includes("schedule leave requires a working day")) return "leaveWorkday";
  if (message.includes("schedule leave requires request")) return "leavePermission";
  if (message.includes("conflicts with")) return "leaveConflict";
  if (message.includes("insufficient annual leave balance")) return "annualBalance";
  if (message.includes("annual leave policy required") || message.includes("active annual leave type required")) return "annualPolicy";
  if (message.includes("reviewed or locked payroll")) return "leavePayroll";
  if (message.includes("must be fully paid")) return "leavePay";
  if (code === "42501") return "permission";
  if (code === "55000") return "locked";
  if (code === "P0002") return "missing";
  return "save";
}

export async function createScheduleDraft(formData: FormData) {
  const parsed = schedulePeriodSchema.safeParse({
    periodStart: formData.get("periodStart"),
    periodEnd: formData.get("periodEnd"),
  });
  if (!parsed.success) redirect("/admin/schedules?error=period");

  const admin = await getAdminContext("schedule.manage");
  if (!admin) redirect("/admin/schedules?error=permission");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_schedule_draft", {
    p_tenant_id: admin.tenantId,
    p_period_start: parsed.data.periodStart,
    p_period_end: parsed.data.periodEnd,
  });
  if (error) redirect(`/admin/schedules?week=${parsed.data.periodStart}&error=${scheduleError(error.code, error.message)}`);
  revalidatePath("/admin/schedules");
  redirect(`/admin/schedules?week=${parsed.data.periodStart}&draft=1`);
}

export async function saveScheduleDraft(formData: FormData) {
  const parsed = scheduleVersionSchema.safeParse({
    scheduleVersionId: formData.get("scheduleVersionId"),
    weekStart: formData.get("weekStart"),
  });
  if (!parsed.success) redirect("/admin/schedules?error=period");

  let assignments;
  try { assignments = parseScheduleAssignments(formData); }
  catch { redirect(`/admin/schedules?week=${parsed.data.weekStart}&error=assignment`); }

  const admin = await getAdminContext("schedule.manage");
  if (!admin) redirect(`/admin/schedules?week=${parsed.data.weekStart}&error=permission`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("save_schedule_assignments", {
    p_tenant_id: admin.tenantId,
    p_schedule_version_id: parsed.data.scheduleVersionId,
    p_assignments: assignments,
  });
  if (error) redirect(`/admin/schedules?week=${parsed.data.weekStart}&error=${scheduleError(error.code, error.message)}`);
  revalidatePath("/admin/schedules");
  redirect(`/admin/schedules?week=${parsed.data.weekStart}&saved=1`);
}

export async function publishSchedule(formData: FormData) {
  const parsed = scheduleVersionSchema.safeParse({
    scheduleVersionId: formData.get("scheduleVersionId"),
    weekStart: formData.get("weekStart"),
  });
  if (!parsed.success) redirect("/admin/schedules?error=period");

  const admin = await getAdminContext("schedule.manage");
  if (!admin) redirect(`/admin/schedules?week=${parsed.data.weekStart}&error=permission`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("publish_schedule", {
    p_tenant_id: admin.tenantId,
    p_schedule_version_id: parsed.data.scheduleVersionId,
  });
  if (error) redirect(`/admin/schedules?week=${parsed.data.weekStart}&error=${scheduleError(error.code, error.message)}`);
  revalidatePath("/admin/schedules");
  revalidatePath("/my-schedule");
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/attendance/employees");
  revalidatePath("/admin/payroll");
  revalidatePath("/admin/annual-leave");
  revalidatePath("/admin/requests");
  revalidatePath("/requests");
  redirect(`/admin/schedules?week=${parsed.data.weekStart}&published=1`);
}
