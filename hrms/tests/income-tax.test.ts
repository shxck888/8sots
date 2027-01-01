import { describe, expect, it } from "vitest";
import { calculateMonthlyIncomeTax, incomeTaxCalculationNote, type IncomeTaxCalculation } from "../lib/income-tax";

const resident: IncomeTaxCalculation = {
  year: 2026, method: "resident-table", monthlyTaxableSalaryCents: 6_300_000, dependents: 0,
};

describe("115-year monthly salary withholding", () => {
  it("uses published table amounts at the first taxable band and subsequent bands", () => {
    expect(calculateMonthlyIncomeTax(resident)).toBe(0);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 9_050_000 })).toBe(0);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 9_050_100 })).toBe(202_000);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 9_100_000 })).toBe(202_000);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 9_100_001 })).toBe(205_000);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 10_000_000 })).toBe(247_000);
  });

  it("uses income-tax spouse/dependents independently of health insurance dependents", () => {
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 9_900_000, dependents: 1 })).toBe(0);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 9_900_100, dependents: 1 })).toBe(202_000);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 10_000_000, dependents: 1 })).toBe(205_000);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 10_000_000, dependents: 2 })).toBe(0);
  });

  it("applies the 2,000-dollar exemption only to residents and truncates fractional tax", () => {
    expect(calculateMonthlyIncomeTax({ ...resident, method: "resident-flat", monthlyTaxableSalaryCents: 4_001_900 })).toBe(0);
    expect(calculateMonthlyIncomeTax({ ...resident, method: "resident-flat", monthlyTaxableSalaryCents: 4_002_000 })).toBe(200_100);
    expect(calculateMonthlyIncomeTax({ ...resident, method: "resident-flat" })).toBe(315_000);
    expect(calculateMonthlyIncomeTax({ ...resident, method: "nonresident", monthlyTaxableSalaryCents: 1_000_000 })).toBe(60_000);
  });

  it("applies 6% or 18% to the entire nonresident salary at the minimum-wage threshold", () => {
    expect(calculateMonthlyIncomeTax({ ...resident, method: "nonresident", monthlyTaxableSalaryCents: 4_425_000 })).toBe(265_500);
    expect(calculateMonthlyIncomeTax({ ...resident, method: "nonresident", monthlyTaxableSalaryCents: 4_425_001 })).toBe(796_500);
    expect(calculateMonthlyIncomeTax({ ...resident, method: "nonresident" })).toBe(1_134_000);
  });

  it("uses the official annualized formula outside the published table", () => {
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 50_000_000 })).toBe(10_070_000);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 60_000_000 })).toBe(14_090_800);
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 20_000_000, dependents: 12 })).toBe(245_000);
  });

  it("rejects unsupported years, invalid amounts and incomplete identities", () => {
    for (const monthlyTaxableSalaryCents of [-1, NaN, Infinity, 0.1, 1_000_000_001]) {
      expect(() => calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents })).toThrow();
    }
    expect(() => calculateMonthlyIncomeTax({ ...resident, year: 2028 })).toThrow("116");
    expect(() => calculateMonthlyIncomeTax({ ...resident, dependents: -1 })).toThrow();
    expect(() => calculateMonthlyIncomeTax({ ...resident, method: "" as IncomeTaxCalculation["method"] })).toThrow();
    expect(calculateMonthlyIncomeTax({ ...resident, monthlyTaxableSalaryCents: 0 })).toBe(0);
  });

  it("records the selected method, year, taxable salary and dependent count", () => {
    const note = incomeTaxCalculationNote({ ...resident, dependents: 2 });
    expect(note).toContain("2026");
    expect(note).toContain("63000");
    expect(note).toContain("2 人");
    expect(note).toContain("扣繳稅額表");
  });
});

describe("116-year monthly salary withholding", () => {
  const input = { ...resident, year: 2027 };

  it("uses all official 116 table bands, which were verified unchanged from 115", () => {
    expect(calculateMonthlyIncomeTax({ ...input, monthlyTaxableSalaryCents: 9_050_000 })).toBe(0);
    expect(calculateMonthlyIncomeTax({ ...input, monthlyTaxableSalaryCents: 9_050_001 })).toBe(202_000);
    expect(calculateMonthlyIncomeTax({ ...input, monthlyTaxableSalaryCents: 9_900_000, dependents: 1 })).toBe(0);
    expect(calculateMonthlyIncomeTax({ ...input, monthlyTaxableSalaryCents: 9_900_001, dependents: 1 })).toBe(202_000);
    expect(calculateMonthlyIncomeTax({ ...input, monthlyTaxableSalaryCents: 50_000_000 })).toBe(10_070_000);
    expect(calculateMonthlyIncomeTax({ ...input, monthlyTaxableSalaryCents: 60_000_000 })).toBe(14_090_800);
    expect(calculateMonthlyIncomeTax({ ...input, monthlyTaxableSalaryCents: 20_000_000, dependents: 12 })).toBe(245_000);
  });

  it("uses 30,900 minimum wage and the new 46,350 nonresident threshold", () => {
    expect(calculateMonthlyIncomeTax({ ...input, method: "nonresident", monthlyTaxableSalaryCents: 4_635_000 })).toBe(278_100);
    expect(calculateMonthlyIncomeTax({ ...input, method: "nonresident", monthlyTaxableSalaryCents: 4_635_001 })).toBe(834_300);
    expect(calculateMonthlyIncomeTax({ ...input, method: "nonresident", monthlyTaxableSalaryCents: 4_500_000 })).toBe(270_000);
    expect(calculateMonthlyIncomeTax({ ...resident, method: "nonresident", monthlyTaxableSalaryCents: 4_500_000 })).toBe(810_000);
  });

  it("keeps resident 5% truncation and the 2,000-dollar exemption", () => {
    expect(calculateMonthlyIncomeTax({ ...input, method: "resident-flat", monthlyTaxableSalaryCents: 4_001_999 })).toBe(0);
    expect(calculateMonthlyIncomeTax({ ...input, method: "resident-flat", monthlyTaxableSalaryCents: 4_002_000 })).toBe(200_100);
    expect(incomeTaxCalculationNote(input)).toContain("2027");
  });
});
