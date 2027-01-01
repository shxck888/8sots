"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatHoursMinutes } from "@/lib/duration-display";
import { formatMoney } from "@/lib/payroll-contract";
import { disasterStatuses, disasterUnavailableReason, disasterAnnualLeaveUnavailableReason, disasterStoreLeaveUnavailableReason, type DisasterEmployee, type DisasterStatus } from "@/lib/natural-disaster";
import { saveDisasterDay } from "./actions";

export function DisasterForm({ workDate, employees, initialName, initialNote }: {
  workDate: string; employees: DisasterEmployee[]; initialName: string; initialNote: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(employees);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [name, setName] = useState(initialName);
  const [note, setNote] = useState(initialNote);
  const [message, setMessage] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  useEffect(() => { setRows(employees); }, [employees]);
  const total = rows.filter(row => row.status === "stopped_unpaid" && !disasterUnavailableReason(row)).reduce((sum, row) => sum + row.dailyAmountCents, 0);
  const stopped = rows.filter(row => row.status === "stopped_unpaid").length;

  return <form className="disaster-form" onSubmit={event => {
    event.preventDefault(); setMessage(null);
    startTransition(async () => {
      try {
        const result = await saveDisasterDay({ workDate, name, note, employees: rows.map(row => ({ employeeId: row.employeeId, status: row.status, annualLeaveConfirmed: row.status === "annual_leave" ? row.annualLeaveManaged || confirmed[row.employeeId] === true : undefined })) });
        setMessage(result);
        if (result.ok) router.refresh();
      } catch { setMessage({ ok: false, message: "連線失敗，請稍後重試；原有設定仍保留。" }); }
    });
  }}>
    <div className="disaster-fields"><label>天災名稱<input value={name} onChange={event => setName(event.target.value)} maxLength={80} required disabled={pending}/></label><label>備註／處理依據<input value={note} onChange={event => setNote(event.target.value)} minLength={5} maxLength={500} placeholder="例如：依公司天災停班約定，當日未出勤工資不計發" required disabled={pending}/></label></div>
    <div className="disaster-bulk"><button type="button" className="admin-button" disabled={pending} onClick={() => setRows(rows.map((row): DisasterEmployee => row.annualLeaveManaged || ["annual_leave", "store_annual_leave"].includes(row.status) || disasterUnavailableReason(row) ? row : { ...row, status: "stopped_unpaid" }))}>符合條件者全部設為停班未出勤</button><button type="button" className="admin-button ghost" disabled={pending} onClick={() => setRows(rows.map((row): DisasterEmployee => row.hasAttendance ? { ...row, status: "worked" } : row))}>有打卡者設為照常出勤</button><button type="button" className="admin-button ghost" disabled={pending} onClick={() => setRows(rows.map((row): DisasterEmployee => ({ ...row, status: "unchanged" })))}>全部維持原設定</button></div>
    <div className="admin-table-wrap"><table className="admin-table disaster-table"><thead><tr><th>員工</th><th>當日原有資料</th><th>天災當日處理</th><th>當日不計發工資</th></tr></thead><tbody>{rows.map(row => {
      const reason = disasterUnavailableReason(row);
      const storeReason = disasterStoreLeaveUnavailableReason(row);
      const annualReason = disasterAnnualLeaveUnavailableReason(row);
      return <tr key={row.employeeId}><td><strong>{row.name}</strong><br/><code>{row.employeeNo}</code></td><td><span>{row.hasAttendance ? "已有出勤紀錄" : row.expectedToWork ? "原有排班，尚無出勤" : "原排休／店休或未排班"}</span>{row.hasLeave ? <small>已有核准請假</small> : null}{row.nationalHoliday ? <small>國定假日</small> : null}<small>{row.payBasis === "monthly" ? `月薪 ${formatMoney(row.monthlySalaryCents ?? 0)}` : row.payBasis === "hourly" ? "時薪制，依實際出勤計薪" : "尚未設定薪資"}</small></td><td><select aria-label={`${row.employeeNo} ${row.name} 當日處理`} value={row.status} disabled={pending} onChange={event => setRows(rows.map(item => item.employeeId === row.employeeId ? { ...item, status: event.target.value as DisasterStatus } : item))}>{Object.entries(disasterStatuses).map(([value, label]) => <option key={value} value={value} disabled={(value === "stopped_unpaid" && Boolean(reason)) || (value === "scheduled_off" && row.expectedToWork) || (value === "annual_leave" && Boolean(annualReason)) || (value === "store_annual_leave" && Boolean(storeReason))}>{label}</option>)}</select>{row.status === "store_annual_leave" ? <small>當日照常給薪；不扣法定特休，不設額度。</small> : row.status === "annual_leave" ? <><small>特休可用 {formatHoursMinutes(row.annualLeaveAvailableMinutes)}{row.annualLeaveManaged ? "（本日已扣抵）" : ""}；本日扣抵 {formatHoursMinutes(row.annualLeaveManaged ? row.annualLeaveUsedMinutes : row.annualLeaveDayMinutes)}</small>{annualReason ? <small>{annualReason}</small> : null}{row.annualLeaveManaged ? <small>已確認員工自願使用特休；重複儲存不重複扣抵。</small> : <label className="disaster-annual-confirm"><input type="checkbox" checked={confirmed[row.employeeId] ?? false} onChange={event => setConfirmed({ ...confirmed, [row.employeeId]: event.target.checked })} disabled={pending} required/>已確認此員工自願使用特休</label>}</> : <>{reason ? <small>{reason}</small> : null}{row.canManageAnnualLeave ? <small>特休可用 {formatHoursMinutes(row.annualLeaveAvailableMinutes)}{annualReason && !reason ? `；${annualReason}` : ""}</small> : <small>使用特休需有請假審核權限</small>}</>}</td><td><strong>{row.status === "stopped_unpaid" && !reason ? formatMoney(row.dailyAmountCents) : "—"}</strong><small>{row.status === "stopped_unpaid" && !reason ? row.payBasis === "monthly" ? "月薪 ÷ 30，計至分" : "時薪按實際出勤，未出勤時數不計發" : row.status === "store_annual_leave" ? "店內年假工資照給" : row.status === "annual_leave" ? "特休工資照給，扣抵特休餘額" : "維持原計薪"}</small></td></tr>;
    })}</tbody></table></div>
    <div className="disaster-summary"><div><strong>停班未出勤 {stopped} 人・特休 {rows.filter(row => row.status === "annual_leave").length} 人・店內年假 {rows.filter(row => row.status === "store_annual_leave").length} 人</strong><small>月薪當日工資不計發合計</small></div><strong>{formatMoney(total)}</strong></div>
    {message ? <p className={message.ok ? "admin-success" : "admin-form-error"} role={message.ok ? "status" : "alert"}>{message.message}</p> : null}
    <div className="disaster-submit"><p>儲存後重新計算當日出勤與未鎖定薪資草稿，保留原始打卡、歷次設定及已鎖定薪資。</p><button className="admin-button primary" type="submit" disabled={pending || !rows.length}>{pending ? "儲存並重新計算中…" : "儲存天災停班並更新試算"}</button></div>
  </form>;
}
