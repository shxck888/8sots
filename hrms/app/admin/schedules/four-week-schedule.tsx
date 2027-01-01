import Link from "next/link";
import { displayRestDayTime, displayWorkMinutes, restDayFeedback, restDayStatusLabels, shiftScheduleDate, type FourWeekSchedule } from "@/lib/four-week-schedule";
import { decideRestDayOvertime, enableRestDayOvertime, inviteRestDayOvertime } from "./rest-day-actions";
import styles from "./rest-days.module.css";

const weekdayLabel = new Intl.DateTimeFormat("zh-TW", { weekday: "short", timeZone: "UTC" });

function RestDayInviteForm({ employeeId, week, cycle, dates, backfill = false }: {
  employeeId: string;
  week: string;
  cycle: string;
  dates: string[];
  backfill?: boolean;
}) {
  return <form action={inviteRestDayOvertime} className={styles.invite}>
    <input type="hidden" name="employeeId" value={employeeId}/>
    <input type="hidden" name="week" value={week}/>
    <input type="hidden" name="cycle" value={cycle}/>
    <fieldset>
      <legend>{backfill ? "選擇補登日期" : "選擇休息日"}</legend>
      <div className={styles.dateOptions}>{dates.map(day => <div className={styles.dateOption} key={day}>
        <label className={styles.dateLabel}>
          <input type="checkbox" value={day} name="date"/>
          {day.slice(5).replace("-", "/")} {weekdayLabel.format(new Date(`${day}T00:00:00Z`))}
        </label>
        {backfill ? <label className={styles.consentNote}>
          {day.slice(5).replace("-", "/")} 當時同意的依據
          <input name={`priorConsent:${day}`} maxLength={200} placeholder="例如：當日確認紀錄編號"/>
        </label> : null}
      </div>)}</div>
    </fieldset>
    <button className={`admin-button ${backfill ? "secondary" : "primary"}`}>
      {backfill ? "送出補登確認" : "邀請平日班"}
    </button>
  </form>;
}

