import type { Database } from "@/lib/database";

export type PayrollAdjustmentItem = Pick<Database["public"]["Tables"]["payroll_items"]["Row"],
  "id" | "name" | "kind" | "amount_cents" | "note" | "source">;

export type PayrollAdjustmentSnapshot = {
  id: string;
  gross_cents: number;
  deduction_cents: number;
  net_cents: number;
  items: PayrollAdjustmentItem[];
};

export type PayrollAdjustmentResult =
  | { ok: true; snapshot: PayrollAdjustmentSnapshot }
  | { ok: false; message: string; saved?: boolean };

export type PayrollEntryDisplay = PayrollAdjustmentSnapshot & {
  employeeName: string;
  employeeNo: string;
  actualMinutes: number;
  approvedOvertimeCents: number;
  restDayWarnings: string[];
  exceptionCount: number;
  missingHourlyAttendance: boolean;
  disasterUnissuedCents: number;
  partialPeriod: boolean;
  blockers: string[];
  dailyWageCents: number | null;
  payBasis: string | null;
  idempotencyKey: string;
};
