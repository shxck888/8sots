import { ReceiptText } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/app/workspace-shell";
import { formatMoney } from "@/lib/payroll-contract";
import { sortPayrollItems } from "@/lib/payroll-item-display";
import { payrollReceiptSchema } from "@/lib/payroll-receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import advanceStyles from "./advances/advances.module.css";
import { PrintPayslipButton } from "./print-button";
import { PayslipDocument } from "./payslip-document";

export const dynamic = "force-dynamic";

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export default async function PayslipsPage({ searchParams }: { searchParams: Promise<{ period?: string; receipt?: string }> }) {
  const params = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/login?next=/payslips");
  const supabase = await createSupabaseServerClient();
  const [periodResult, receiptList] = workspace.employeeId ? await Promise.all([
    // Keep previously published, pre-signature payslips available as history.
    supabase.from("payroll_periods").select("*").eq("tenant_id", workspace.tenantId!).eq("status", "locked")
      .eq("receipt_required", false).order("period_month", { ascending: false }).limit(36),
    supabase.from("payroll_receipts").select("id,payroll_period_id,signed_at,period_month:snapshot->>period_month")
      .eq("tenant_id", workspace.tenantId!).eq("employee_id", workspace.employeeId).order("signed_at", { ascending: false }).limit(100),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  const periods = periodResult.data ?? [];
  const receipts = receiptList.data ?? [];
  const chosen = params.receipt ? receipts.find(receipt => receipt.id === params.receipt)
    : params.period ? receipts.find(receipt => receipt.payroll_period_id === params.period) : receipts[0];
  const receiptResult = chosen ? await supabase.from("payroll_receipts").select("*")
    .eq("tenant_id", workspace.tenantId!).eq("employee_id", workspace.employeeId!).eq("id", chosen.id).maybeSingle()
    : { data: null, error: null };
  const receiptParsed = receiptResult.data ? payrollReceiptSchema.safeParse(receiptResult.data) : null;
  const receipt = receiptParsed?.success ? receiptParsed.data : null;
  const voidsResult = receipts.length ? await supabase.from("payroll_receipt_voids").select("receipt_id,reason")
    .eq("tenant_id", workspace.tenantId!).in("receipt_id", receipts.map(item => item.id)) : { data: [], error: null };
  const voids = new Map((voidsResult.data ?? []).map(item => [item.receipt_id, item.reason]));
  const period = !chosen ? periods.find(item => item.id === params.period) ?? periods[0] : null;
  const entryResult = period && workspace.employeeId ? await supabase.from("payroll_entries").select("*")
    .eq("tenant_id", workspace.tenantId!).eq("payroll_period_id", period.id).eq("employee_id", workspace.employeeId).maybeSingle()
    : { data: null, error: null };
  const entry = entryResult.data;
  const itemResult = entry ? await supabase.from("payroll_items").select("*").eq("tenant_id", workspace.tenantId!)
    .eq("payroll_entry_id", entry.id).order("created_at") : { data: [], error: null };
  const items = sortPayrollItems(itemResult.data ?? []);
  const snapshot = objectValue(entry?.source_snapshot);
  const disaster = objectValue(snapshot.natural_disaster);
  const failed = periodResult.error || receiptList.error || receiptResult.error || voidsResult.error || entryResult.error || itemResult.error
    || (receiptParsed !== null && !receiptParsed.success);

  return <WorkspaceShell activePath="/payslips" canManage={workspace.canManage} displayName={workspace.displayName} email={workspace.email} tenantName={workspace.tenantName}>
    <header className="my-schedule-header no-print"><div><span className="date-label">PAYSLIP</span><h1>我的薪資單</h1><p>簽收後可查看本人的薪資條與領薪簽收副本；已作廢版本會保留並標記。</p></div>
      <div className={advanceStyles.headerActions}>
        <Link className="admin-button secondary" href="/payslips/advances">預支紀錄</Link>
        {receipt || (entry && period) ? <PrintPayslipButton/> : null}
      </div>
    </header>
    {periods.length + receipts.length > 1 ? <nav className="payslip-tabs no-print" aria-label="薪資月份與簽收版本">
      {receipts.map(item => <Link className={`${item.id === receipt?.id ? "active" : ""}${voids.has(item.id) ? " voided" : ""}`}
        href={`/payslips?receipt=${item.id}`} key={item.id}>{String(item.period_month).slice(0, 7)} · {voids.has(item.id) ? "作廢舊版" : "已簽收"}</Link>)}
      {periods.map(item => <Link className={item.id === period?.id ? "active" : undefined} href={`/payslips?period=${item.id}`} key={item.id}>{item.period_month.slice(0, 7)}</Link>)}
    </nav> : null}
    {failed ? <div className="dashboard-empty"><ReceiptText size={28}/><strong>薪資單讀取失敗</strong><p>請稍後重新整理；若持續發生請聯絡管理員。</p></div>
      : receipt ? <PayslipDocument snapshot={receipt.snapshot} receipt={receipt} voidReason={voids.get(receipt.id)}/>
      : !entry || !period ? <div className="dashboard-empty"><ReceiptText size={28}/><strong>目前沒有已發布薪資單</strong><p>完成薪資核對、領薪簽收後，本人的薪資條會顯示在這裡。</p></div>
      : <article className="payslip-sheet">
        <header><div><small>{workspace.tenantName}</small><h2>{period.period_month.slice(0, 7)} 薪資單</h2></div><div><small>員工</small><strong>{String(snapshot.employee_name ?? workspace.displayName)}</strong></div></header>
        <section className="payslip-period"><span>結算期間 {period.period_start} 至 {period.period_end}</span><span>發薪日 {period.pay_date ?? "—"}</span></section>
        <table><thead><tr><th>項目</th><th>類型</th><th>金額</th></tr></thead><tbody>{items.map(item => <tr key={item.id}><td>{item.name}{item.note ? <small>{item.note}</small> : null}</td><td>{item.kind === "earning" ? "加項" : "扣項"}</td><td>{item.kind === "deduction" ? "−" : "+"}{formatMoney(item.amount_cents)}</td></tr>)}</tbody></table>
        <section className="payslip-totals"><div><span>應發</span><strong>{formatMoney(entry.gross_cents)}</strong></div><div><span>扣款</span><strong>{formatMoney(entry.deduction_cents)}</strong></div><div className="net"><span>實發</span><strong>{formatMoney(entry.net_cents)}</strong></div></section>
        {Number(disaster.unissued_amount_cents ?? 0) > 0 && !items.some(item => item.source === "natural_disaster") ? <p className="payroll-disaster-note">天災停班未出勤工資不計發 {formatMoney(Number(disaster.unissued_amount_cents))}，已從本薪計算排除。</p> : null}
        <footer>此為簽收功能上線前已鎖定發布的歷史薪資單。</footer>
      </article>}
  </WorkspaceShell>;
}
