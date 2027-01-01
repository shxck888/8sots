import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Info, Plus, Save } from "lucide-react";
import { z } from "zod";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin";
import {
  assignmentFieldName,
  ANNUAL_LEAVE_VALUE,
  STORE_ANNUAL_LEAVE_VALUE,
  buildWeekDates,
  DAY_OFF_VALUE,
  getWeekStart,
  HOLIDAY_SHIFT_CODE,
  isMonday,
  selectableShiftCodesForDate,
  shiftMinuteLabel,
  STORE_CLOSED_VALUE,
  toIsoDate,
  WEEKDAY_SHIFT_CODE,
  OCTOBER_WEEKDAY_SHIFT_CODE,
  isLunchShiftCode,
  weekdayShiftCodeForDate,
} from "@/lib/schedules";
import { computeFourWeekScheduleWarnings, computeScheduleWarnings, type ScheduleWarning } from "@/lib/schedule-warnings";
import type { HolidayKind } from "@/lib/holidays";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createScheduleDraft, publishSchedule, saveScheduleDraft } from "./actions";
import { PublishButton } from "./publish-button";
import { fourWeekScheduleSchema, getFourWeekCycleStart, restDayWeekdayPlan, shiftScheduleDate } from "@/lib/four-week-schedule";
import { taipeiDateKey } from "@/lib/schedule-display";
import { FourWeekSchedulePanel } from "./four-week-schedule";

function ScheduleWarnings({ warnings }: { warnings: ScheduleWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <section aria-label="發布前提醒" className="schedule-warnings">
      {warnings.map((warning) => (
        <div className={`schedule-warning ${warning.level}`} key={warning.code + warning.message}>
          {warning.level === "warn" ? <AlertTriangle size={16} /> : <Info size={16} />}
          <span>{warning.message}</span>
        </div>
      ))}
    </section>
  );
}

export const dynamic = "force-dynamic";

const errorMessages: Record<string, string> = {
  period: "排班週期格式不正確。",
  permission: "你沒有維護排班的權限。",
  locked: "這份班表已發布並鎖定，請建立新版草稿。",
  missing: "員工、班別或班表版本不存在，請重新整理。",
  assignment: "排班內容格式不正確，請重新選擇。",
  save: "排班儲存失敗，請稍後再試。",
  leaveWorkday: "特休及店內年假需安排在上班日；例假或店休日請先確認是否開店並指定班別。",
  leavePermission: "發布特休或店內年假，需要排班、申請審核及出勤管理權限。",
  leaveConflict: "該日已有其他請假申請或打卡、補卡紀錄，請先到申請審核或出勤紀錄核對處理。",
  annualBalance: "特休餘額不足，請調整假別或先核對員工特休台帳；班表尚未發布。",
  annualPolicy: "尚未設定特休制度或啟用假別，請先完成員工特休設定。",
  leavePayroll: "本週已有已核對或鎖定薪資，不能變更班表假別；請先核對薪資狀態。",
  leavePay: "所選有薪假的給薪比例須為 100%，請先核對假別給薪設定。",
  restDayAccepted: "本週已有員工同意於休息日出勤，請先核對出勤安排再調整該日班表。",
  fourWeekHours: "四週內有員工超過每日 10 小時或四週 160 小時的正常工時上限。",
  fourWeekRegular: "有員工在這個兩週區間內未排滿 2 天例假，請查看四週排休總覽。",
  fourWeekRest: "有員工在這一期未排滿 4 天例假與 4 天休息日，請查看四週排休總覽。",
};

function moveWeek(weekStart: string, days: number): string {
  const date = new Date(`${weekStart}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

function dateLabel(date: string): string {
  return new Intl.DateTimeFormat("zh-TW", {
    month: "numeric", day: "numeric", weekday: "short", timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00.000Z`));
}

