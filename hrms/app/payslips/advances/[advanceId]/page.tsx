import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { WorkspaceShell } from "@/app/workspace-shell";
import { getWorkspaceContext } from "@/lib/workspace";
import { PrintPayslipButton } from "../../print-button";
import { AdvanceReceipt } from "../advance-receipt";
import styles from "../advances.module.css";
import { getEmployeeAdvances } from "../records";

export const dynamic = "force-dynamic";

export default async function EmployeeAdvanceReceiptPage({ params }: { params: Promise<{ advanceId: string }> }) {
  const { advanceId } = await params;
  if (!z.uuid().safeParse(advanceId).success) notFound();

  const workspace = await getWorkspaceContext();
  if (!workspace) redirect(`/login?next=/payslips/advances/${advanceId}`);

  const { records: [advance], failed } = await getEmployeeAdvances(workspace, { advanceId });
  if (!failed && !advance) notFound();

  return <WorkspaceShell activePath="/payslips" canManage={workspace.canManage} displayName={workspace.displayName} email={workspace.email} tenantName={workspace.tenantName}>
    <header className="my-schedule-header no-print">
      <h1>預支明細</h1>
      <div className={styles.headerActions}>
        <Link className="admin-button secondary" href="/payslips/advances"><ArrowLeft size={16}/> 預支紀錄</Link>
        {advance ? <PrintPayslipButton/> : null}
      </div>
    </header>
    {advance ? <AdvanceReceipt advance={advance}/>
      : <div className="dashboard-empty" role="alert"><strong>預支明細讀取失敗</strong><p>請稍後重新整理。</p></div>}
  </WorkspaceShell>;
}
