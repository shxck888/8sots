import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getWorkspaceContext } from "@/lib/workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { payrollReceiptSchema } from "@/lib/payroll-receipts";
import { PayslipDocument } from "@/app/payslips/payslip-document";
import { PrintPayslipButton } from "@/app/payslips/print-button";

export const dynamic = "force-dynamic";

export default async function PayrollReceiptPage({ params }: { params: Promise<{ receiptId: string }> }) {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) redirect("/");
  const { receiptId } = await params;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("payroll_receipts").select("*").eq("tenant_id", workspace.tenantId).eq("id", receiptId).maybeSingle();
  const parsed = payrollReceiptSchema.safeParse(data);
  if (error || !parsed.success) notFound();
  const { data: voided, error: voidError } = await supabase.from("payroll_receipt_voids").select("reason").eq("tenant_id", workspace.tenantId).eq("receipt_id", receiptId).maybeSingle();
  const receipt = parsed.data;
  return <><header className="admin-page-header no-print"><div><h1>領薪簽收副本</h1><Link href={`/admin/payroll/${receipt.payroll_period_id}/sign`}>返回簽收名單</Link></div><PrintPayslipButton/></header>
    {voidError ? <div className="admin-form-error" role="alert">簽收版本狀態讀取失敗，請重新讀取。</div>
      : <PayslipDocument snapshot={receipt.snapshot} receipt={receipt} voidReason={voided?.reason}/>}</>;
}
