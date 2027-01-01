"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { PayslipDocument } from "@/app/payslips/payslip-document";
import { formatMoney } from "@/lib/payroll-contract";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { payrollSignatureSchema, type PayrollSignature, type PayrollSigningEntry, type PayrollReceipt } from "@/lib/payroll-receipts";
import { loadSigningEntry, signPayrollReceipt } from "./signing-actions";
import { SignaturePad } from "./signature-pad";

type EmployeeChoice = { id: string; employeeNo: string; employeeName: string; signedAt: string | null };

function SignatureSession({ entry, onSigned, onClose }: {
  entry: PayrollSigningEntry; onSigned: (receipt: PayrollReceipt, status: "reviewed" | "locked") => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [signature, setSignature] = useState<PayrollSignature>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<PayrollReceipt | null>(entry.receipt);
  const canSign = acknowledged && payrollSignatureSchema.safeParse(signature).success;
  const snapshot = receipt?.snapshot ?? entry.snapshot;
  const zeroAfterAdvance = (snapshot.advance_cents ?? 0) > 0 && snapshot.net_cents === 0;

  useEffect(() => {
    const overflow = document.body.style.overflow;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => { document.body.style.overflow = overflow; focused?.focus({ preventScroll: true }); };
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSign || inFlight.current || receipt) return;
    inFlight.current = true;
    setError("");
    startTransition(async () => {
      try {
        const result = await signPayrollReceipt({ entryId: snapshot.entry_id, snapshotHash: entry.snapshot_hash,
          signature, acknowledged, idempotencyKey });
        if (result.ok) { setReceipt(result.data.receipt); onSigned(result.data.receipt, result.data.periodStatus); }
        else setError(result.message);
      } catch { setError("簽收結果尚未確認，請重試；簽名已保留，請勿重複交付薪資。"); }
      finally { inFlight.current = false; }
    });
  }

  return createPortal(<dialog ref={dialog} className="payroll-signing-dialog" aria-labelledby="receipt-session-title"
    onCancel={event => { event.preventDefault(); if (!inFlight.current) onClose(); }}>
    <div className="payroll-signing-session">
      <header className="signing-session-header"><div><span>薪資核對與領款確認</span><h2 id="receipt-session-title">{snapshot.employee_name} · {snapshot.period_month.slice(0, 7)}</h2></div>
        <button type="button" className="admin-button ghost" disabled={pending} onClick={onClose}>返回主管畫面</button></header>
      <PayslipDocument snapshot={snapshot} receipt={receipt}/>
      {receipt ? <section className="signing-complete" role="status"><strong>已完成領薪簽收，薪資條已發布</strong><p>簽收時間：{formatTaipeiDateTime(receipt.signed_at)}</p>
        <p>員工可登入自己的帳號查看薪資條與簽收副本。</p><button type="button" className="admin-button" onClick={onClose}>返回名單，繼續下一位</button></section>
        : <form className="signing-form" onSubmit={submit} aria-busy={pending}>
          <header><h3>員工簽名確認</h3><p>{zeroAfterAdvance ? "請核對姓名、薪資明細及本次發放金額，再於下方簽名。" : "請先核對姓名、薪資明細及實發金額，並確認已實際領取薪資，再於下方簽名。"}</p></header>
          <blockquote>{snapshot.acknowledgement_text}</blockquote>
          <div className="signature-pad-heading"><strong>本人簽名</strong><button type="button" disabled={pending || !signature.length} onClick={() => { setSignature([]); setError(""); }}>清除重簽</button></div>
          <SignaturePad value={signature} onChange={setSignature} disabled={pending}/>
          <label className="signing-acknowledgement"><input type="checkbox" checked={acknowledged} disabled={pending} onChange={event => setAcknowledged(event.target.checked)}/>
            <span>本人已核對上方薪資明細，{zeroAfterAdvance ? "本次發放金額為 " : "並已領取本次發放薪資 "}<strong>{formatMoney(snapshot.net_cents)}</strong>。</span></label>
          {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
          <p className="signing-submit-note">確認後會保存本張薪資條與簽名，並立即發布給此員工。</p>
          <button className="admin-button signing-submit" type="submit" disabled={!canSign || pending}>{pending ? "正在儲存簽收…" : zeroAfterAdvance ? "確認明細並簽收" : "確認領薪並簽收"}</button>
        </form>}
    </div>
  </dialog>, document.body);
}

export function PayrollSigningDesk({ employees, stale, initialStatus }: {
  employees: EmployeeChoice[]; stale: boolean; initialStatus: "reviewed" | "locked";
}) {
  const [choices, setChoices] = useState(employees);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [entry, setEntry] = useState<PayrollSigningEntry | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(initialStatus);
  const request = useRef(0);
  const signedCount = choices.filter(employee => employee.signedAt).length;

  async function select(id: string) {
    const token = ++request.current;
    setSelectedId(id); setEntry(null); setError(""); setLoading(true);
    try {
      const result = await loadSigningEntry(id);
      if (request.current !== token) return;
      if (result.ok) setEntry(result.data); else setError(result.message);
    } catch { if (request.current === token) setError("薪資條讀取失敗，請重新讀取。"); }
    finally { if (request.current === token) setLoading(false); }
  }

  return <>
    <section className="signing-progress" aria-label="領薪簽收進度"><div><strong>已簽收 {signedCount} / {choices.length} 人</strong><span>待簽收 {choices.length - signedCount} 人</span></div>
      <span className={`status-pill${status === "locked" ? " signed" : ""}`}>{status === "locked" ? "全員已簽收並發布" : "逐人簽收，逐人發布"}</span></section>
    {stale ? <div className="admin-form-error" role="alert">出勤資料已更新。請先返回薪資管理、退回草稿並重新試算與核對，再進行簽收。</div> : null}
    <div className="payroll-signing-desk"><section className="admin-panel signing-employee-picker"><h2>選擇簽收員工</h2><p>一次選擇一人，再交給員工核對與簽名。</p>
      <div role="radiogroup" aria-label="簽收員工">{choices.map(employee => <label key={employee.id} className={`signing-employee-choice${selectedId === employee.id ? " selected" : ""}`}>
        <input type="radio" name="signingEmployee" value={employee.id} checked={selectedId === employee.id} onChange={() => void select(employee.id)}/>
        <span><strong>{employee.employeeNo} · {employee.employeeName}</strong><small>{employee.signedAt ? `已簽收 · ${formatTaipeiDateTime(employee.signedAt)}` : "待簽收"}</small></span>
        <span className={`receipt-state${employee.signedAt ? " signed" : ""}`}>{employee.signedAt ? "已簽收" : "待簽收"}</span>
      </label>)}</div>
    </section><section className="signing-selected-entry" aria-busy={loading}>
      {loading ? <div className="admin-panel signing-empty" role="status">正在讀取薪資條…</div> : error ? <div className="admin-panel signing-empty" role="alert"><p>{error}</p><button className="admin-button" type="button" onClick={() => selectedId && void select(selectedId)}>重新讀取</button></div>
        : entry ? <>
          <PayslipDocument snapshot={entry.receipt?.snapshot ?? entry.snapshot} receipt={entry.receipt}/>
          {entry.receipt ? <div className="signing-complete"><strong>此員工已領薪簽收，薪資條已發布。</strong></div>
            : <div className="signing-handoff"><p>{(entry.snapshot.advance_cents ?? 0) > 0 && entry.snapshot.net_cents === 0
              ? "請核對選定員工身分，再交給員工本人核對零元發放明細並簽收。"
              : "請核對選定員工身分並交付薪資，再交給員工本人簽收。簽收畫面只顯示此員工的薪資條。"}</p>
              <button className="admin-button" type="button" disabled={stale || entry.stale || entry.period_status !== "reviewed"} onClick={() => setOpen(true)}>交給員工核對並簽收</button></div>}
        </> : <div className="admin-panel signing-empty"><h2>請先選擇一位員工</h2><p>選擇後顯示完整薪資條；簽收確認後才會發布給該員工。</p></div>}
    </section></div>
    {open && entry ? <SignatureSession key={`${entry.snapshot.entry_id}:${entry.snapshot_hash}`} entry={entry} onClose={() => setOpen(false)}
      onSigned={(receipt, nextStatus) => {
        setChoices(current => current.map(employee => employee.id === receipt.payroll_entry_id ? { ...employee, signedAt: receipt.signed_at } : employee));
        setEntry(current => current ? { ...current, receipt, period_status: nextStatus } : current);
        setStatus(nextStatus);
      }}/> : null}
  </>;
}
