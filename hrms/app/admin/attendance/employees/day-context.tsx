import { attendanceDisasterLabels, attendanceLeaveSummary, attendanceRequestPeriod, attendanceRequestStatusLabels,
  attendanceScheduleLabels, type EmployeeAttendanceContext } from "@/lib/employee-attendance-context";
import { holidayKindLabels } from "@/lib/holidays";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { shiftMinuteLabel } from "@/lib/schedules";

export function EmployeeAttendanceDayContext({ day }: { day: EmployeeAttendanceContext }) {
  return <div className="employee-day-context">
    <div className="employee-day-plan">
      <span className={`employee-day-badge ${day.schedule?.kind ?? "unassigned"}`}>{day.schedule
        ? day.schedule.kind === "work" ? day.schedule.shiftName ?? "上班" : attendanceScheduleLabels[day.schedule.kind]
        : "未排班"}</span>
      {day.schedule?.kind === "work" && day.schedule.segments.length ? <span>{day.schedule.segments.map(segment =>
        `${shiftMinuteLabel(segment.startMinute)}–${shiftMinuteLabel(segment.endMinute)}`).join(" ／ ")}</span> : null}
      {day.holiday ? <span className="employee-day-calendar">{holidayKindLabels[day.holiday.kind]} · {day.holiday.name}</span> : null}
      {day.disaster ? <span className="employee-day-badge disaster">{attendanceDisasterLabels[day.disaster.status]} · {day.disaster.name}</span> : null}
    </div>
    {day.requests.length ? <ul className="employee-day-reviews" aria-label="當日申請與主管審核">{day.requests.map(request => <li key={`${request.kind}:${request.id}`}>
      <div><strong>{request.label}</strong><span className={`employee-review-status ${request.status}`}>{attendanceRequestStatusLabels[request.status]}</span><span>{attendanceRequestPeriod(request)}</span></div>
      {request.decidedAt ? <small>{request.reviewer ?? "主管"} · {request.status === "withdrawn" ? "原審核" : "審核"} {formatTaipeiDateTime(request.decidedAt)}</small>
        : <small>{request.status === "withdrawn" ? "申請已撤回" : "尚待主管審核"}</small>}
    </li>)}</ul> : null}
  </div>;
}

export function EmployeeAttendanceLeaveSummary({ days }: { days: EmployeeAttendanceContext[] }) {
  const groups = attendanceLeaveSummary(days);
  return <section className="admin-panel employee-leave-summary" aria-label="本月休假與假別日期">
    <header><h2>本月休假與假別</h2><p>依已發布班表與已核准申請列出；請假天數包含當日部分時段。</p></header>
    {groups.length ? <div>{groups.map(group => <article key={group.label}><strong>{group.label}<span>{group.dates.length} 天</span></strong>
      <div>{group.dates.map(date => <a key={date} href={`#attendance-${date}`} aria-label={`${group.label} ${date}，查看當日明細`}>{date.slice(5).replace("-", "/")}</a>)}</div>
    </article>)}</div> : <p>本月沒有已發布的休假安排或已核准的請假。</p>}
  </section>;
}
