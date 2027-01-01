import { z } from "zod";
import { fullDayLeaveDate } from "@/lib/work-request-contract";
import { formatTaipeiDateTime } from "@/lib/schedule-display";

export const employeeAttendanceContextSchema = z.array(z.object({
  date: z.iso.date(),
  schedule: z.object({ kind: z.enum(["work", "day_off", "store_closed"]), shiftName: z.string().nullable(),
    segments: z.array(z.object({ startMinute: z.number().int(), endMinute: z.number().int() })) }).nullable(),
  holiday: z.object({ name: z.string(), kind: z.enum(["national", "company", "makeup_workday"]) }).nullable(),
  disaster: z.object({ name: z.string(), status: z.enum(["worked", "scheduled_off", "stopped_unpaid", "annual_leave", "store_annual_leave"]) }).nullable(),
  requests: z.array(z.object({ id: z.uuid(), kind: z.enum(["leave", "overtime", "correction"]), label: z.string(),
    status: z.enum(["pending", "approved", "rejected", "withdrawn"]), startsAt: z.string(), endsAt: z.string(),
    timezone: z.string(), decidedAt: z.string().nullable(), reviewer: z.string().nullable() })),
}));
export type EmployeeAttendanceContext = z.infer<typeof employeeAttendanceContextSchema>[number];
export type AttendanceDayRequest = EmployeeAttendanceContext["requests"][number];
export const attendanceRequestStatusLabels = { pending: "待審核", approved: "已核准", rejected: "已拒絕", withdrawn: "已撤回" } as const;
export const attendanceScheduleLabels = { work: "上班", day_off: "休息日（休假）", store_closed: "例假（店休）" } as const;
export const attendanceDisasterLabels = { worked: "天災出勤", scheduled_off: "天災當日原排休", stopped_unpaid: "天災停班未出勤", annual_leave: "天災當日使用特休", store_annual_leave: "店內年假" } as const;

export function attendanceRequestPeriod(request: AttendanceDayRequest) {
  if (request.kind === "correction") return formatTaipeiDateTime(request.startsAt);
  if (request.kind === "leave" && fullDayLeaveDate(request.startsAt, request.endsAt, request.timezone)) return "整日";
  return `${formatTaipeiDateTime(request.startsAt)} 至 ${formatTaipeiDateTime(request.endsAt)}`;
}

export function attendanceEmptyMessage(day: EmployeeAttendanceContext | undefined, future: boolean) {
  if (future) return "尚未到日，依班表與已核准假別安排。";
  if (!day) return "班表與審核資料暫時無法取得，當日沒有打卡或核准補卡紀錄。";
  if (day.disaster?.status === "stopped_unpaid") return "已登記天災停班未出勤，當日沒有打卡或核准補卡紀錄。";
  const leaves = [...new Set(day.requests.filter(item => item.kind === "leave" && item.status === "approved").map(item => item.label))];
  if (leaves.length) return `當日有已核准${leaves.join("、")}，請依核准時段核對；目前沒有打卡或核准補卡紀錄。`;
  if (day.schedule?.kind === "store_closed") return "班表為例假（店休），當日沒有打卡或核准補卡紀錄。";
  if (day.schedule?.kind === "day_off") return "班表為休息日（休假），當日沒有打卡或核准補卡紀錄。";
  if (day.schedule?.kind === "work") return "當日已排班，目前沒有打卡或核准補卡紀錄。";
  return "當日未排班，也沒有打卡或核准補卡紀錄。";
}

export function attendanceLeaveSummary(days: EmployeeAttendanceContext[]) {
  const groups = new Map<string, Set<string>>();
  for (const day of days) {
    const labels = new Set<string>();
    if (day.schedule?.kind === "store_closed" || day.schedule?.kind === "day_off") labels.add(attendanceScheduleLabels[day.schedule.kind]);
    for (const request of day.requests) if (request.kind === "leave" && request.status === "approved") labels.add(request.label);
    if (day.disaster?.status === "stopped_unpaid") labels.add(attendanceDisasterLabels.stopped_unpaid);
    for (const label of labels) {
      if (!groups.has(label)) groups.set(label, new Set());
      groups.get(label)!.add(day.date);
    }
  }
  return [...groups].map(([label, dates]) => ({ label, dates: [...dates].sort() }));
}