export function FourWeekSchedulePanel({ data, cycleStart, week, today, firstInviteDate, enabled, canEnable, feedback }: {
  data: FourWeekSchedule;
  cycleStart: string;
  week: string;
  today: string;
  firstInviteDate: string;
  enabled: boolean;
  canEnable: boolean;
  feedback?: string;
}) {
  const firstHalfEnd = shiftScheduleDate(data.start, 13);
  const previous = shiftScheduleDate(data.start, -28);
  const next = shiftScheduleDate(data.start, 28);
  const success = ["enabled","invited","cancelled"].includes(feedback ?? "");
  return <section className={`admin-panel ${styles.panel}`} id="four-week-rest" aria-labelledby="four-week-rest-title">
    <header className={styles.header}>
      <div><h2 id="four-week-rest-title">四週排休總覽</h2><p>{data.start} 至 {data.end}</p></div>
      <nav className={styles.actions} aria-label="四週週期">
        {previous >= cycleStart ? <Link href={`?week=${week}&cycle=${previous}#four-week-rest`}>上一期</Link> : null}
        <Link href={`?week=${week}&cycle=${next}#four-week-rest`}>下一期</Link>
      </nav>
    </header>
    {typeof feedback === "string" ? <p className={success ? "admin-success" : "admin-form-error"} role={success ? "status" : "alert"}>
      {Object.hasOwn(restDayFeedback, feedback) ? restDayFeedback[feedback] : restDayFeedback.save}
    </p> : null}
    {!enabled ? <div className={styles.setup}>
      <p>休息日出勤尚待啟用。完成四週變形工時與延長工時的工會或勞資會議同意程序後，即可送出出勤邀請。</p>
      {canEnable ? <form className={styles.actions} action={enableRestDayOvertime}>
        <input type="hidden" name="week" value={week}/><input type="hidden" name="cycle" value={data.start}/>
        <label><input type="checkbox" name="confirmed" value="yes" required/> 已完成適用程序</label>
        <button className="admin-button secondary">啟用休息日出勤</button>
      </form> : null}
    </div> : null}
    <div className={styles.tableWrap}><table className="admin-table">
      <thead><tr><th>員工</th><th>例假 · 前兩週／後兩週</th><th>休息日</th><th>自願出勤</th><th>安排日期</th></tr></thead>
      <tbody>{data.employees.map(employee => {
        const regular = employee.days.filter(day => day.kind === "regular_off").map(day => day.date);
        const rest = employee.days.filter(day => day.kind === "rest").map(day => day.date);
        const overtime = data.overtime.filter(item => item.employee_id === employee.id);
        const accepted = overtime.filter(item => item.status === "accepted");
        const pending = overtime.filter(item => item.status === "pending");
        const openDates = employee.days.filter(day => day.kind === "rest" && day.published_rest
          && !accepted.some(item => item.date === day.date) && !pending.some(item => item.date === day.date)).map(day => day.date);
        const inviteDates = openDates.filter(day => day >= firstInviteDate);
        const pastDates = openDates.filter(day => day < firstInviteDate);
        const first = regular.filter(day => day <= firstHalfEnd).length;
        const second = regular.length - first;
        const target = employee.eligible && employee.applies_full_cycle;
        const normalMinutes = employee.days.reduce((sum, day) => sum + day.normal_minutes, 0);
        const normalExceeded = normalMinutes > 9600 || employee.days.some(day => day.normal_minutes > 600);
        return <tr key={employee.id}>
          <th scope="row">{employee.name}<small> {employee.number}</small>
            {!target ? <small className={styles.line}>{employee.eligible ? "本期任職未滿四週" : "依員工適用工時制度核對"}</small> : null}</th>
          <td><strong>{first}{target ? "/2" : ""} ／ {second}{target ? "/2" : ""}</strong>
            {target && (first < 2 || second < 2) ? <small className={styles.warning}>例假待補</small> : null}</td>
          <td><strong>{rest.length}{target ? "/4" : " 天"}</strong>
            {target && rest.length < 4 ? <small className={styles.warning}>還缺 {4 - rest.length} 天</small> : null}</td>
          <td><strong>已同意 {accepted.length} 天</strong>
            {pending.length ? <small className={styles.line}>待確認 {pending.length} 天</small> : null}
            <small className={styles.line}>未安排出勤 {openDates.length} 天</small></td>
          <td><details className={styles.details}>
            <summary>查看與安排</summary>
            <p>例假 {regular.map(day => day.slice(5)).join("、") || "尚未排定"}</p>
            <p>休息日 {rest.map(day => day.slice(5)).join("、") || "尚未排定"}</p>
            <p className={target && normalExceeded ? styles.warning : undefined}>排定正常工時 {displayWorkMinutes(normalMinutes)}
              {target && normalExceeded ? "，請檢查每日 10 小時及四週 160 小時上限。" : ""}</p>
            {overtime.length ? <ul className={styles.records}>{overtime.map(item => <li key={item.id}>
              <div><strong>{item.date} · {restDayStatusLabels[item.status]}</strong>
                <small className={styles.line}>{displayRestDayTime(item.start_minute)}–{displayRestDayTime(item.end_minute)} · 休息 {item.break_minutes} 分</small>
                {item.status === "accepted" ? <small className={styles.line}>
                  {item.actual_minutes != null ? `實際 ${displayWorkMinutes(item.actual_minutes)}` : item.date < today ? "待核對打卡" : "待出勤"}
                  {item.month_minutes != null ? ` · 當月加班已認列及已同意合計 ${displayWorkMinutes(item.month_minutes)}` : ""}
                </small> : null}
                {(item.actual_minutes ?? 0) > 720 || (item.month_minutes ?? 0) > 2760 ? <small className={styles.warning}>超過工時上限，請核對</small> : null}
              </div>
              {(item.status === "pending" || item.status === "accepted") && item.actual_minutes == null ? <form action={decideRestDayOvertime}>
                <input type="hidden" name="id" value={item.id}/><input type="hidden" name="decision" value="cancelled"/>
                <input type="hidden" name="week" value={week}/><input type="hidden" name="cycle" value={data.start}/>
                <button className="admin-button secondary">取消安排</button>
              </form> : null}
            </li>)}</ul> : null}
            {enabled && inviteDates.length ? <RestDayInviteForm employeeId={employee.id} week={week} cycle={data.start} dates={inviteDates}/> : null}
            {enabled && pastDates.length ? <details className={styles.backfill}>
              <summary>補登已過日期</summary>
              <RestDayInviteForm employeeId={employee.id} week={week} cycle={data.start} dates={pastDates} backfill/>
            </details> : null}
          </details></td>
        </tr>;
      })}</tbody>
    </table></div>
  </section>;
}
