import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AutomaticMealRecord } from "@/lib/automatic-meals";

export async function getAutomaticMealRecords(tenantId: string, dateFrom: string, dateTo: string, employeeId: string | null = null): Promise<AutomaticMealRecord[]> {
  const supabase = await createSupabaseServerClient();
  const records: AutomaticMealRecord[] = [];
  for (let start = dateFrom; start <= dateTo; ) {
    const next = new Date(`${start}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 366);
    const end = next.toISOString().slice(0, 10) < dateTo ? next.toISOString().slice(0, 10) : dateTo;
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.rpc("get_automatic_meal_records", {
        p_tenant_id: tenantId, p_date_from: start, p_date_to: end, p_employee_id: employeeId,
      }).range(offset, offset + 499);
      if (error) throw error;
      records.push(...(data ?? []));
      if ((data?.length ?? 0) < 500) break;
    }
    next.setTime(Date.parse(`${end}T00:00:00Z`) + 86_400_000);
    start = next.toISOString().slice(0, 10);
  }
  return records;
}
