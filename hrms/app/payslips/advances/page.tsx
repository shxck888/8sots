import { ArrowLeft, ChevronRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/app/workspace-shell";
import { advancePaymentLabel, advanceStatus, taipeiCalendarDate } from "@/lib/payroll-advances";
import { formatMoney } from "@/lib/payroll-contract";
import { getWorkspaceContext } from "@/lib/workspace";
import styles from "./advances.module.css";
import { getEmployeeAdvances } from "./records";

export const dynamic = "force-dynamic";

const pageSize = 30;

export default async function EmployeeAdvancesPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const workspace = await getWorkspaceContext();
  if (!workspace) redirect("/login?next=/payslips/advances");

  const { page } = await searchParams;
  const pageNumber = typeof page === "string" && /^\d{1,7}$/.test(page) ? Math.max(1, Number(page)) : 1;
  const { records, failed } = await getEmployeeAdvances(workspace, { offset: (pageNumber - 1) * pageSize });

  return <WorkspaceShell activePath="/payslips" canManage={workspace.canManage} displayName={workspace.displayName} email={workspace.email} tenantName={workspace.tenantName}>
    <header className="my-schedule-header">
      <h1>預支紀錄</h1>
      <Link className="admin-button secondary" href="/payslips"><ArrowLeft size={16}/> 我的薪資單</Link>
    </header>
    {failed ? <div className="dashboard-empty" role="alert"><strong>預支紀錄讀取失敗</strong><p>請稍後重新整理。</p></div>
      : records.length ? <ul className={styles.history}>
        {records.slice(0, pageSize).map(advance => <li key={advance.id}>
          <Link className={styles.entry} href={`/payslips/advances/${advance.id}`}>
            <span className={styles.entryDetails}>
              <strong>{advance.period_month.slice(0, 7)} 薪資</strong>
              <small>
                {advance.paid_at ? `付款 ${taipeiCalendarDate(advance.paid_at)} · `
                  : advance.signed_at ? `簽名 ${taipeiCalendarDate(advance.signed_at)} · ` : ""}
                {advancePaymentLabel(advance.payment_method)}
              </small>
            </span>
            <span className={styles.entryPayment}>
              <strong>{formatMoney(advance.amount_cents)}</strong>
              <small>{advanceStatus({ ...advance, reconcile_at: null })}</small>
            </span>
            <ChevronRight aria-hidden="true" size={16}/>
          </Link>
        </li>)}
      </ul> : <div className="dashboard-empty"><ReceiptText size={28}/><strong>{pageNumber > 1 ? "這一頁沒有預支紀錄" : "目前沒有預支紀錄"}</strong></div>}
    {!failed && (pageNumber > 1 || records.length > pageSize) ? <nav className={styles.pagination} aria-label="預支紀錄分頁">
      {pageNumber > 1 ? <Link className="admin-button secondary" href={`/payslips/advances?page=${pageNumber - 1}`}>上一頁</Link> : <span/>}
      <span>第 {pageNumber} 頁</span>
      {records.length > pageSize ? <Link className="admin-button secondary" href={`/payslips/advances?page=${pageNumber + 1}`}>下一頁</Link> : <span/>}
    </nav> : null}
  </WorkspaceShell>;
}
