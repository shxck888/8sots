"use client";

import { useRef, useState, type ReactNode } from "react";
import { formatMoney } from "@/lib/payroll-contract";
import { sortPayrollItems } from "@/lib/payroll-item-display";
import { formatHoursMinutes } from "@/lib/duration-display";
import type { PayrollAdjustmentResult, PayrollAdjustmentSnapshot, PayrollEntryDisplay } from "@/lib/payroll-adjustments";
import { addAdjustment, loadAdjustmentEntry, removeAdjustment } from "./adjustment-actions";
import { PayrollAdjustmentForm } from "./adjustment-form";
import { PayrollExceptionDialog } from "./exception-dialog";

function PayrollEntryCard({ entry, editable, periodLabel, onUpdate }: {
  entry: PayrollEntryDisplay; editable: boolean; periodLabel: string;
  onUpdate: (snapshot: PayrollAdjustmentSnapshot) => void;
}) {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error: boolean; reload: boolean } | null>(null);

  async function run(action: () => Promise<PayrollAdjustmentResult>, message: string): Promise<boolean> {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await action();
      if (result.ok) {
        onUpdate(result.snapshot);
        setFeedback({ message, error: false, reload: false });
        return true;
      }
      setFeedback({ message: result.message, error: true, reload: result.saved === true });
      return result.saved === true;
    } catch {
      setFeedback({ message: "連線中斷，請重新讀取此員工明細確認結果；表單內容已保留。", error: true, reload: true });
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function removeItem(itemId: string, formData: FormData) {
    if (inFlight.current) return;
    setDeletingItemId(itemId);
    setFeedback(null);
    try {
      await run(() => removeAdjustment(formData), "調整已刪除，金額已更新。");
    } finally {
      setDeletingItemId(null);
    }
  }

  const disabled = busy || feedback?.reload === true;
  const advanceCents = entry.items.reduce((total, item) => item.source === "salary_advance" ? total + item.amount_cents : total, 0);
  return <article aria-label={`${entry.employeeNo} · ${entry.employeeName}`} aria-busy={busy}>
    <div><strong>{entry.employeeNo} · {entry.employeeName}</strong>
      <dl className="payroll-entry-totals" aria-label="薪資金額">
        <div><dt>應發</dt><dd>{formatMoney(entry.gross_cents)}</dd></div>
        <div><dt>扣款</dt><dd>{formatMoney(entry.deduction_cents - advanceCents)}</dd></div>
        {advanceCents > 0 ? <>
          <div><dt>本期應領</dt><dd>{formatMoney(entry.net_cents + advanceCents)}</dd></div>
          <div><dt>已領預支</dt><dd>{formatMoney(advanceCents)}</dd></div>
        </> : null}
        <div className="net"><dt>{advanceCents > 0 ? "本次發放" : "實發"}</dt><dd>{formatMoney(entry.net_cents)}</dd></div>
      </dl>
      <small>出勤 {formatHoursMinutes(entry.actualMinutes)} · 核准加班費 {formatMoney(entry.approvedOvertimeCents)} · <PayrollExceptionDialog entryId={entry.id} employeeName={entry.employeeName} count={entry.exceptionCount} periodLabel={periodLabel}/></small>
      {entry.missingHourlyAttendance ? <small className="payroll-warning">時薪制本期沒有已計算出勤日；完成核對前請確認確實未排班，或先補正並重算出勤。</small> : null}
      {entry.disasterUnissuedCents > 0 && !entry.items.some(item => item.source === "natural_disaster") ? <small className="payroll-disaster-note">天災停班未出勤工資不計發 {formatMoney(entry.disasterUnissuedCents)}，已從本薪計算排除。</small> : null}
      {entry.partialPeriod ? <small className="payroll-warning">本期含到職、離職或薪資異動，需人工確認比例。</small> : null}
      {entry.restDayWarnings.map(warning => <small className="payroll-warning" key={warning}>{warning}</small>)}
      {entry.blockers.map(blocker => <small className="payroll-warning" key={blocker}>阻擋核對：{blocker}</small>)}
    </div>
    <div className="payroll-item-stack">
      <ul>{sortPayrollItems(entry.items).map(item => <li key={item.id} data-deleting={deletingItemId === item.id || undefined} aria-busy={deletingItemId === item.id}>
        <div className="payroll-item-label">
          {editable && item.source === "manual" ? <form onSubmit={event => {
            event.preventDefault();
            void removeItem(item.id, new FormData(event.currentTarget));
          }}>
            <input type="hidden" name="itemId" value={item.id}/><button aria-label={`${deletingItemId === item.id ? "正在刪除" : "刪除"} ${item.name}`} disabled={disabled}>{deletingItemId === item.id ? "刪除中…" : "刪"}</button>
          </form> : null}
          <span>{item.name}{item.note ? <small>{item.note}</small> : null}</span>
        </div>
        <strong>{item.kind === "deduction" ? "−" : "+"}{formatMoney(item.amount_cents)}</strong>
      </li>)}</ul>
      {deletingItemId ? <p className="payroll-adjustment-feedback" role="status">正在刪除調整，請稍候…</p> : null}
      {editable ? <PayrollAdjustmentForm entryId={entry.id} idempotencyKey={entry.idempotencyKey}
        dailyWageCents={entry.dailyWageCents} payBasis={entry.payBasis} disabled={disabled}
        submit={formData => run(() => addAdjustment(formData), "調整已新增，金額已更新。")}/> : null}
      {feedback ? <p className={`payroll-adjustment-feedback${feedback.error ? " error" : ""}`} role={feedback.error ? "alert" : "status"}>
        {feedback.message}
        {feedback.error ? <button type="button" disabled={busy} onClick={() => void run(() => loadAdjustmentEntry(entry.id), "已重新讀取此員工薪資明細。")}>重新讀取</button> : null}
      </p> : null}
    </div>
  </article>;
}

export function PayrollEntries({ entries, editable, periodLabel, attendanceRefreshRequired, showTotal, children }: {
  entries: PayrollEntryDisplay[]; editable: boolean; periodLabel: string;
  attendanceRefreshRequired: boolean; showTotal: boolean; children?: ReactNode;
}) {
  const [updates, setUpdates] = useState<Record<string, PayrollAdjustmentSnapshot>>({});
  const currentEntries = entries.map(entry => ({ ...entry, ...updates[entry.id] }));
  const netPayTotal = currentEntries.reduce((sum, entry) => sum + entry.net_cents, 0);
  return <>
    <div className="payroll-entry-list">{currentEntries.map(entry => <PayrollEntryCard key={entry.id} entry={entry}
      editable={editable} periodLabel={periodLabel}
      onUpdate={snapshot => setUpdates(current => ({ ...current, [snapshot.id]: snapshot }))}/>)}</div>
    {children}
    {showTotal ? <footer className="payroll-net-total" aria-label="本期實發薪資合計"><div><span>實發薪資合計</span><small>本期 {entries.length} 位員工 · {attendanceRefreshRequired ? "出勤已更新，待重新試算" : "依目前試算結果加總"}</small></div><strong>{formatMoney(netPayTotal)}</strong></footer> : null}
  </>;
}
