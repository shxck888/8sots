import { z } from "zod";

const uuid = z.string().uuid();
const date = z.iso.date();
const money = z.union([z.string(), z.number().finite()])
  .transform((value) => String(value).trim())
  .pipe(z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/))
  .refine((value) => Number(value) <= 10_000_000);

export const compensationSchema = z.object({
  employeeId: uuid, effectiveFrom: date,
  payBasis: z.enum(["monthly", "hourly"]),
  rate: money,
  note: z.string().max(200).default(""),
});
export const payrollPeriodSchema = z.object({
  periodMonth: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/),
  payDate: z.union([z.literal(""), date]).optional().transform((value) => value || null),
});
export const payrollIdSchema = z.object({ periodId: uuid });
export const payrollStatusSchema = z.object({ periodId: uuid, status: z.enum(["draft", "reviewed", "locked"]) });
export const payrollAdjustmentSchema = z.object({
  entryId: uuid, kind: z.enum(["earning", "deduction"]), name: z.string().trim().min(1).max(40),
  amount: money.transform((value) => String(roundPayrollCents(toCents(value)) / 100))
    .refine((value) => Number(value) > 0), note: z.string().max(200).default(""),
  idempotencyKey: uuid,
});
export const payrollReviewSchema = z.object({ periodId: uuid, reviewNote: z.string().trim().min(10).max(1000) });
export const payrollItemSchema = z.object({ itemId: uuid });

const wholeMoney = z.union([z.string(), z.number().finite()])
  .transform((value) => String(value).trim())
  .pipe(z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/));

export const statutoryProfileSchema = z.object({
  employeeId: uuid,
  effectiveFrom: date,
  laborInsuredSalary: wholeMoney,
  employmentInsuredSalary: wholeMoney,
  healthInsuredSalary: wholeMoney,
  healthDependentCount: z.coerce.number().int().min(0).max(3),
  pensionSalary: wholeMoney,
  pensionVoluntaryRate: z.coerce.number().finite().min(0).max(6),
  incomeTaxWithholding: wholeMoney,
  note: z.string().trim().max(500).default(""),
});

export const incomeTaxCalculationSchema = z.object({
  year: z.coerce.number().int().min(1900).max(9999),
  monthlyTaxableSalary: money,
  method: z.enum(["resident-table", "resident-flat", "nonresident"]),
  dependents: z.coerce.number().int().min(0).max(99),
});

export const insuranceSetupSchema = z.object({
  salary: money,
  referenceSalary: money,
  occupationSalary: money,
  occupationRate: z.coerce.number().finite().min(0).max(100)
    .refine(value => Math.abs(value * 10000 - Math.round(value * 10000)) < 0.000001),
  partTime: z.boolean(),
  taxMethod: z.enum(["resident-table", "resident-flat", "nonresident", "manual"]),
  taxDependents: z.coerce.number().int().min(0).max(99),
  taxYear: z.coerce.number().int().min(1900).max(9999),
});

export const leavePayRuleSchema = z.object({
  leaveTypeId: uuid,
  effectiveFrom: date,
  paidRatio: z.coerce.number().finite().min(0).max(100),
  note: z.string().trim().min(5).max(500),
});

export function toCents(amount: string | number) {
  const value = String(amount).trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value)) throw new Error("invalid money");
  const [whole, fraction = ""] = value.split(".");
  const cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("money exceeds safe range");
  return Number(cents);
}
/** Round each payable item to whole TWD before adding earnings and deductions. */
export function roundPayrollCents(cents: number) {
  return Math.sign(cents) * Math.round(Math.abs(cents) / 100) * 100;
}

export function formatMoney(cents: number) {
  return new Intl.NumberFormat("zh-TW", {
    style: "currency",
    currency: "TWD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export const payrollStatusLabels = { draft: "草稿", reviewed: "待員工簽收", locked: "已鎖定" } as const;
export const payBasisLabels = { monthly: "月薪", hourly: "時薪" } as const;
