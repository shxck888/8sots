import table2026 from "./income-tax-table-2026.json";
import table2027 from "./income-tax-table-2027.json";
import { isSupportedStatutoryYear, minimumMonthlyWages } from "./statutory-years";

export const incomeTaxMethods = {
  "resident-table": "居住者：依薪資所得扣繳稅額表",
  "resident-flat": "居住者：固定 5%",
  nonresident: "非居住者：依全月薪資扣繳 6%／18%",
} as const;

export type IncomeTaxMethod = keyof typeof incomeTaxMethods;

export type IncomeTaxCalculation = {
  year: number;
  monthlyTaxableSalaryCents: number;
  method: IncomeTaxMethod;
  dependents: number;
};

// Official 115/116-year tables, notes and payment rules:
// https://www.ntbca.gov.tw/singlehtml/a15c33c827e4470c9263930ab2087812?cntId=822c27718d4c4cb8beaf536773e81dca
// https://www.etax.nat.gov.tw/etwmain/tax-info/understanding/tax-q-and-a/national/individual-income-tax/withheld-rule/rule/NM11BZY
// https://www.ntbt.gov.tw/multiplehtml/1b82b380e1a34de9afd204d39b007db2
export function calculateMonthlyIncomeTax(input: IncomeTaxCalculation): number {
  const { year, monthlyTaxableSalaryCents: salary, method, dependents } = input;
  if (!isSupportedStatutoryYear(year)) throw new Error("目前支援 115、116（2026、2027）年度；其他年度請改用人工填寫。");
  const table = year === 2027 ? table2027 : table2026;
  if (!Number.isSafeInteger(salary) || salary < 0 || salary > 1_000_000_000) {
    throw new Error("請填入有效的全月應稅薪資，金額上限為 1,000 萬元。");
  }
  if (!Number.isInteger(dependents) || dependents < 0 || dependents > 99) {
    throw new Error("配偶及受扶養親屬人數須為 0 至 99 人。");
  }
  if (!Object.hasOwn(incomeTaxMethods, method)) throw new Error("請選擇所得稅身分與扣繳方式。");

  if (method === "nonresident") {
    // Apply the selected payment year's minimum wage to the entire salary.
    const rate = salary <= minimumMonthlyWages[year] * 150 ? 6 : 18;
    return Math.floor(salary * rate / 10_000) * 100;
  }
  if (method === "resident-flat") {
    const taxDollars = Math.floor(salary * 5 / 10_000);
    return taxDollars <= 2_000 ? 0 : taxDollars * 100;
  }

  if (salary <= 8_000_000) return 0;
  if (salary <= 50_000_000 && dependents <= 11) {
    // Each row covers the preceding NT$500 interval; use exact published amounts.
    const row = table.rows[Math.ceil((salary - 8_000_000) / 50_000) - 1];
    return row[dependents + 1] * 100;
  }

  // Both official 115/116 notes prescribe these same deductions and brackets.
  const taxableAnnualCents = Math.max(0, salary * 12 - (101_000 * (dependents + 1) + 272_000 + 227_000) * 100);
  const [rate, difference] = taxableAnnualCents <= 61_000_000 ? [5, 0]
    : taxableAnnualCents <= 138_000_000 ? [12, 42_700]
    : taxableAnnualCents <= 277_000_000 ? [20, 153_100]
    : taxableAnnualCents <= 519_000_000 ? [30, 430_100]
    : [40, 949_100];
  const taxDollars = Math.floor((taxableAnnualCents * rate - difference * 10_000) / 120_000);
  return taxDollars <= 2_000 ? 0 : taxDollars * 100;
}

export function incomeTaxCalculationNote(input: IncomeTaxCalculation) {
  return `所得稅試算：${input.year} 年；${incomeTaxMethods[input.method]}；全月應稅薪資 ${input.monthlyTaxableSalaryCents / 100} 元${input.method === "resident-table" ? `；配偶及扶養 ${input.dependents} 人` : ""}。`;
}
