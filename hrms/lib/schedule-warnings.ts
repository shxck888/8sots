import { holidayKindLabels, type HolidayKind } from "./holidays";
import { displayWorkMinutes, shiftScheduleDate, type FourWeekSchedule } from "./four-week-schedule";

export type ScheduleWarningLevel = "warn" | "info";

export type ScheduleWarning = {
  level: ScheduleWarningLevel;
  code: string;
  message: string;
};

export type ScheduleWarningEmployee = {
  id: string;
  full_name: string;
  employee_no: string;
};

export type ScheduleWarningHoliday = {
  holiday_date: string;
  name: string;
  kind: HolidayKind;
};

export type ScheduleWarningAssignment = {
  employee_id: string;
  work_date: string;
  shift_id: string | null;
  leave_code?: string | null;
};

export type ScheduleWarningInput = {
  weekDates: string[];
  employees: ScheduleWarningEmployee[];
  holidays: ScheduleWarningHoliday[];
  assignments: ScheduleWarningAssignment[];
};

function shortDate(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${Number(month)}/${Number(day)}`;
}

/** Totals are reminders even while the remaining weeks are still being arranged. */
export function computeFourWeekScheduleWarnings(cycle: FourWeekSchedule): ScheduleWarning[] {
  const warnings: ScheduleWarning[] = [];
  const firstHalfEnd = shiftScheduleDate(cycle.start, 13);
  for (const employee of cycle.employees) {
    if (!employee.eligible) continue;
    const prefix = `${employee.name}（${cycle.start} 至 ${cycle.end}）`;
    const minutes = employee.days.reduce((sum, day) => sum + day.normal_minutes, 0);
    const longDays = employee.days.filter(day => day.normal_minutes > 600);
    if (longDays.length || minutes > 9600) {
      warnings.push({ level: "warn", code: `four_week_hours:${cycle.start}:${employee.id}`,
        message: `${prefix}：${longDays.length ? `${longDays.map(day => shortDate(day.date)).join("、")} 正常工時超過每日 10 小時；` : ""}四週排定 ${displayWorkMinutes(minutes)}${minutes > 9600 ? "，超過 160 小時" : ""}。此為提醒，仍可發布班表。` });
    }
    if (!employee.applies_full_cycle) continue;
    const regular = employee.days.filter(day => day.kind === "regular_off");
    const first = regular.filter(day => day.date <= firstHalfEnd).length;
    const second = regular.length - first;
    const rest = employee.days.filter(day => day.kind === "rest").length;
    if (first < 2 || second < 2 || rest < 4) {
      warnings.push({ level: "warn", code: `four_week_rest:${cycle.start}:${employee.id}`,
        message: `${prefix}：前兩週例假 ${first}/2 天、後兩週例假 ${second}/2 天、休息日 ${rest}/4 天，排休尚待補足。此為提醒，仍可發布班表。` });
    }
  }
  return warnings;
}

/**
 * Advisory pre-publish integrity checks for a weekly schedule. All findings are
 * advisory. Default weekday/holiday shifts are enforced while editing; warnings
 * surface remaining coverage concerns before the manager locks the week.
 */
export function computeScheduleWarnings(input: ScheduleWarningInput): ScheduleWarning[] {
  const { weekDates, employees, holidays, assignments } = input;
  const warnings: ScheduleWarning[] = [];
  const weekSet = new Set(weekDates);

  const scheduled = assignments.filter((a) => a.shift_id && !a.leave_code && weekSet.has(a.work_date));

  if (employees.length > 0 && scheduled.length === 0) {
    warnings.push({
      level: "warn",
      code: "empty_week",
      message: "本週尚未安排任何班別。",
    });
  }

  // Active employees with no assignment anywhere in the week.
  const assignedEmployeeIds = new Set(scheduled.map((a) => a.employee_id));
  const unassigned = employees.filter((e) => !assignedEmployeeIds.has(e.id));
  if (scheduled.length > 0 && unassigned.length > 0) {
    const names = unassigned.map((e) => e.full_name).join("、");
    warnings.push({
      level: "warn",
      code: "employee_no_shift",
      message: `整週未排任何班的員工：${names}。請確認休假日已明確選擇「休息日（休假）」，其餘未排班日仍待安排。`,
    });
  }

  // Holiday / make-up workday coverage mismatches within the week.
  const scheduledByDate = new Map<string, number>();
  for (const a of scheduled) {
    scheduledByDate.set(a.work_date, (scheduledByDate.get(a.work_date) ?? 0) + 1);
  }
  for (const holiday of holidays) {
    if (!weekSet.has(holiday.holiday_date)) continue;
    const count = scheduledByDate.get(holiday.holiday_date) ?? 0;
    const label = holidayKindLabels[holiday.kind];
    if (holiday.kind === "makeup_workday") {
      if (count === 0) {
        warnings.push({
          level: "info",
          code: "makeup_workday_unscheduled",
          message: `${shortDate(holiday.holiday_date)} 為${label}（${holiday.name}），目前尚未排班。`,
        });
      }
    } else if (holiday.kind === "company" && count > 0) {
      warnings.push({
        level: "info",
        code: "holiday_scheduled",
        message: `${shortDate(holiday.holiday_date)} 為${label}（${holiday.name}），仍有 ${count} 位員工排班，請確認。`,
      });
    }
  }

  return warnings;
}
