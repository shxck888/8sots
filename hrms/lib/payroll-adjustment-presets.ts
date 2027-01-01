export const nationalHolidayExtraDayName = "國定假日額外加一日工資";
export const votingDayExtraDayName = "投票日額外加一日工資";
export const extraDayWagePresets: readonly string[] = [nationalHolidayExtraDayName, votingDayExtraDayName];

/** Use the original monthly wage in the calculated entry, before any additions
 * or deductions, rounding once to whole TWD before storing integer cents.
 * An hourly rate alone cannot establish a day's holiday pay. */
export function nationalHolidayDailyWageCents(compensation: Record<string, unknown>): number | null {
  const salary = compensation.monthly_base_cents;
  if (compensation.pay_basis !== "monthly" || typeof salary !== "number"
    || !Number.isSafeInteger(salary) || salary <= 0) return null;
  const daily = Math.round(salary / 3000) * 100;
  return daily > 0 ? daily : null;
}
