import { z } from "zod";
import { scheduledWorkMinutes } from "./schedule-display";

export const restDayStatuses = ["pending", "accepted", "declined", "cancelled"] as const;
export const restDayStatusLabels = {
  pending: "等員工確認",
  accepted: "員工已同意",
  declined: "員工未同意",
  cancelled: "已取消",
} as const;

export const restDayFeedback: Record<string, string> = {
  enabled: "休息日出勤已啟用。",
  invited: "邀請已處理，員工可在「我的班表」回覆。",
  accepted: "已同意當日出勤。",
  declined: "已回覆不同意出勤。",
  cancelled: "出勤安排已取消。",
  input: "請勾選要安排的日期。",
  weekdayShift: "平日班時段未設定完整，請先確認排班的平日班設定。",
  limit: "這筆出勤會超過每月加班 46 小時，請調整後再試。",
  setup: "請由具系統設定權限的主管確認適用程序並啟用。",
  account: "此員工須有啟用中的登入帳號才能確認出勤。",
  schedule: "請先把這天排為休息日並發布班表。",
  payroll: "該日所在薪資已核對或鎖定。請先處理薪資狀態。",
  history: "補登須有當時的同意依據及完整的打卡或核准補卡。",
  conflict: "該日已有其他請假或加班申請，請先核對。",
  evidence: "該日已有出勤證據，請先核對打卡及補卡紀錄。",
  expired: "這筆邀請已逾期，請聯絡主管核對。",
  save: "讀取或儲存失敗，請重新整理後再試。",
};

const date = z.iso.date();
const daySchema = z.object({
  date,
  kind: z.enum(["regular_off", "rest", "leave", "work", "unassigned"]),
  normal_minutes: z.number().int().nonnegative(),
  published_rest: z.boolean(),
});
export const fourWeekScheduleSchema = z.object({
  start: date,
  end: date,
  employees: z.array(z.object({
    id: z.uuid(), name: z.string(), number: z.string(), eligible: z.boolean(),
    applies_full_cycle: z.boolean(), days: z.array(daySchema),
  })),
  overtime: z.array(z.object({
    id: z.uuid(), employee_id: z.uuid(), date, status: z.enum(restDayStatuses),
    start_minute: z.number(), end_minute: z.number(), break_minutes: z.number(),
    actual_minutes: z.number().nullable(), month_minutes: z.number().nullable(),
  })),
});
export type FourWeekSchedule = z.infer<typeof fourWeekScheduleSchema>;

export function shiftScheduleDate(value: string, days: number): string {
  const result = new Date(`${value}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function getFourWeekCycleStart(anchor: string, date: string): string {
  const elapsedDays = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${anchor}T00:00:00Z`)) / 86_400_000;
  return shiftScheduleDate(anchor, Math.floor(elapsedDays / 28) * 28);
}

export function restDayWeekdayPlan(
  shiftCode: string,
  segments: { start_minute: number; end_minute: number }[],
) {
  if (segments.length === 0) return null;
  const start = Math.min(...segments.map(segment => segment.start_minute));
  const end = Math.max(...segments.map(segment => segment.end_minute));
  const segmentMinutes = segments.reduce((sum, segment) => sum + segment.end_minute - segment.start_minute, 0);
  const workMinutes = scheduledWorkMinutes(shiftCode, segmentMinutes);
  if (start < 0 || end > 1440 || workMinutes < 1 || workMinutes > 720 || workMinutes > end - start) return null;
  return { start_minute: start, end_minute: end, break_minutes: end - start - workMinutes };
}

export function displayRestDayTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function displayWorkMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)} 小時 ${minutes % 60} 分`;
}
