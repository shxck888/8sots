import { z } from "zod";

const point = z.tuple([z.number().finite().min(0).max(1), z.number().finite().min(0).max(1)]);
export const payrollSignatureSchema = z.array(z.array(point).min(2).max(5000)).min(1).max(100).refine(strokes => {
  if (strokes.reduce((sum, stroke) => sum + stroke.length, 0) > 5000 || JSON.stringify(strokes).length > 150000) return false;
  return strokes.reduce((sum, stroke) => sum + stroke.slice(1).reduce((distance, p, i) =>
    distance + Math.hypot(p[0] - stroke[i][0], p[1] - stroke[i][1]), 0), 0) >= 0.05;
}, "請在簽名區完整簽名。");
export type PayrollSignature = z.infer<typeof payrollSignatureSchema>;

export const payslipSnapshotSchema = z.object({
  entry_id: z.uuid(), employee_id: z.uuid(), employee_name: z.string(), employee_no: z.string(), tenant_name: z.string(),
  period_id: z.uuid(), period_month: z.iso.date(), period_start: z.iso.date(), period_end: z.iso.date(),
  pay_date: z.iso.date().nullable(), reviewed_at: z.string(),
  gross_cents: z.number().int().nonnegative(), deduction_cents: z.number().int().nonnegative(), net_cents: z.number().int().nonnegative(),
  advance_cents: z.number().int().nonnegative().optional(),
  acknowledgement_text: z.string(), actual_minutes: z.number().int().nonnegative(), disaster_unissued_cents: z.number().int().nonnegative(),
  items: z.array(z.object({ id: z.uuid(), name: z.string(), kind: z.enum(["earning", "deduction"]), amount_cents: z.number().int().nonnegative(), note: z.string().nullable(), source: z.string().optional() })),
});
export type PayslipSnapshot = z.infer<typeof payslipSnapshotSchema>;
export const payrollReceiptSchema = z.object({
  id: z.uuid(), payroll_entry_id: z.uuid(), payroll_period_id: z.uuid(), employee_id: z.uuid(), reviewed_at: z.string(),
  signed_at: z.string(), signature: payrollSignatureSchema, snapshot: payslipSnapshotSchema,
  snapshot_hash: z.string().regex(/^[a-f0-9]{32}$/), acknowledgement_text: z.string(),
});
export type PayrollReceipt = z.infer<typeof payrollReceiptSchema>;
export const payrollSigningEntrySchema = z.object({
  snapshot: payslipSnapshotSchema, snapshot_hash: z.string().regex(/^[a-f0-9]{32}$/), receipt: payrollReceiptSchema.nullable(),
  stale: z.boolean(), period_status: z.enum(["reviewed", "locked"]),
});
export type PayrollSigningEntry = z.infer<typeof payrollSigningEntrySchema>;
export const signPayrollReceiptSchema = z.object({
  entryId: z.uuid(), snapshotHash: z.string().regex(/^[a-f0-9]{32}$/), signature: payrollSignatureSchema,
  acknowledged: z.literal(true), idempotencyKey: z.uuid(),
});
export type SigningResult<T> = { ok: true; data: T } | { ok: false; message: string };
