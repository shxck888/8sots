import type { PayrollReceipt, PayslipSnapshot } from "@/lib/payroll-receipts";
import { formatMoney } from "@/lib/payroll-contract";
import { sortPayrollItems } from "@/lib/payroll-item-display";
import { formatHoursMinutes } from "@/lib/duration-display";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { SignaturePreview } from "./signature-preview";

export function PayslipDocument({ snapshot, receipt, voidReason }: {
  snapshot: PayslipSnapshot; receipt?: PayrollReceipt | null; voidReason?: string | null;
}) {
  const advanceCents = snapshot.advance_cents ?? 0;
  return <article className="payslip-sheet signing-payslip">
    {voidReason ? <div className="payroll-receipt-void" role="note"><strong>此簽收版本已作廢</strong><p>{voidReason}</p><p>以下保留原簽收內容，請以重新核對及簽收後的版本為準。</p></div> : null}
    <header><div><small>{snapshot.tenant_name}</small><h2>{snapshot.period_month.slice(0, 7)} 薪資條</h2></div><div><small>員工</small><strong>{snapshot.employee_no} · {snapshot.employee_name}</strong></div></header>
    <section className="payslip-period"><span>結算期間 {snapshot.period_start} 至 {snapshot.period_end}</span><span>發薪日 {snapshot.pay_date ?? "—"}</span></section>
    <table><thead><tr><th>項目</th><th>類型</th><th>金額</th></tr></thead><tbody>{sortPayrollItems(snapshot.items).map(item => <tr key={item.id}>
      <td>{item.name}{item.note ? <small>{item.note}</small> : null}</td><td>{item.source === "salary_advance" ? "先前給付" : item.kind === "earning" ? "加項" : "扣項"}</td>
      <td>{item.kind === "deduction" ? "−" : "+"}{formatMoney(item.amount_cents)}</td>
    </tr>)}</tbody></table>
    <section className="payslip-totals">
      <div><span>應發</span><strong>{formatMoney(snapshot.gross_cents)}</strong></div>
      <div><span>扣款</span><strong>{formatMoney(snapshot.deduction_cents - advanceCents)}</strong></div>
      {advanceCents > 0 ? <>
        <div><span>本期應領</span><strong>{formatMoney(snapshot.net_cents + advanceCents)}</strong></div>
        <div><span>已領預支</span><strong>{formatMoney(advanceCents)}</strong></div>
      </> : null}
      <div className="net"><span>{advanceCents > 0 ? "本次發放" : "實發"}</span><strong>{formatMoney(snapshot.net_cents)}</strong></div>
    </section>
    <p className="payslip-attendance">本期出勤 {formatHoursMinutes(snapshot.actual_minutes)}</p>
    {snapshot.disaster_unissued_cents > 0 && !snapshot.items.some(item => item.source === "natural_disaster") ? <p className="payroll-disaster-note">天災停班未出勤工資不計發 {formatMoney(snapshot.disaster_unissued_cents)}，已從本薪計算排除。</p> : null}
    {receipt ? <section className="payslip-receipt"><h3>{voidReason ? "原領薪簽收紀錄" : "領薪簽收完成"}</h3>
      <p>{receipt.acknowledgement_text}</p><SignaturePreview signature={receipt.signature}/>
      <small>簽收時間：{formatTaipeiDateTime(receipt.signed_at)}</small>
    </section> : null}
  </article>;
}
