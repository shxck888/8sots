import { describe, expect, it } from "vitest";
import { sortPayrollItems } from "../lib/payroll-item-display";

describe("payroll item display", () => {
  it("places manual deductions then earnings after calculated items without changing the source array", () => {
    const items = [
      { id: "holiday", source: "manual", kind: "earning" as const },
      { id: "advance", source: "manual", kind: "deduction" as const },
      { id: "salary", source: "calculated", kind: "earning" as const },
      { id: "health", source: "statutory", kind: "deduction" as const },
      { id: "bonus", source: "manual", kind: "earning" as const },
      { id: "other-deduction", source: "manual", kind: "deduction" as const },
    ];
    const original = [...items];
    expect(sortPayrollItems(items).map(item => item.id)).toEqual(["salary", "health", "advance", "other-deduction", "holiday", "bonus"]);
    expect(items).toEqual(original);
  });
  it("preserves the recorded order of older signed snapshots that have no source metadata", () => {
    const items = [{ kind: "earning" as const }, { kind: "deduction" as const }];
    expect(sortPayrollItems(items)).toEqual(items);
  });
});
