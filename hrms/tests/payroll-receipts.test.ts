import { describe, expect, it } from "vitest";
import { payrollSignatureSchema, signPayrollReceiptSchema } from "../lib/payroll-receipts";

const signature = [[[0.1, 0.6], [0.3, 0.2], [0.5, 0.7], [0.9, 0.4]]];
describe("salary receipt signature contracts", () => {
  it("accepts normalized pen strokes but rejects blanks, dots, unsafe coordinates and oversized signatures", () => {
    expect(payrollSignatureSchema.safeParse(signature).success).toBe(true);
    for (const invalid of [[], [[]], [[[0.1, 0.1]]], [[[0.1, 0.1], [0.1, 0.1]]], [[[0, 0], [1.1, 1]]],
      [[[0, 0], [NaN, 1]]], [[[0, 0], [Infinity, 1]]], [[[null, 0], [1, 1]]], [Array.from({ length: 5001 }, (_, i) => [i % 2, i % 2])]]) {
      expect(payrollSignatureSchema.safeParse(invalid).success).toBe(false);
    }
  });
  it("requires explicit receipt acknowledgement and a particular reviewed salary version", () => {
    const input = { entryId: crypto.randomUUID(), snapshotHash: "a".repeat(32), signature, acknowledged: true, idempotencyKey: crypto.randomUUID() };
    expect(signPayrollReceiptSchema.safeParse(input).success).toBe(true);
    expect(signPayrollReceiptSchema.safeParse({ ...input, acknowledged: false }).success).toBe(false);
    expect(signPayrollReceiptSchema.safeParse({ ...input, snapshotHash: "" }).success).toBe(false);
    expect(signPayrollReceiptSchema.safeParse({ ...input, entryId: "another-employee" }).success).toBe(false);
  });
});
