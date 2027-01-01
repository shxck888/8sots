import { AutomaticMealEvidence } from "@/app/attendance/automatic-meal-evidence";
import { ApprovedCorrectionEvidence } from "@/app/attendance/approved-correction-evidence";
import { attendanceDetailTimeline, hasApprovedCorrection } from "@/lib/approved-corrections";
import { getApprovedCorrections } from "@/lib/approved-corrections-server";
import { getAutomaticMealRecords } from "@/lib/automatic-meals-server";
import { getEmployeeAttendanceContext } from "@/lib/employee-attendance-context-server";
import { attendanceEmptyMessage, type EmployeeAttendanceContext } from "@/lib/employee-attendance-context";
import { EmployeeAttendanceDayContext, EmployeeAttendanceLeaveSummary } from "./day-context";
import type { AutomaticMealRecord } from "@/lib/automatic-meals";
import type { ApprovedCorrection } from "@/lib/approved-corrections";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { getAdminContext } from "@/lib/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMonthBounds, taipeiDateKey, formatTaipeiDateTime } from "@/lib/schedule-display";
import { punchActionLabels, punchActionSchema } from "@/lib/punch-flow";
import { punchEventLabels, punchSourceLabels, locationVerificationLabels } from "@/lib/punch-contract";
import type { PunchRecord } from "@/lib/punches";

export const dynamic = "force-dynamic";

const weekday = new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", weekday: "short" });

