import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { employeeAttendanceContextSchema } from "@/lib/employee-attendance-context";

export async function getEmployeeAttendanceContext(tenantId: string, employeeId: string, dateFrom: string, dateTo: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_employee_attendance_context", {
    p_tenant_id: tenantId, p_employee_id: employeeId, p_date_from: dateFrom, p_date_to: dateTo,
  });
  if (error) throw error;
  return employeeAttendanceContextSchema.parse(data);
}
