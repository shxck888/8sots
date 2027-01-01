import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { AdvanceReceipt } from "@/app/payslips/advances/advance-receipt";
import { PrintPayslipButton } from "@/app/payslips/print-button";
import { advancePaymentLabel, advanceStatus, taipeiCalendarDate, type PayrollAdvance } from "@/lib/payroll-advances";
import { formatMoney } from "@/lib/payroll-contract";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import { resolveAdvance, setAdvanceArchived, updateAdvance } from "../actions";
import { AdvanceForm } from "../advance-form";
import { AdvanceSigning } from "../advance-signing";
import styles from "../advances.module.css";

export const dynamic = "force-dynamic";

export default async function PayrollAdvancePage({ params, searchParams }: {
  params: Promise<{ advanceId: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) redirect("/");
  const { advanceId } = await params;
  const query = await searchParams;
  if (!z.uuid().safeParse(advanceId).success) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: advance, error } = await supabase.from("payroll_advances").select("*")
    .eq("tenant_id", workspace.tenantId).eq("id", advanceId).maybeSingle();
  if (error) throw new Error("薪資預支紀錄讀取失敗");
  if (!advance) notFound();
  const archive = advance.cancelled_at ? await supabase.from("payroll_advance_archives").select("advance_id")
    .eq("tenant_id", workspace.tenantId).eq("advance_id", advance.id).maybeSingle() : null;
  const archived = Boolean(archive?.data);

  const detailHref = `/admin/payroll/advances/${advance.id}`;
  const listHref = `/admin/payroll/advances?month=${advance.period_month.slice(0, 7)}${archived ? "&view=archived" : ""}`;
  const { data: period, error: periodError } = await supabase.from("payroll_periods").select("id,status")
    .eq("tenant_id", workspace.tenantId).eq("period_month", advance.period_month).maybeSingle();
  const periodEditable = !periodError && (!period || period.status === "draft");
  const prepayment = advance.prepayment_signature_required;
  const canSign = !advance.cancelled_at && !advance.signed_at && (prepayment
    ? !advance.paid_at && periodEditable
    : Boolean(advance.paid_at) && (periodEditable || Boolean(advance.reconcile_at)));
  const canPay = periodEditable && !advance.cancelled_at && !advance.paid_at && Boolean(advance.signed_at);
  const canPrint = Boolean(advance.paid_at || advance.signed_at || canSign);
  const today = taipeiCalendarDate(new Date());
  const signedOn = advance.signed_at ? taipeiCalendarDate(advance.signed_at) : undefined;

  if (query.print === "1" && canPrint) return <>
    <header className="admin-page-header no-print"><div><h1>{prepayment && !advance.paid_at ? "預支確認單" : "預支付款紀錄"}</h1><Link href={detailHref}>返回預支明細</Link></div><PrintPayslipButton/></header>
    <AdvanceReceipt advance={advance} forPaperSigning={!advance.signed_at && !advance.cancelled_at}/>
  </>;

  return <>
    <header className="admin-page-header">
      <div><h1>薪資預支明細</h1><p>{advance.employee_no} · {advance.employee_name}</p></div>
      <Link className="admin-button ghost" href={listHref}>返回預支紀錄</Link>
    </header>
    <section className={`admin-panel ${styles.panel}`}>
      <h2>{advanceStatus(advance)}</h2>
      {archived ? <p>已從預支清單封存。</p> : null}
      <dl className={styles.facts}>
        <div><dt>金額</dt><dd><strong>{formatMoney(advance.amount_cents)}</strong></dd></div>
        <div><dt>薪資歸屬月份</dt><dd>{advance.period_month.slice(0, 7)}</dd></div>
        <div><dt>付款方式</dt><dd>{advancePaymentLabel(advance.payment_method)}</dd></div>
        <div><dt>付款日期</dt><dd>{advance.paid_at ? taipeiCalendarDate(advance.paid_at) : "待付款"}</dd></div>
        {advance.payment_reference ? <div><dt>付款憑證</dt><dd>{advance.payment_reference}</dd></div> : null}
        {advance.reconcile_reference ? <div><dt>對帳憑證</dt><dd>{advance.reconcile_reference}</dd></div> : null}
        {advance.paper_reference ? <div><dt>紙本原件編號</dt><dd>{advance.paper_reference}</dd></div> : null}
        {advance.signed_at ? <div><dt>{prepayment ? "簽名登錄時間" : "簽收登錄時間"}</dt><dd>{formatTaipeiDateTime(advance.signed_at)}</dd></div> : null}
        {advance.cancel_reason ? <div><dt>更正／取消原因</dt><dd>{advance.cancel_reason}</dd></div> : null}
      </dl>
    </section>

    {periodError ? <p className="admin-form-error" role="alert">薪資月份狀態讀取失敗，請重新整理。</p> : null}
    {!advance.cancelled_at && !periodEditable && !periodError ? <p className="admin-form-error">
      此薪資月份已{period?.status === "locked" ? "鎖定" : "核對"}。{period?.status === "reviewed" ? "如需變更入帳資料，請從薪資管理退回草稿。" : ""}
    </p> : null}

    {canPrint ? <section className={`admin-panel ${styles.panel}`}>
      <h2>{prepayment ? "員工簽名" : "領款簽收"}</h2>
      {advance.signed_at || advance.cancelled_at ? <Link className="admin-button ghost" href={`${detailHref}?print=1`}>
        {prepayment ? advance.paid_at ? "查看付款與簽名紀錄" : "查看預支確認單" : "查看領據"}
      </Link> : <>
        {canSign ? <p>{prepayment ? "請讓員工核對預支內容。電子或紙本簽名完成後，再交付預支款項。" : "請讓員工核對已領取的款項，再補簽領據。"}</p> : null}
        <div className={styles.actions}>
          {canSign ? <AdvanceSigning advance={{
            id: advance.id, employee_no: advance.employee_no, employee_name: advance.employee_name,
            period_month: advance.period_month, paid_at: advance.paid_at, payment_method: advance.payment_method,
            amount_cents: advance.amount_cents, acknowledgement_text: advance.acknowledgement_text,
            prepayment_signature_required: prepayment,
          }}/> : null}
          <Link className="admin-button ghost" href={`${detailHref}?print=1`}>
            {prepayment ? "列印紙本預支確認單" : "列印紙本簽領單"}
          </Link>
        </div>
        {canSign ? <details><summary>{prepayment ? "登記紙本簽名" : "登記紙本簽收"}</summary>
          <AdvanceForm action={updateAdvance} className={styles.operation} submitLabel={prepayment ? "儲存紙本簽名" : "儲存紙本簽收"}>
            <OperationFields advance={advance} action="paper"/>
            <label>紙本原件編號<input name="reference" maxLength={200} required/></label>
            <label className={styles.check}><input type="checkbox" name="acknowledged" required/>
              {prepayment ? "員工本人已簽名確認預支內容，紙本原件已留存。" : "員工本人已在紙本領據簽名，原件已留存。"}
            </label>
          </AdvanceForm>
        </details> : null}
        {!prepayment && periodEditable && !advance.reconcile_at ? <details><summary>已付款但尚無法簽收</summary>
          <p>對帳後可納入本期薪資，後續仍可補簽。</p>
          <AdvanceForm action={updateAdvance} className={styles.operation} submitLabel="確認對帳">
            <OperationFields advance={advance} action="reconcile"/>
            <label>付款憑證編號<input name="reference" defaultValue={advance.payment_reference ?? ""} maxLength={200} required/></label>
            <label className={styles.check}><input type="checkbox" name="acknowledged" required/>已核對付款憑證及實際付款金額。</label>
          </AdvanceForm>
        </details> : null}
      </>}
    </section> : null}

    {canPay ? <section className={`admin-panel ${styles.panel}`}>
      <h2>登記已付款</h2>
      <p>{advance.payment_method === "transfer" ? "員工已簽名。請確認轉帳成功，再登記實際付款日期與交易憑證。" : "員工已簽名。請核對員工身分並交付現金，再登記實際付款日期。"}</p>
      <AdvanceForm action={updateAdvance} className={styles.operation} submitLabel="確認已付款">
        <OperationFields advance={advance} action="pay"/>
        <label>實際付款日期<input type="date" name="paidOn" defaultValue={today} min={signedOn} max={today} required/></label>
        <label>{advance.payment_method === "transfer" ? "交易憑證編號" : "付款憑證編號（選填）"}
          <input name="reference" maxLength={200} required={advance.payment_method === "transfer"}/>
        </label>
        <label className={styles.check}><input type="checkbox" name="acknowledged" required/>已確認款項實際交付。</label>
      </AdvanceForm>
    </section> : null}

    {advance.paid_at && !advance.cancelled_at && (advance.signed_at || advance.reconcile_at) ? <section className={`admin-panel ${styles.panel}`}>
      <h2>預支結算</h2>
      <dl className={styles.facts}>
        <div><dt>本期列入</dt><dd>{formatMoney(advance.settlement_amount_cents ?? advance.amount_cents)}</dd></div>
        <div><dt>另行處理</dt><dd>{formatMoney(advance.amount_cents - (advance.settlement_amount_cents ?? advance.amount_cents))}</dd></div>
        {advance.settlement_note ? <div><dt>處理方式</dt><dd>{advance.settlement_note}</dd></div> : null}
      </dl>
      {periodEditable ? <details>
        <summary>登記雙方約定的結算金額</summary>
        <p>預支超過本期應領或員工無可結算薪資時，可在確認約定後調整本期列入金額。剩餘款項由雙方另行處理。</p>
        <AdvanceForm action={resolveAdvance} className={styles.operation} submitLabel="儲存結算方式">
          <input type="hidden" name="advanceId" value={advance.id}/>
          <label>本期列入（元）<input type="number" name="applied" min="0" max={advance.amount_cents / 100} step="1"
            defaultValue={(advance.settlement_amount_cents ?? advance.amount_cents) / 100} required/></label>
          <label>約定內容及剩餘款項處理方式<textarea name="note" rows={3} minLength={5} maxLength={500} defaultValue={advance.settlement_note ?? ""} required/></label>
          <label className={styles.check}><input type="checkbox" name="acknowledged" required/>已與員工確認列入金額及剩餘款項的處理方式。</label>
        </AdvanceForm>
      </details> : null}
    </section> : null}

    {advance.cancelled_at ? <section className={`admin-panel ${styles.panel}`}>
      <h2>清單顯示</h2>
      {archive?.error ? <p role="alert">無法讀取封存狀態，請重新整理。</p>
        : <AdvanceForm action={setAdvanceArchived} className={styles.operation} submitLabel={archived ? "移回預支清單" : "從清單移除"}>
          <input type="hidden" name="advanceId" value={advance.id}/>
          <input type="hidden" name="archived" value={archived ? "no" : "yes"}/>
        </AdvanceForm>}
    </section> : null}

    {!advance.cancelled_at && (!advance.paid_at || periodEditable) ? <section className={`admin-panel ${styles.panel}`}>
      <details><summary>{advance.paid_at ? "更正付款登記" : "取消這筆預支"}</summary>
        <AdvanceForm action={updateAdvance} className={styles.operation} submitLabel={advance.paid_at ? "確認更正" : "取消這筆預支"}>
          <OperationFields advance={advance} action={advance.paid_at ? "reverse" : "cancel"}/>
          <label>{advance.paid_at ? "更正原因及憑證" : "取消原因"}<textarea name="reference" minLength={5} maxLength={500} rows={3} required/></label>
          {advance.paid_at ? <label className={styles.check}><input type="checkbox" name="acknowledged" required/>已核實原款未交付或已全額退回。更正後，原領據保留並標記作廢。</label> : null}
        </AdvanceForm>
      </details>
    </section> : null}
  </>;
}

function OperationFields({ advance, action }: {
  advance: Pick<PayrollAdvance, "id">; action: "pay" | "paper" | "reconcile" | "reverse" | "cancel";
}) {
  return <><input type="hidden" name="advanceId" value={advance.id}/><input type="hidden" name="action" value={action}/></>;
}