export default async function SchedulesPage({ searchParams }: {
  searchParams: Promise<{
    week?: string; cycle?: string; rest?: string; draft?: string; saved?: string; published?: string; error?: string;
  }>;
}) {
  const params = await searchParams;
  const admin = await getAdminContext("schedule.manage");
  if (!admin) redirect("/");

  const weekStart = getWeekStart(params.week);
  const weekDates = buildWeekDates(weekStart);
  const weekEnd = weekDates[6];
  const supabase = await createSupabaseServerClient();

  const [employeesResult, shiftsResult, segmentsResult, versionsResult, holidaysResult, fourWeekSettings] = await Promise.all([
    supabase.from("employees").select("id, employee_no, full_name")
      .eq("tenant_id", admin.tenantId).eq("status", "active").order("employee_no"),
    supabase.from("shifts").select("id, code, name")
      .eq("tenant_id", admin.tenantId).eq("status", "active").order("code"),
    supabase.from("shift_segments").select("shift_id, segment_order, start_minute, end_minute")
      .eq("tenant_id", admin.tenantId).order("segment_order"),
    supabase.from("schedule_versions").select("id, version, status, published_at")
      .eq("tenant_id", admin.tenantId).eq("period_start", weekStart).eq("period_end", weekEnd)
      .order("version", { ascending: false }),
    supabase.from("holiday_calendar_entries").select("holiday_date, name, kind")
      .eq("tenant_id", admin.tenantId).gte("holiday_date", weekStart).lte("holiday_date", weekEnd),
    supabase.from("four_week_schedule_settings").select("cycle_start,overtime_enabled_at").eq("tenant_id", admin.tenantId).maybeSingle(),
  ]);

  const employees = employeesResult.data ?? [];
  const shifts = shiftsResult.data ?? [];
  const segments = segmentsResult.data ?? [];
  const versions = versionsResult.data ?? [];
  const holidays = (holidaysResult.data ?? []).map((entry) => ({
    holiday_date: entry.holiday_date,
    name: entry.name,
    kind: entry.kind as HolidayKind,
  }));
  const holidayKindByDate = new Map(holidays.map((entry) => [entry.holiday_date, entry.kind]));
  const draft = versions.find((version) => version.status === "draft") ?? null;
  const published = versions.find((version) => version.status === "published") ?? null;
  const selectedVersion = draft ?? published;

  const cycleDate = z.iso.date().safeParse(params.cycle);
  const settings = fourWeekSettings.data;
  const now = new Date();
  const today = taipeiDateKey(now);
  const weekdayCode = weekdayShiftCodeForDate(today);
  const weekdayShift = shifts.find(shift => shift.code === weekdayCode);
  const weekdayPlan = weekdayShift && restDayWeekdayPlan(weekdayCode, segments.filter(segment => segment.shift_id === weekdayShift.id));
  const firstInviteDate = weekdayPlan && now.getTime() < Date.parse(`${today}T00:00:00+08:00`) + weekdayPlan.start_minute * 60_000
    ? today : shiftScheduleDate(today, 1);
  const displayedDate = params.week ? weekStart : today;
  const cycleAnchor = cycleDate.success ? cycleDate.data
    : settings && displayedDate < settings.cycle_start && weekEnd >= settings.cycle_start ? weekEnd : displayedDate;
  const [assignmentsResult, fourWeekResult] = await Promise.all([
    selectedVersion ? supabase.from("schedule_assignments").select("employee_id, work_date, shift_id, is_day_off, is_store_closed, leave_code")
      .eq("tenant_id", admin.tenantId).eq("schedule_version_id", selectedVersion.id) : { data: [], error: null },
    settings && cycleAnchor >= settings.cycle_start ? supabase.rpc("get_four_week_schedule", {
      p_tenant_id: admin.tenantId, p_date: cycleAnchor, ...(draft ? { p_candidate: draft.id } : {}),
    }) : { data: null, error: null },
  ]);
  const fourWeek = fourWeekScheduleSchema.safeParse(fourWeekResult.data);
  // Check the draft's affected cycles, independently of the overview's navigation.
  const warningCycles = draft && settings?.overtime_enabled_at && weekEnd >= settings.cycle_start
    ? [...new Set([weekStart < settings.cycle_start ? settings.cycle_start : weekStart, weekEnd].map(date =>
      getFourWeekCycleStart(settings.cycle_start, date)))]
    : [];
  const warningResults = await Promise.all(warningCycles.map(start =>
    fourWeek.success && fourWeek.data.start === start ? fourWeekResult : supabase.rpc("get_four_week_schedule", {
      p_tenant_id: admin.tenantId, p_date: start, p_candidate: draft!.id,
    })));
  const fourWeekWarnings = warningResults.flatMap((result, index) => {
    const cycle = fourWeekScheduleSchema.safeParse(result.data);
    return cycle.success ? computeFourWeekScheduleWarnings(cycle.data) : [{ level: "info" as const,
      code: `four_week_unavailable:${warningCycles[index]}`, message: "四週工時與排休提醒暫時無法讀取，仍可發布班表，請另行核對。" }];
  });
  const assignmentRows = assignmentsResult.data ?? [];
  const assignmentMap = new Map(
    assignmentRows.map((item) => [`${item.employee_id}:${item.work_date}`, item.leave_code === "ANNUAL" ? ANNUAL_LEAVE_VALUE : item.leave_code === "STORE_ANNUAL" ? STORE_ANNUAL_LEAVE_VALUE : item.is_store_closed ? STORE_CLOSED_VALUE : item.is_day_off ? DAY_OFF_VALUE : item.shift_id]),
  );
  const scheduleWarnings = [...computeScheduleWarnings({
    weekDates, employees, holidays, assignments: assignmentRows,
  }), ...fourWeekWarnings];
  const shiftLabels = new Map(shifts.map((shift) => {
    const shiftSegments = segments.filter((segment) => segment.shift_id === shift.id);
    const parts = shiftSegments
      .map((segment) => `${shiftMinuteLabel(segment.start_minute)}–${shiftMinuteLabel(segment.end_minute)}`);
    const lunch = isLunchShiftCode(shift.code) && shiftSegments.length === 2
      ? ` · 午休 ${shiftMinuteLabel(shiftSegments[0].end_minute)}–${shiftMinuteLabel(shiftSegments[1].start_minute)}`
      : "";
    return [shift.id, `${shift.name} · ${parts.join("、")}${lunch}${shift.code === OCTOBER_WEEKDAY_SHIFT_CODE ? " · 16:30–17:00 吃飯，17:00 開工" : ""}`];
  }));
  const defaultShifts = new Map(shifts
    .filter((shift) => isLunchShiftCode(shift.code) || shift.code === HOLIDAY_SHIFT_CODE)
    .map((shift) => [shift.code, shift]));
  const loadError = employeesResult.error || shiftsResult.error || segmentsResult.error
    || versionsResult.error || assignmentsResult.error;

  return (
    <>
      <header className="admin-page-header schedule-header">
        <div><span className="admin-eyebrow">SCHEDULE</span><h1>週排班</h1><p>建立草稿、安排每日班別，確認後再發布。</p></div>
        <div className="schedule-week-nav">
          <Link aria-label="上一週" href={`/admin/schedules?week=${moveWeek(weekStart, -7)}`}><ChevronLeft size={17} /></Link>
          <strong>{weekStart.replaceAll("-", "/")} — {weekEnd.replaceAll("-", "/")}</strong>
          <Link aria-label="下一週" href={`/admin/schedules?week=${moveWeek(weekStart, 7)}`}><ChevronRight size={17} /></Link>
        </div>
      </header>

      {params.draft ? <div className="admin-success">排班草稿已建立，預設班別已自動套用。</div> : null}
      {params.saved ? <div className="admin-success">排班草稿已儲存。</div> : null}
      {params.published ? <div className="admin-success">班表已發布並鎖定。</div> : null}
      {params.error ? <div className="admin-form-error schedule-message">{errorMessages[params.error] ?? errorMessages.save}</div> : null}

      <section className="schedule-summary">
        <article><span><CalendarDays size={18} /></span><div><small>目前版本</small><strong>{selectedVersion ? `V${selectedVersion.version}` : "尚未建立"}</strong></div></article>
        <article><div><small>狀態</small><strong className={`schedule-status ${selectedVersion?.status ?? "empty"}`}>{selectedVersion?.status === "draft" ? "草稿" : selectedVersion?.status === "published" ? "已發布" : "未排班"}</strong></div></article>
        <article><div><small>在職員工</small><strong>{employees.length} 位</strong></div></article>
        <article><div><small>已指定班次</small><strong>{assignmentRows.filter((item) => item.shift_id && !item.leave_code).length} 格</strong></div></article>
      </section>

      {settings && fourWeek.success ? <FourWeekSchedulePanel data={fourWeek.data} cycleStart={settings.cycle_start}
        week={weekStart} today={today} firstInviteDate={firstInviteDate} enabled={Boolean(settings.overtime_enabled_at)}
        canEnable={admin.permissions.settings} feedback={params.rest}/>
        : fourWeekSettings.error || fourWeekResult.error || (settings && cycleAnchor >= settings.cycle_start)
          ? <p className="admin-form-error" role="alert">四週排休總覽讀取失敗，請重新整理。</p> : null}

      {loadError ? (
        <section className="admin-panel admin-empty"><strong>排班資料讀取失敗</strong><p>請確認最新 database migration 已完成。</p></section>
      ) : !defaultShifts.has(WEEKDAY_SHIFT_CODE) || !defaultShifts.has(HOLIDAY_SHIFT_CODE) || (weekEnd >= "2026-10-01" && !defaultShifts.has(OCTOBER_WEEKDAY_SHIFT_CODE)) ? (
        <section className="admin-panel admin-empty"><strong>預設班別尚未完整建立</strong><p>請先建立平日班與假日班。</p></section>
      ) : employees.length === 0 ? (
        <section className="admin-panel admin-empty"><strong>沒有可排班的在職員工</strong><p>請先在員工管理建立在職員工。</p></section>
      ) : !draft && !published ? (
        <section className="admin-panel schedule-empty">
          <CalendarDays size={34} /><strong>本週尚未建立排班</strong>
          <p>週一預設例假（店休），其他日期套用平日班或假日班；可逐日調整。</p>
          <form action={createScheduleDraft}>
            <input name="periodStart" type="hidden" value={weekStart} />
            <input name="periodEnd" type="hidden" value={weekEnd} />
            <button className="admin-button primary" type="submit"><Plus size={16} /> 建立本週草稿</button>
          </form>
        </section>
      ) : !draft && published ? (
        <section className="admin-panel schedule-panel">
          <div className="schedule-toolbar">
            <div>
              <strong>已發布班表 V{published.version}</strong>
              <span>此版本為唯讀；需要調整時請建立新版草稿，舊版會保留至新版發布。</span>
            </div>
            <form action={createScheduleDraft}>
              <input name="periodStart" type="hidden" value={weekStart} />
              <input name="periodEnd" type="hidden" value={weekEnd} />
              <button className="admin-button primary" type="submit"><Plus size={16} /> 建立新版草稿</button>
            </form>
          </div>
          <div className="schedule-grid-wrap">
            <table className="schedule-grid schedule-grid-readonly">
              <thead><tr><th>員工</th>{weekDates.map((date) => <th key={date}>{dateLabel(date)}</th>)}</tr></thead>
              <tbody>{employees.map((employee) => (
                <tr key={employee.id}>
                  <th><strong>{employee.full_name}</strong><small>{employee.employee_no}</small></th>
                  {weekDates.map((date) => {
                    const selection = assignmentMap.get(`${employee.id}:${date}`);
                    return (
                      <td key={date}>
                        <div className={selection === STORE_CLOSED_VALUE ? "schedule-readonly-closed" : selection === DAY_OFF_VALUE ? "schedule-readonly-off" : selection ? "schedule-readonly-shift" : "schedule-readonly-empty"}>
                          {selection === ANNUAL_LEAVE_VALUE ? "特休" : selection === STORE_ANNUAL_LEAVE_VALUE ? "店內年假" : selection === STORE_CLOSED_VALUE ? "例假（店休）" : selection === DAY_OFF_VALUE ? "休息日（休假）" : selection ? shiftLabels.get(selection) ?? "班別資料不存在" : "未排班"}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      ) : (
        <>
          <form action={saveScheduleDraft} className="admin-panel schedule-panel">
            <input name="scheduleVersionId" type="hidden" value={draft!.id} />
            <input name="weekStart" type="hidden" value={weekStart} />
            <div className="schedule-toolbar">
              <div><strong>草稿 V{draft!.version}</strong><span>週一預設例假（店休）；如有開店，可選平日班或假日班。週二至週五遇連假或補休，也可改選假日班。</span></div>
              <button className="admin-button primary" type="submit"><Save size={16} /> 儲存草稿</button>
            </div>
            <div className="schedule-grid-wrap">
              <table className="schedule-grid">
                <thead><tr><th>員工</th>{weekDates.map((date) => <th key={date}>{dateLabel(date)}</th>)}</tr></thead>
                <tbody>{employees.map((employee) => (
                  <tr key={employee.id}>
                    <th><strong>{employee.full_name}</strong><small>{employee.employee_no}</small></th>
                    {weekDates.map((date) => {
                      const selectableShifts = selectableShiftCodesForDate(date, holidayKindByDate.get(date))
                        .flatMap((code) => { const shift = defaultShifts.get(code); return shift ? [shift] : []; });
                      const monday = isMonday(date);
                      const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
                      return (
                        <td key={date}>
                          <select
                            aria-label={`${employee.full_name} ${date} 安排`}
                            defaultValue={assignmentMap.get(`${employee.id}:${date}`) ?? ""}
                            name={assignmentFieldName(employee.id, date)}
                          >
                            {monday ? <option value={STORE_CLOSED_VALUE}>例假（店休）</option> : null}
                            {selectableShifts.map((shift) => <option key={shift.id} value={shift.id}>{shiftLabels.get(shift.id)}</option>)}
                            <option value={DAY_OFF_VALUE}>休息日（休假）</option>
                            <option value={ANNUAL_LEAVE_VALUE}>特休（扣特休額度）</option>
                            <option value={STORE_ANNUAL_LEAVE_VALUE}>店內年假（不扣特休）</option>
                            <option value="">未排班</option>
                            {weekday >= 2 && weekday <= 5 ? <option value={STORE_CLOSED_VALUE}>例假（店休）</option> : null}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </form>
          <ScheduleWarnings warnings={scheduleWarnings} />
          <div className="schedule-publish-bar">
            <div><strong>發布本週班表</strong><span>{assignmentMap.size === 0 ? "請先安排並儲存草稿。" : "請先儲存草稿。發布後本版本不可直接修改。"}</span><span>發布即確認所選假別：特休扣抵員工特休餘額；店內年假全薪、不扣特休。請先與員工確認特休日期。</span></div>
            <form action={publishSchedule}>
              <input name="scheduleVersionId" type="hidden" value={draft!.id} />
              <input name="weekStart" type="hidden" value={weekStart} />
              <PublishButton disabled={assignmentMap.size === 0} warningCount={scheduleWarnings.length} />
            </form>
          </div>
        </>
      )}
    </>
  );
}
