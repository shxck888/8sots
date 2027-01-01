import { z } from "zod";

export const disasterStatuses = {
  unchanged: "維持原設定",
  stopped_unpaid: "天災停班未出勤・當日工資不計發",
  annual_leave: "特休（員工自願申請）・當日照常給薪",
  store_annual_leave: "店內年假・當日照常給薪",
  worked: "有上班・依原規則計薪",
  scheduled_off: "原排休・維持原給薪",
} as const;
export type DisasterStatus = keyof typeof disasterStatuses;
export const disasterInputSchema = z.object({
  workDate: z.iso.date(), name: z.string().trim().min(1).max(80), note: z.string().trim().min(5).max(500),
  employees: z.array(z.object({ employeeId: z.uuid(), status: z.enum(["unchanged", "stopped_unpaid", "worked", "scheduled_off", "annual_leave", "store_annual_leave"]), annualLeaveConfirmed: z.boolean().optional() }).refine(row => row.status !== "annual_leave" || row.annualLeaveConfirmed === true, { message: "請確認員工自願申請特休" })).min(1)
    .refine(rows => new Set(rows.map(row => row.employeeId)).size === rows.length),
});

export const disasterContextSchema = z.object({
  day: z.object({ name: z.string(), note: z.string(), created_at: z.string() }).nullable(),
  employees: z.array(z.object({
    employeeId: z.string(), employeeNo: z.string(), name: z.string(), status: z.enum(["unchanged", "stopped_unpaid", "worked", "scheduled_off", "annual_leave", "store_annual_leave"]),
    canManageAnnualLeave: z.boolean(), annualLeaveConfigured: z.boolean(), annualLeaveAvailableMinutes: z.number(), annualLeaveDayMinutes: z.number(), annualLeaveUsedMinutes: z.number(), annualLeaveManaged: z.boolean(),
    monthlySalaryCents: z.number().nullable(), payBasis: z.string().nullable(), scheduledMinutes: z.number(),
    expectedToWork: z.boolean(), hasAttendance: z.boolean(), hasLeave: z.boolean(), nationalHoliday: z.boolean(), dailyAmountCents: z.number(),
  })),
});
export type DisasterEmployee = z.infer<typeof disasterContextSchema>["employees"][number];

export function disasterUnavailableReason(employee: DisasterEmployee): string | null {
  if (employee.hasAttendance) return "已有打卡或核准補卡，請保留出勤";
  if (employee.hasLeave) return "已有核准請假，需先核對原資料";
  if (employee.nationalHoliday) return "國定假日不適用未出勤工資不計發";
  if (!employee.expectedToWork) return "原排休、店休或尚未發布排班";
  if (!employee.payBasis) return "尚未設定本日生效的薪資";
  return null;
}

export function disasterAnnualLeaveUnavailableReason(employee: DisasterEmployee): string | null {
  if (!employee.canManageAnnualLeave) return "需有請假審核權限才能使用特休";
  const reason = disasterUnavailableReason(employee);
  if (reason) return reason;
  if (employee.annualLeaveManaged) return null;
  if (!employee.annualLeaveConfigured) return "尚未設定特休規則";
  if (employee.annualLeaveAvailableMinutes < employee.annualLeaveDayMinutes) return "特休餘額不足一天";
  return null;
}

export function disasterStoreLeaveUnavailableReason(employee: DisasterEmployee): string | null {
  if (!employee.canManageAnnualLeave) return "需有請假審核權限才能登記店內年假";
  return disasterUnavailableReason(employee);
}
