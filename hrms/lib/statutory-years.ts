// Minimum monthly wages effective on January 1 of each supported year.
// 116-year official announcement: https://www.bli.gov.tw/0110350.html
export const minimumMonthlyWages = { 2026: 29500, 2027: 30900 } as const;
export type StatutoryYear = keyof typeof minimumMonthlyWages;

export function isSupportedStatutoryYear(year: number): year is StatutoryYear {
  return Number.isInteger(year) && Object.hasOwn(minimumMonthlyWages, year);
}
