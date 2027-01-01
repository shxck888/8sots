"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAdminContext } from "@/lib/admin";
import { restDayWeekdayPlan } from "@/lib/four-week-schedule";
import { weekdayShiftCodeForDate } from "@/lib/schedules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";

function restDayError(message: string) {
  if (message.includes("monthly overtime limit")) return "limit";
  if (message.includes("setup required")) return "setup";
  if (message.includes("active employee account")) return "account";
  if (message.includes("published rest day")) return "schedule";
  if (message.includes("already reviewed")) return "payroll";
  if (message.includes("historical rest day")) return "history";
  if (message.includes("conflicts with")) return "conflict";
  if (message.includes("attendance evidence")) return "evidence";
  if (message.includes("expired")) return "expired";
  return "save";
}

function scheduleReturn(formData: FormData, feedback: string): never {
  const params = new URLSearchParams({ rest: feedback });
  for (const key of ["week", "cycle"]) {
    const value = z.iso.date().safeParse(formData.get(key));
    if (value.success) params.set(key, value.data);
  }
  redirect(`/admin/schedules?${params}#four-week-rest`);
}

function refresh() {
  for (const path of ["/admin/schedules", "/my-schedule", "/notifications", "/admin/payroll", "/"]) revalidatePath(path);
}

export async function enableRestDayOvertime(formData: FormData) {
  const admin = await getAdminContext("settings.manage");
  if (!admin || !admin.permissions.schedules || formData.get("confirmed") !== "yes") scheduleReturn(formData, "setup");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("enable_rest_day_overtime", { p_tenant_id: admin.tenantId });
  refresh();
  scheduleReturn(formData, error ? restDayError(error.message) : "enabled");
}

export async function inviteRestDayOvertime(formData: FormData) {
  const admin = await getAdminContext("schedule.manage");
  const employeeId = z.uuid().safeParse(formData.get("employeeId"));
  const dates = z.array(z.iso.date()).min(1).max(28).safeParse(formData.getAll("date"));
  if (!admin || !employeeId.success || !dates.success) scheduleReturn(formData, "input");

  const workDates = [...new Set(dates.data)];
  const codes = [...new Set(workDates.map(weekdayShiftCodeForDate))];
  const supabase = await createSupabaseServerClient();
  const shifts = await supabase.from("shifts").select("code, shift_segments(start_minute,end_minute)")
    .eq("tenant_id", admin.tenantId).eq("status", "active").in("code", codes);
  if (shifts.error) scheduleReturn(formData, "save");
  const plans = new Map(shifts.data.map(shift => [shift.code, restDayWeekdayPlan(shift.code, shift.shift_segments)]));

  const invites = workDates.map(date => {
    const plan = plans.get(weekdayShiftCodeForDate(date));
    if (!plan) scheduleReturn(formData, "weekdayShift");
    const note = String(formData.get(`priorConsent:${date}`) ?? "").trim();
    if (note && !z.string().min(5).max(200).safeParse(note).success) scheduleReturn(formData, "history");
    return {
      work_date: date,
      ...plan,
      ...(note ? { prior_consent_note: note } : {}),
    };
  });
  const { error } = await supabase.rpc("invite_rest_day_overtime", {
    p_tenant_id: admin.tenantId, p_employee_id: employeeId.data, p_dates: invites,
  });
  refresh();
  scheduleReturn(formData, error ? restDayError(error.message) : "invited");
}

export async function decideRestDayOvertime(formData: FormData) {
  const workspace = await getWorkspaceContext();
  const input = z.object({ id: z.uuid(), decision: z.enum(["accepted","declined","cancelled"]) }).safeParse({
    id: formData.get("id"), decision: formData.get("decision"),
  });
  if (!workspace?.tenantId) redirect("/login");
  if (!input.success) redirect("/my-schedule?rest=save");
  const { id, decision } = input.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("decide_rest_day_overtime", { p_tenant_id: workspace.tenantId, p_id: id, p_decision: decision });
  refresh();
  const feedback = error ? restDayError(error.message) : decision;
  if (decision === "cancelled") scheduleReturn(formData, feedback);
  const month = formData.get("month");
  redirect(`/my-schedule?rest=${feedback}${typeof month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? "&month=" + month : ""}#rest-day-overtime`);
}
