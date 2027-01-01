import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type AnnualLeaveUsageDetail = {
  id: string;
  grantId: string;
  usedMinutes: number;
  approvedAt: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  reason: string;
  reviewNote: string | null;
};

export type AnnualLeaveAdjustmentDetail = {
  id: string;
  grantId: string;
  minutes: number;
  reason: string;
  createdAt: string;
};

export type AnnualLeaveLedger = {
  usages: AnnualLeaveUsageDetail[];
  adjustments: AnnualLeaveAdjustmentDetail[];
};

export async function getAnnualLeaveLedger(
  supabase: SupabaseClient, tenantId: string, employeeId: string,
): Promise<AnnualLeaveLedger> {
  const [usageResult, adjustmentResult] = await Promise.all([
    supabase.from("annual_leave_usages").select("id, grant_id, work_request_id, used_minutes")
      .eq("tenant_id", tenantId).eq("employee_id", employeeId),
    supabase.from("annual_leave_adjustments").select("id, grant_id, adjustment_minutes, reason, created_at")
      .eq("tenant_id", tenantId).eq("employee_id", employeeId),
  ]);
  if (usageResult.error || adjustmentResult.error) throw usageResult.error ?? adjustmentResult.error;

  const usages = usageResult.data ?? [];
  const requestIds = [...new Set(usages.map((usage) => usage.work_request_id))];
  const [requestResult, decisionResult] = requestIds.length ? await Promise.all([
    supabase.from("work_requests").select("id, starts_at, ends_at, timezone, reason")
      .eq("tenant_id", tenantId).eq("employee_id", employeeId).in("id", requestIds),
    supabase.from("work_request_decisions").select("work_request_id, decision, decided_at, review_note")
      .eq("tenant_id", tenantId).in("work_request_id", requestIds),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  if (requestResult.error || decisionResult.error) throw requestResult.error ?? decisionResult.error;
  const requests = new Map((requestResult.data ?? []).map((request) => [request.id, request]));
  const decisions = new Map((decisionResult.data ?? []).map((decision) => [decision.work_request_id, decision]));

  return {
    usages: usages.map((usage) => {
      const request = requests.get(usage.work_request_id);
      const decision = decisions.get(usage.work_request_id);
      if (!request || !decision || decision.decision !== "approved") {
        throw new Error("Approved annual leave request is not readable");
      }
      return {
        id: usage.id, grantId: usage.grant_id, usedMinutes: usage.used_minutes,
        approvedAt: decision.decided_at, startsAt: request.starts_at, endsAt: request.ends_at,
        timezone: request.timezone, reason: request.reason, reviewNote: decision.review_note,
      };
    }).sort((left, right) => right.approvedAt.localeCompare(left.approvedAt)),
    adjustments: (adjustmentResult.data ?? []).map((adjustment) => ({
      id: adjustment.id, grantId: adjustment.grant_id, minutes: adjustment.adjustment_minutes,
      reason: adjustment.reason, createdAt: adjustment.created_at,
    })).sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
  };
}
