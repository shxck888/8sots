"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { AttendanceEvidenceList } from "@/app/attendance/attendance-evidence-list";
import type { PayrollAttendanceEvidenceResult } from "@/lib/attendance-evidence";
import { loadPayrollAttendanceEvidence } from "./attendance-evidence-actions";

export function PayrollAttendanceEvidenceDialog({ entryId, dayId, date, employeeName }: {
  entryId: string; dayId: string; date: string; employeeName: string;
}) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<PayrollAttendanceEvidenceResult | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const request = useRef(0);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    return () => {
      request.current += 1;
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
    };
  }, [open]);

  async function load() {
    const token = ++request.current;
    setResult(null);
    try {
      const data = await loadPayrollAttendanceEvidence(entryId, dayId);
      if (request.current === token) setResult(data);
    } catch {
      if (request.current === token) setResult({ ok: false, message: "當日打卡與系統紀錄讀取失敗，請稍後再試。" });
    }
  }

  return <>
    <button type="button" ref={trigger} className="payroll-exception-day-link" aria-haspopup="dialog"
      aria-label={`查看 ${date} 當日出勤`} onClick={() => { setOpen(true); void load(); }}>查看當日出勤</button>
    {open ? createPortal(<dialog ref={dialog} className="payroll-exception-dialog payroll-attendance-dialog" aria-labelledby={titleId}
      onCancel={event => { event.stopPropagation(); setOpen(false); }}
      onClose={event => { event.stopPropagation(); setOpen(false); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) setOpen(false);
      }}>
      <header><div><h2 id={titleId}>當日打卡與系統紀錄</h2><p>{date} · {employeeName}</p></div>
        <button type="button" className="payroll-exception-close" aria-label="關閉當日出勤" onClick={() => setOpen(false)}><X size={20}/></button></header>
      <div className="payroll-exception-body" aria-busy={result === null}>
        {!result ? <p role="status">正在讀取當日紀錄…</p> : !result.ok ? <div role="alert"><p>{result.message}</p>
          <button type="button" className="admin-button" onClick={() => void load()}>重新讀取</button></div> : <>
          <p className="payroll-exception-note">含主管核准補卡；同一打卡項目的補卡顯示最後核准版本。</p>
          <AttendanceEvidenceList items={result.items}/>
        </>}
      </div>
    </dialog>, document.body) : null}
  </>;
}
