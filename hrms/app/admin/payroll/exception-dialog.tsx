"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { formatHoursMinutes } from "@/lib/duration-display";
import type { PayrollExceptionsResult } from "@/lib/payroll-exceptions";
import { loadPayrollExceptions } from "./exception-actions";
import { PayrollAttendanceEvidenceDialog } from "./attendance-evidence-dialog";

export function PayrollExceptionDialog({ entryId, employeeName, count, periodLabel }: {
  entryId: string; employeeName: string; count: number; periodLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<PayrollExceptionsResult | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const request = useRef(0);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => {
      document.body.style.overflow = previousOverflow;
      request.current += 1;
      trigger.current?.focus();
    };
  }, [open]);

  async function load() {
    const token = ++request.current;
    setResult(null);
    try {
      const data = await loadPayrollExceptions(entryId);
      if (request.current === token) setResult(data);
    } catch {
      if (request.current === token) setResult({ ok: false, message: "例外明細讀取失敗，請稍後再試。" });
    }
  }

  if (count === 0) return <span>例外 0 項</span>;
  const mismatch = result?.ok && (result.count !== result.days.reduce((sum, day) => sum + day.items.length, 0)
    || result.days.some(day => day.expectedCount !== day.items.length));

  return <>
    <button type="button" className="payroll-exception-trigger" ref={trigger} aria-haspopup="dialog"
      aria-label={`查看 ${employeeName} 的例外 ${count} 項`} onClick={() => { setOpen(true); void load(); }}>例外 {count} 項</button>
    {open ? createPortal(<dialog className="payroll-exception-dialog" ref={dialog} aria-labelledby={titleId}
      onCancel={() => setOpen(false)} onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setOpen(false);
      } }}>
      <header><div><h2 id={titleId}>{employeeName} · 出勤例外</h2><p>{periodLabel} · 試算時共 {count} 項</p></div>
        <button type="button" className="payroll-exception-close" aria-label="關閉例外明細" onClick={() => setOpen(false)}><X size={20}/></button></header>
      <div className="payroll-exception-body" aria-busy={result === null}>
        {!result ? <p role="status">正在讀取例外明細…</p> : !result.ok ? <div role="alert"><p>{result.message}</p><button type="button" className="admin-button" onClick={() => void load()}>重新讀取</button></div> : <>
          <p className="payroll-exception-note">以下為本次薪資試算採用的出勤紀錄。</p>
          {mismatch ? <p className="payroll-exception-notice">部分例外明細已變動或無法取得，項目數可能與試算時不同。草稿可在確認出勤後重新試算；已鎖定薪資仍以原快照為準。</p> : null}
          {!result.days.length ? <p>目前沒有可列出的例外明細。</p> : result.days.map(day => <section className="payroll-exception-day" key={day.id}>
            <h3>{day.date}</h3><span className="payroll-exception-day-count">試算時 {day.expectedCount} 項</span>
            {day.items.length ? <ul>{day.items.map(item => <li key={item.id}><strong>{item.label}　{item.minutes === null ? "需人工確認" : formatHoursMinutes(item.minutes)}</strong>{item.message ? <p>{item.message}</p> : null}</li>)}</ul> : <p className="payroll-exception-unavailable">這一天的例外明細目前無法取得。</p>}
            {day.canViewAttendance ? <PayrollAttendanceEvidenceDialog entryId={entryId} dayId={day.id} date={day.date} employeeName={employeeName}/> : null}
          </section>)}
        </>}
      </div>
    </dialog>, document.body) : null}
  </>;
}