export default async function EmployeeAttendancePage({ searchParams }: {
  searchParams: Promise<{ employee?: string; month?: string }>;
}) {
  const admin = await getAdminContext("attendance.manage");
  if (!admin) redirect("/");
  const params = await searchParams;
  const today = taipeiDateKey();
  const month = typeof params.month === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(params.month)
    ? params.month : today.slice(0, 7);
  const { dateFrom, dateTo } = getMonthBounds(`${month}-01`);
  const supabase = await createSupabaseServerClient();
  // Include former employees so historical months remain accessible.
  const employeesResult = await supabase.from("employees").select("id, employee_no, full_name")
    .eq("tenant_id", admin.tenantId).order("employee_no");
  const employees = employeesResult.data ?? [];
  const selected = params.employee ? employees.find((employee) => employee.id === params.employee) : employees[0];
  const punches: PunchRecord[] = [];
  let failed = Boolean(employeesResult.error);
  if (selected) {
    // Page through the evidence rather than silently truncating a busy month.
    for (let offset = 0; ; offset += 500) {
      const result = await supabase.from("punch_records").select("*")
        .eq("tenant_id", admin.tenantId).eq("employee_id", selected.id)
        .gte("work_date", dateFrom).lte("work_date", dateTo).is("voided_at", null)
        .order("occurred_at").order("id").range(offset, offset + 499);
      if (result.error) { failed = true; break; }
      punches.push(...result.data);
      if (result.data.length < 500) break;
    }
  }
  let automaticMeals: AutomaticMealRecord[] = [], corrections: ApprovedCorrection[] = [], context: EmployeeAttendanceContext[] = [];
  if (selected) {
    try {
      [automaticMeals, corrections, context] = await Promise.all([
        getAutomaticMealRecords(admin.tenantId, dateFrom, dateTo, selected.id),
        getApprovedCorrections(admin.tenantId, selected.id, dateFrom, dateTo),
        getEmployeeAttendanceContext(admin.tenantId, selected.id, dateFrom, dateTo),
      ]);
    } catch { failed = true; }
  }
  const contextByDate = new Map(context.map(day => [day.date, day]));
  const grouped = new Map<string, PunchRecord[]>();
  for (const punch of punches) grouped.set(punch.work_date, [...(grouped.get(punch.work_date) ?? []), punch]);
  const recordedDates = new Set([...grouped.keys(), ...automaticMeals.map(record => record.work_date), ...corrections.map(record => record.work_date)]);
  const dates = Array.from({ length: Number(dateTo.slice(-2)) }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
  return <>
    <header className="admin-page-header"><div><span className="admin-eyebrow">EMPLOYEE ATTENDANCE</span><h1>個別員工打卡紀錄</h1><p>選擇員工與月份，同時查看每日班表、休假、主管審核與詳細打卡資訊。</p></div><Link className="admin-back-link" href="/admin/attendance">返回打卡紀錄</Link></header>
    <section className="admin-panel employee-attendance-filter">
      <form action="/admin/attendance/employees" key={`${selected?.id}-${month}`}>
        <label>員工<select name="employee" defaultValue={selected?.id ?? ""} required><option value="" disabled>請選擇員工</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employee_no} · {employee.full_name}</option>)}</select></label>
        <label>月份<input name="month" type="month" defaultValue={month} min="1000-01" max="9999-12" required /></label>
        <button className="admin-button" type="submit">查詢紀錄</button>
      </form>
    </section>
    {failed ? <div className="admin-form-error" role="alert">打卡、班表或審核資料讀取失敗，請重新查詢。</div> : !selected ? <div className="admin-empty"><CalendarDays size={28} /><strong>{employees.length ? "請選擇有效的員工" : "目前沒有員工資料"}</strong></div> : <>
      <section className="attendance-detail-stats"><article><small>查詢員工</small><strong>{selected.full_name}</strong><small>{selected.employee_no}</small></article><article><small>{month} 有打卡天數</small><strong>{recordedDates.size} 天</strong></article><article><small>打卡總筆數</small><strong>{punches.length + automaticMeals.length + corrections.length} 筆</strong><small>含 {corrections.length} 筆核准補卡、{automaticMeals.length} 筆系統自動紀錄</small></article></section>
      <EmployeeAttendanceLeaveSummary days={context}/>
      <section className="admin-panel attendance-detail-panel"><header><div><h2>{selected.full_name} · {month} 每日明細</h2><p>依工作日同步最新已發布班表、休假及主管審核結果；未排班與待審申請會分別標示。</p><small>顯示原始打卡、主管核准補卡與系統自動吃飯紀錄；同一打卡項目的補卡顯示最後核准版本。</small></div></header>
        <div className="employee-attendance-days">{dates.map((date) => {
          const records = grouped.get(date) ?? [];
          const dayContext = contextByDate.get(date);
          const timeline = attendanceDetailTimeline(records, automaticMeals.filter(item => item.work_date === date), corrections.filter(item => item.work_date === date));
          return <article className="employee-attendance-day" id={`attendance-${date}`} key={date}>
            <header><strong>{date.slice(5)} {weekday.format(new Date(`${date}T00:00:00+08:00`))}</strong><small>{timeline.length ? `${timeline.length} 筆紀錄` : date > today ? "尚未到日" : "無打卡紀錄"}</small></header>
            <div>{dayContext ? <EmployeeAttendanceDayContext day={dayContext}/> : null}{timeline.length ? timeline.map(item => {
              if (item.kind === "automatic") return <div className="employee-attendance-punch automatic-meal-evidence" key={item.record.id}><AutomaticMealEvidence record={item.record}/></div>;
              if (item.kind === "correction") return <div className="employee-attendance-punch approved-correction-evidence" key={`correction:${item.record.id}`}><ApprovedCorrectionEvidence record={item.record}/></div>;
              const record = item.record;
              const action = punchActionSchema.safeParse(record.punch_action);
              return <div className="employee-attendance-punch" key={record.id}>
                <span className={`attendance-event ${record.event_type}`}>{action.success ? punchActionLabels[action.data] : punchEventLabels[record.event_type]}</span>
                <div><strong>{formatTaipeiDateTime(record.occurred_at)}</strong>{hasApprovedCorrection(record, corrections) ? <small>原始打卡（已有核准補卡）</small> : null}</div>
                <small>{punchSourceLabels[record.source]} · {record.source === "qr" ? "授權機器驗證" : locationVerificationLabels[record.location_verification]}{record.source === "web_gps" && record.accuracy_m != null ? ` · GPS 誤差約 ${Math.round(Number(record.accuracy_m))} 公尺` : ""}</small>
              </div>;
            }) : <p className="employee-attendance-empty">{attendanceEmptyMessage(dayContext, date > today)}</p>}</div>
          </article>;
        })}</div>
      </section>
    </>}
  </>;
}
