"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { formatMoney } from "@/lib/payroll-contract";
import { advancePaymentLabel, taipeiCalendarDate, type PayrollAdvance } from "@/lib/payroll-advances";
import { payrollSignatureSchema, type PayrollSignature } from "@/lib/payroll-receipts";
import { SignaturePad } from "../signature-pad";
import { signAdvance } from "./actions";
import styles from "./advances.module.css";

type SignableAdvance = Pick<PayrollAdvance,
  "id" | "employee_no" | "employee_name" | "period_month" | "paid_at" | "payment_method" | "amount_cents"
  | "acknowledgement_text" | "prepayment_signature_required">;

export function AdvanceSigning({ advance }: { advance: SignableAdvance }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [pending, startTransition] = useTransition();
  const [signature, setSignature] = useState<PayrollSignature>([]);
  const [consents, setConsents] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const prepayment = advance.prepayment_signature_required;
  const canSign = consents && confirmed && payrollSignatureSchema.safeParse(signature).success;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSign || inFlight.current) return;
    inFlight.current = true;
    setError("");
    startTransition(async () => {
      try {
        const message = await signAdvance({ advanceId: advance.id, signature, acknowledged: true });
        if (message) setError(message);
        else dialog.current?.close();
      } catch {
        setError("連線中斷，簽名仍保留在畫面上。請重試確認簽名結果。");
      } finally {
        inFlight.current = false;
      }
    });
  }

  return <>
    <button type="button" className="admin-button primary" onClick={() => dialog.current?.showModal()}>{prepayment ? "交給員工簽名" : "交給員工補簽"}</button>
    <dialog ref={dialog} className="payroll-signing-dialog" aria-labelledby="advance-signing-title"
      onCancel={event => { if (inFlight.current) event.preventDefault(); }}
      onClose={() => { setSignature([]); setConsents(false); setConfirmed(false); setError(""); }}>
      <div className="payroll-signing-session">
        <header className="signing-session-header">
          <div><span>{prepayment ? "薪資預支確認" : "薪資預支補簽"}</span><h2 id="advance-signing-title">{advance.employee_no} · {advance.employee_name}</h2></div>
          <button type="button" className="admin-button ghost" disabled={pending} onClick={() => dialog.current?.close()}>返回主管畫面</button>
        </header>
        <form method="post" className="signing-form" onSubmit={submit} aria-busy={pending}>
          <h3>請核對預支款項</h3>
          <dl className={`${styles.facts} ${styles.signatureFacts}`}>
            <div><dt>金額</dt><dd><strong>{formatMoney(advance.amount_cents)}</strong></dd></div>
            <div><dt>薪資歸屬月份</dt><dd>{advance.period_month.slice(0, 7)}</dd></div>
            <div><dt>付款方式</dt><dd>{advancePaymentLabel(advance.payment_method)}</dd></div>
            {advance.paid_at ? <div><dt>付款日期</dt><dd>{taipeiCalendarDate(advance.paid_at)}</dd></div> : null}
          </dl>
          <blockquote>{advance.acknowledgement_text}</blockquote>
          <div className="signature-pad-heading">
            <strong>員工本人簽名</strong>
            <button type="button" disabled={pending || !signature.length} onClick={() => setSignature([])}>清除重簽</button>
          </div>
          <SignaturePad value={signature} onChange={setSignature} disabled={pending}/>
          <label className="signing-acknowledgement">
            <input type="checkbox" checked={confirmed} disabled={pending} onChange={event => setConfirmed(event.target.checked)}/>
            {prepayment ? "我已核對金額、付款方式和薪資歸屬月份，並同意依上述內容預支。" : "已核對上方內容，並已實際收到款項。"}
          </label>
          <label className="signing-acknowledgement">
            <input type="checkbox" checked={consents} disabled={pending} onChange={event => setConsents(event.target.checked)}/>
            我同意使用電子簽名。我也可以選擇紙本簽名。
          </label>
          {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
          <button className="admin-button primary signing-submit" disabled={!canSign || pending}>{pending ? "儲存簽名中…" : prepayment ? "確認預支並簽名" : "確認領款並補簽"}</button>
        </form>
      </div>
    </dialog>
  </>;
}
