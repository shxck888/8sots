"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { attendanceRangeSchema, correctionDecisionSchema, punchDeleteSchema } from "@/lib/attendance-contract";
import { getAdminContext } from "@/lib/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function calculateAttendance(formData: FormData) {
  const parsed = attendanceRangeSchema.safeParse({ dateFrom: formData.get("dateFrom"), dateTo: formData.get("dateTo") });
  if (!parsed.success) redirect("/admin/attendance?error=range");
  const admin = await getAdminContext("attendance.manage");
  if (!admin) redirect("/");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("calculate_attendance", {
    p_date_from: parsed.data.dateFrom, p_date_to: parsed.data.dateTo, p_tenant_id: admin.tenantId,
  });
  if (error) redirect("/admin/attendance?error=calculate");
  revalidatePath("/attendance");
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/attendance/employees");
  revalidatePath("/admin/attendance/[dayId]", "page");
  revalidatePath("/admin/payroll");
  redirect("/admin/attendance?calculated=1");
}

export async function decideCorrection(formData: FormData) {
  const parsed = correctionDecisionSchema.safeParse({
    decision: formData.get("decision"), requestId: formData.get("requestId"), reviewNote: formData.get("reviewNote") ?? "",
  });
  if (!parsed.success) redirect("/admin/attendance?error=decision");
  const admin = await getAdminContext("attendance.manage");
  if (!admin) redirect("/");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("decide_punch_correction", {
    p_decision: parsed.data.decision, p_request_id: parsed.data.requestId,
    p_review_note: parsed.data.reviewNote, p_tenant_id: admin.tenantId,
  });
  if (error) redirect("/admin/attendance?error=decision");
  revalidatePath("/attendance");
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/attendance/employees");
  revalidatePath("/admin/attendance/[dayId]", "page");
  revalidatePath("/admin/payroll");
  redirect(`/admin/attendance?decided=${parsed.data.decision}`);
}

export async function voidPunchRecords(formData: FormData) {
  const parsed = punchDeleteSchema.safeParse({
    punchIds: formData.getAll("punchIds"), reason: formData.get("reason"),
  });
  if (!parsed.success) redirect("/admin/attendance?error=delete-input");
  const admin = await getAdminContext("attendance.manage");
  if (!admin) redirect("/");
  const supabase = await createSupabaseServerClient();
  const { data: count, error } = await supabase.rpc("void_punch_records", {
    p_tenant_id: admin.tenantId,
    p_punch_ids: parsed.data.punchIds,
    p_reason: parsed.data.reason,
  });
  if (error || count !== parsed.data.punchIds.length) redirect("/admin/attendance?error=delete");
  revalidatePath("/");
  revalidatePath("/attendance");
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/attendance/employees");
  revalidatePath("/admin/attendance/[dayId]", "page");
  revalidatePath("/admin/payroll");
  redirect(`/admin/attendance?deleted=${count}`);
}
