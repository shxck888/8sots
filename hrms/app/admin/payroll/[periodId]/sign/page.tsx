import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/lib/workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { PayrollSigningDesk } from "../../signing-desk";

export const dynamic = "force-dynamic";

export default async function PayrollSigningPage({ params }: { params: Promise<{ periodId: string }> }) {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) redirect("/");
  const { periodId } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: period, error } = await supabase.from("payroll_periods").select("*")
    .eq("tenant_id", workspace.tenantId).eq("id", periodId).maybeSingle();
  if (!period || error) notFound();
  if (period.status === "draft" || !period.receipt_required) redirect(`/admin/payroll?period=${period.id}`);
  const [entries, employees, receipts] = await Promise.all([
    supabase.from("payroll_entries").select("id,employee_id,source_snapshot,payroll_excluded").eq("tenant_id", workspace.tenantId).eq("payroll_period_id", period.id),
    supabase.from("employees").select("id,employee_no,full_name").eq("tenant_id", workspace.tenantId).order("employee_no"),
    supabase.from("payroll_receipts").select("id,payroll_entry_id,signed_at,reviewed_at").eq("tenant_id", workspace.tenantId)
      .eq("payroll_period_id", period.id).order("signed_at", { ascending: false }),
  ]);
  const ids = (receipts.data ?? []).map(receipt => receipt.id);
  const voids = ids.length ? await supabase.from("payroll_receipt_voids").select("receipt_id").eq("tenant_id", workspace.tenantId).in("receipt_id", ids)
    : { data: [], error: null };
  const voided = new Set((voids.data ?? []).map(receipt => receipt.receipt_id));
  const signed = new Map((receipts.data ?? []).filter(receipt => receipt.reviewed_at === period.reviewed_at && !voided.has(receipt.id)).map(receipt => [receipt.payroll_entry_id, receipt.signed_at]));
  const byEmployee = new Map((employees.data ?? []).map(employee => [employee.id, employee]));
  const failed = entries.error || employees.error || receipts.error || voids.error;
  const allChoices = (entries.data ?? []).map(entry => {
    const employee = byEmployee.get(entry.employee_id);
    const snapshot = entry.source_snapshot && typeof entry.source_snapshot === "object" && !Array.isArray(entry.source_snapshot) ? entry.source_snapshot : {};
    return { id: entry.id, excluded: entry.payroll_excluded, employeeNo: employee?.employee_no ?? String(snapshot.employee_no ?? "—"),
      employeeName: employee?.full_name ?? String(snapshot.employee_name ?? "未知員工"), signedAt: signed.get(entry.id) ?? null };
  }).sort((a, b) => a.employeeNo.localeCompare(b.employeeNo));
  const choices = allChoices.filter(choice => !choice.excluded);
  const byEntry = new Map(allChoices.map(choice => [choice.id, choice]));
  return <>
    <header className="admin-page-header"><div><span className="admin-eyebrow">SALARY RECEIPT</span><h1>領薪簽收</h1><p>{period.period_month.slice(0, 7)} · 結算 {period.period_start} 至 {period.period_end}</p></div>
      <Link className="admin-button ghost" href={`/admin/payroll?period=${period.id}`}>返回薪資管理</Link></header>
    {failed ? <div className="admin-form-error" role="alert">簽收名單讀取失敗，請重新整理後再試。</div>
      : <PayrollSigningDesk employees={choices} stale={period.attendance_refresh_required} initialStatus={period.status}/>}
    {!failed && receipts.data?.length ? <details className="admin-panel signing-history"><summary>簽收歷程（含作廢版本）</summary><ul>{receipts.data.map(receipt => {
      const employee = byEntry.get(receipt.payroll_entry_id);
      return <li key={receipt.id}><div><strong>{employee?.employeeNo} · {employee?.employeeName ?? "員工"}</strong><small>{formatTaipeiDateTime(receipt.signed_at)} · {voided.has(receipt.id) ? "原簽收版本已作廢" : "已簽收並發布"}</small></div><Link href={`/admin/payroll/receipts/${receipt.id}`}>查看簽收副本</Link></li>;
    })}</ul></details> : null}
  </>;
}
