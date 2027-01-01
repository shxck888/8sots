import { advancePaymentLabel, taipeiCalendarDate } from "@/lib/payroll-advances";
import { formatMoney } from "@/lib/payroll-contract";
import { payrollSignatureSchema } from "@/lib/payroll-receipts";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { SignaturePreview } from "../signature-preview";
import styles from "./advances.module.css";

export type AdvanceReceiptRecord = {
  id: string;
  employee_no: string;
  employee_name: string;
  tenant_name: string;
  period_month: string;
  amount_cents: number;
  payment_method: string;
  prepayment_signature_required: boolean;
  paid_at: string | null;
  signed_at: string | null;
  signature_method: string | null;
  signature: unknown;
  acknowledgement_text: string | null;
  settlement_amount_cents?: number | null;
  cancelled_at: string | null;
};

export function AdvanceReceipt({ advance, forPaperSigning = false }: {
  advance: AdvanceReceiptRecord;
  forPaperSigning?: boolean;
}) {
  const signsBeforePayment = advance.prepayment_signature_required;
  const paperForm = forPaperSigning && !advance.signed_at && !advance.cancelled_at
    && (signsBeforePayment || Boolean(advance.paid_at));
  const legacyReceipt = !signsBeforePayment && (advance.signed_at || paperForm);
  const title = !advance.paid_at ? "薪資預支確認單" : legacyReceipt ? "薪資預支領據" : "薪資預支付款紀錄";
  const paymentMethod = advancePaymentLabel(advance.payment_method);
  const signature = advance.signature_method === "electronic" ? payrollSignatureSchema.safeParse(advance.signature) : null;

  return <article className={`payslip-sheet ${styles.receipt}`}>
    {advance.cancelled_at ? <div className="payroll-receipt-void" role="note">
      <strong>{advance.paid_at ? "此筆預支已更正作廢" : "此筆預支已取消"}</strong>
      <p>{advance.paid_at ? "作廢時間" : "取消時間"} {formatTaipeiDateTime(advance.cancelled_at)}</p>
    </div> : null}
    <header>
      <div><small>{advance.tenant_name}</small><h2>{title}</h2></div>
      <div><small>員工</small><strong>{advance.employee_no} · {advance.employee_name}</strong></div>
    </header>
    <section className="payslip-period">
      <span>薪資歸屬月份 {advance.period_month.slice(0, 7)}</span>
      {advance.paid_at ? <span>付款日期 {taipeiCalendarDate(advance.paid_at)}</span> : null}
    </section>
    <section className="payslip-totals">
      <div><span>付款方式</span><strong>{paymentMethod}</strong></div>
      <div className="net"><span>預支金額</span><strong>{formatMoney(advance.amount_cents)}</strong></div>
    </section>
    {advance.signed_at ? <section className="payslip-receipt">
      <h3>{signsBeforePayment ? (!advance.paid_at && !advance.cancelled_at ? "已簽名・待付款" : "預支簽名確認")
        : advance.signature_method === "paper" ? "已紙本簽收" : "已電子簽收"}</h3>
      {advance.acknowledgement_text ? <p>{advance.acknowledgement_text}</p> : null}
      {signature?.success ? <SignaturePreview signature={signature.data}/> : null}
      {signature && !signature.success ? <p role="alert">電子簽名讀取失敗，請聯絡薪資管理人員。</p> : null}
      {advance.signature_method === "paper" ? <p>簽名見紙本原件。</p> : null}
      <small>{signsBeforePayment ? "簽名登記時間" : "簽收登錄時間"} {formatTaipeiDateTime(advance.signed_at)}</small>
    </section> : paperForm ? <section className="payslip-receipt">
      <h3>{signsBeforePayment ? "員工確認" : "員工簽收"}</h3>
      {advance.acknowledgement_text ? <p>{advance.acknowledgement_text}</p> : null}
      <div className={styles.paperFields}>
        <span>員工本人簽名</span><span>{signsBeforePayment ? "簽名日期" : "簽收日期"}</span>
      </div>
    </section> : advance.paid_at && !advance.cancelled_at ? <section className="payslip-receipt">
      <h3>已付款・待補簽</h3>
    </section> : null}
    {!advance.cancelled_at && advance.settlement_amount_cents != null && advance.settlement_amount_cents < advance.amount_cents ? <section className="payslip-receipt">
      <h3>另行約定的結算金額</h3>
      <p>本期列入 {formatMoney(advance.settlement_amount_cents)}，另行處理 {formatMoney(advance.amount_cents - advance.settlement_amount_cents)}。</p>
    </section> : null}
    <footer>預支編號 {advance.id}</footer>
  </article>;
}
