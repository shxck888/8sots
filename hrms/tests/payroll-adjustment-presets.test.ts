import { describe, expect, it } from "vitest";
import { nationalHolidayDailyWageCents } from "../lib/payroll-adjustment-presets";

describe("national holiday extra daily wage", () => {
  it("uses the original monthly wage and rounds once to whole TWD", () => {
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 5500000 })).toBe(183300);
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 4900000, gross_cents: 4700000, net_cents: 2200000 })).toBe(163300);
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 6000000 })).toBe(200000);
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 2950000 })).toBe(98300);
  });
  it("rounds half dollars up without rounding the cents first", () => {
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 5300000 })).toBe(176700);
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 301499 })).toBe(10000);
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 301500 })).toBe(10100);
    expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: 301501 })).toBe(10100);
  });
  it("leaves hourly, missing and invalid wages for explicit entry", () => {
    expect(nationalHolidayDailyWageCents({ pay_basis: "hourly", hourly_rate_cents: 20000, monthly_base_cents: 5500000 })).toBeNull();
    expect(nationalHolidayDailyWageCents({})).toBeNull();
    for (const value of [null, undefined, "5500000", 0, -3000, NaN, Infinity, 100.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(nationalHolidayDailyWageCents({ pay_basis: "monthly", monthly_base_cents: value })).toBeNull();
    }
  });
});
