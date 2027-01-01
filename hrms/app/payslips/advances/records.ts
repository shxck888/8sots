import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { WorkspaceContext } from "@/lib/workspace";

const employeeAdvanceSchema = z.object({
  id: z.uuid(),
  employee_name: z.string(),
  employee_no: z.string(),
  tenant_name: z.string(),
  period_month: z.iso.date(),
  amount_cents: z.number().int().positive(),
  payment_method: z.enum(["cash", "transfer"]),
  paid_at: z.iso.datetime({ offset: true }).nullable(),
  prepayment_signature_required: z.boolean().default(false),
  signed_at: z.string().nullable(),
  signature: z.unknown(),
  signature_method: z.enum(["electronic", "paper"]).nullable(),
  acknowledgement_text: z.string().nullable(),
  settlement_amount_cents: z.number().int().nonnegative().nullable().optional(),
  cancelled_at: z.string().nullable(),
});

export async function getEmployeeAdvances(workspace: WorkspaceContext, selection: { advanceId?: string; offset?: number } = {}) {
  if (!workspace.tenantId || !workspace.employeeId) return { records: [], failed: false };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_my_payroll_advances", {
    p_tenant_id: workspace.tenantId,
    p_advance_id: selection.advanceId,
    p_offset: selection.offset,
  });
  const parsed = z.array(employeeAdvanceSchema).safeParse(data);
  if (error || !parsed.success) return { records: [], failed: true };
  return { records: parsed.data, failed: false };
}
