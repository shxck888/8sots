import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { latestApprovedCorrections, type ApprovedCorrection } from "@/lib/approved-corrections";

export async function getApprovedCorrections(
  tenantId: string, employeeId: string, dateFrom: string, dateTo: string,
): Promise<ApprovedCorrection[]> {
  const supabase = await createSupabaseServerClient();
  const corrections: ApprovedCorrection[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from("punch_correction_decisions")
      .select("id, decided_at, request:punch_correction_requests!inner(id, tenant_id, employee_id, work_date, punch_action, proposed_event_type, proposed_occurred_at, reason)")
      .eq("tenant_id", tenantId).eq("decision", "approved")
      .eq("request.tenant_id", tenantId).eq("request.employee_id", employeeId)
      .gte("request.work_date", dateFrom).lte("request.work_date", dateTo)
      .order("decided_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + 499);
    if (error) throw error;
    for (const row of data ?? []) {
      corrections.push({ ...row.request, decided_at: row.decided_at, decision_id: row.id });
    }
    if ((data?.length ?? 0) < 500) break;
  }
  return latestApprovedCorrections(corrections);
}
