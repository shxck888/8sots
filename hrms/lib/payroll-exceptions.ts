import { z } from "zod";

const snapshotSchema = z.object({
  attendance: z.object({
    exception_count: z.number().int().nonnegative(),
    days: z.array(z.object({
      id: z.uuid(), work_date: z.iso.date(), exception_count: z.number().int().nonnegative(),
    })),
  }),
});

export function payrollExceptionSnapshot(value: unknown) {
  const parsed = snapshotSchema.safeParse(value);
  if (!parsed.success) return null;
  return {
    count: parsed.data.attendance.exception_count,
    days: parsed.data.attendance.days.filter(day => day.exception_count > 0)
      .sort((a, b) => a.work_date.localeCompare(b.work_date)),
  };
}

export type PayrollExceptionItem = {
  id: string; label: string; minutes: number | null; message: string | null;
};
export type PayrollExceptionDay = {
  id: string; date: string; expectedCount: number; canViewAttendance: boolean; items: PayrollExceptionItem[];
};
export type PayrollExceptionsResult =
  | { ok: true; count: number; days: PayrollExceptionDay[] }
  | { ok: false; message: string };
