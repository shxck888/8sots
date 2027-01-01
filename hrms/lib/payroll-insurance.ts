import { isSupportedStatutoryYear, minimumMonthlyWages, type StatutoryYear } from "./statutory-years";

// 115-year official tables, effective 2026-01-01:
// https://www.bli.gov.tw/Files/25661 (labor / employment)
// https://www.bli.gov.tw/Files/25709 (pension)
// https://www.nhi.gov.tw/ch/cp-19421-f9533-2569-1.html (health)
// https://www.nhi.gov.tw/ch/cp-3277-6c895-2588-1.html (health contributions)
export const pensionGrades = [1500,3000,4500,6000,7500,8700,9900,11100,12540,13500,15840,16500,17280,17880,19047,20008,21009,22000,23100,24000,25250,26400,27600,28590,29500,30300,31800,33300,34800,36300,38200,40100,42000,43900,45800,48200,50600,53000,55400,57800,60800,63800,66800,69800,72800,76500,80200,83900,87600,92100,96600,101100,105600,110100,115500,120900,126300,131700,137100,142500,147900,150000];
export const healthGrades = [...pensionGrades.filter(value => value >= 29500),156400,162800,169200,175600,182000,189500,197000,204500,212000,219500,228200,236900,245600,254300,263000,273000,283000,293000,303000,313000];
export const laborGrades = healthGrades.filter(value => value <= 45800);
export const partTimeLaborGrades = pensionGrades.filter(value => value >= 11100 && value <= 45800);
export const occupationGrades = healthGrades.filter(value => value <= 72800);
export const referenceGrades = [...pensionGrades.filter(value => value < 29500), ...healthGrades];

export type InsuranceBases = {
  labor: number; employment: number; health: number; occupation: number; pension: number;
};
export type InsuranceRates = {
  labor: number; laborEmployeeShare: number; employment: number; employmentEmployeeShare: number;
  health: number; healthEmployeeShare: number; pensionEmployer: number;
};
export const standardInsuranceRates: InsuranceRates = {
  labor: 115000, laborEmployeeShare: 200000, employment: 10000,
  employmentEmployeeShare: 200000, health: 51700, healthEmployeeShare: 300000, pensionEmployer: 60000,
};

// 116-year sources: https://www.bli.gov.tw/0110324.html (labor rate / floor),
// https://www.bli.gov.tw/Files/26857 (separate employment ceiling),
// https://www.bli.gov.tw/Files/26719 (pension),
// https://www.nhi.gov.tw/ch/cp-20818-66daa-2569-1.html (health).
const pensionGrades2027 = pensionGrades.map(value => value === 30300 ? 30900 : value);
const healthGrades2027 = [30900, ...healthGrades.filter(value => value > 30900)];

export function insuranceRulesForYear(year: number) {
  if (!isSupportedStatutoryYear(year)) return null;
  const pension = year === 2027 ? pensionGrades2027 : pensionGrades;
  const health = year === 2027 ? healthGrades2027 : healthGrades;
  const employmentCeiling = year === 2027 ? 50600 : 45800;
  return {
    year, minimumMonthlyWage: minimumMonthlyWages[year],
    laborGrades: health.filter(value => value <= 45800),
    employmentGrades: health.filter(value => value <= employmentCeiling),
    partTimeLaborGrades: pension.filter(value => value >= 11100 && value <= 45800),
    partTimeEmploymentGrades: pension.filter(value => value >= 11100 && value <= employmentCeiling),
    healthGrades: health, pensionGrades: pension,
    occupationGrades: health.filter(value => value <= 72800),
    referenceGrades: [...pension.filter(value => value < minimumMonthlyWages[year]), ...health],
    rates: { ...standardInsuranceRates, labor: year === 2027 ? 120000 : 115000 },
  };
}

/** Preserve company choices while applying a new year's mandatory labor rate. */
export function insuranceRatesForYear(year: StatutoryYear, configured?: InsuranceRates & { effectiveFrom: string }): InsuranceRates {
  const reference = insuranceRulesForYear(year)!.rates;
  if (!configured) return reference;
  return {
    labor: year === 2027 ? reference.labor : configured.labor,
    laborEmployeeShare: configured.laborEmployeeShare,
    employment: configured.employment, employmentEmployeeShare: configured.employmentEmployeeShare,
    health: configured.health, healthEmployeeShare: configured.healthEmployeeShare,
    pensionEmployer: configured.pensionEmployer,
  };
}

export function moneyInputCents(value: string): number | null {
  if (!/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents <= 1_000_000_000 ? cents : null;
}

export function gradeForSalary(salaryCents: number, grades: number[]) {
  if (!Number.isSafeInteger(salaryCents) || salaryCents < 0 || salaryCents > 1_000_000_000) throw new Error("薪資金額不正確。");
  if (salaryCents === 0) return 0;
  return (grades.find(value => value * 100 >= salaryCents) ?? grades[grades.length - 1]) * 100;
}

export function deriveInsuranceBases(salaryCents: number, partTime = false, referenceCents?: number, year = 2026): InsuranceBases {
  const rules = insuranceRulesForYear(year);
  if (!rules) throw new Error("自動投保級距支援 115、116（2026、2027）年度，請確認生效日。");
  const salary = referenceCents ?? salaryCents;
  return {
    labor: gradeForSalary(salary, partTime ? rules.partTimeLaborGrades : rules.laborGrades),
    employment: gradeForSalary(salary, partTime ? rules.partTimeEmploymentGrades : rules.employmentGrades),
    health: gradeForSalary(salary, rules.healthGrades),
    occupation: gradeForSalary(salary, rules.occupationGrades),
    pension: gradeForSalary(salary, rules.pensionGrades),
  };
}

// Matches PostgreSQL payroll_premium_cents: round each premium to whole NT dollars.
export function insurancePremium(baseCents: number, ratePpm: number, sharePpm = 1000000) {
  if ([baseCents, ratePpm, sharePpm].some(value => !Number.isSafeInteger(value) || value < 0)
    || baseCents > 1_000_000_000 || ratePpm > 1000000 || sharePpm > 1000000) throw new Error("投保費率或金額不正確。");
  const denominator = BigInt("100000000000000");
  return Number((BigInt(baseCents) * BigInt(ratePpm) * BigInt(sharePpm) + denominator / BigInt(2)) / denominator) * 100;
}

export function calculateInsuranceCosts(input: {
  bases: InsuranceBases; rates: InsuranceRates; occupationRatePpm: number;
  healthDependentCount: number; pensionVoluntaryRatePpm: number; incomeTaxCents: number;
}) {
  const { bases, rates, occupationRatePpm, healthDependentCount, pensionVoluntaryRatePpm, incomeTaxCents } = input;
  if (!Number.isInteger(healthDependentCount) || healthDependentCount < 0 || healthDependentCount > 3
    || pensionVoluntaryRatePpm < 0 || pensionVoluntaryRatePpm > 60000
    || !Number.isSafeInteger(incomeTaxCents) || incomeTaxCents < 0) throw new Error("眷口、自提或所得稅金額不正確。");
  const employer = {
    labor: insurancePremium(bases.labor, rates.labor, 700000),
    employment: insurancePremium(bases.employment, rates.employment, 700000),
    occupation: insurancePremium(bases.occupation, occupationRatePpm),
    health: insurancePremium(bases.health, rates.health, 936000), // 60% × (1 + 0.56 average dependents).
    pension: insurancePremium(bases.pension, rates.pensionEmployer),
  };
  const employee = {
    labor: insurancePremium(bases.labor, rates.labor, rates.laborEmployeeShare),
    employment: insurancePremium(bases.employment, rates.employment, rates.employmentEmployeeShare),
    health: insurancePremium(bases.health, rates.health, rates.healthEmployeeShare) * (1 + healthDependentCount),
    pension: insurancePremium(bases.pension, pensionVoluntaryRatePpm),
    incomeTax: incomeTaxCents,
  };
  return {
    employer, employee,
    employerTotal: Object.values(employer).reduce((total, value) => total + value, 0),
    employeeTotal: Object.values(employee).reduce((total, value) => total + value, 0),
  };
}

export type InsuranceSetupMetadata = {
  v: 1; s: number; c: number; o: number; r: number; p: boolean;
  t: "resident-table" | "resident-flat" | "nonresident" | "manual"; d: number; y: number;
  a?: number; i?: StatutoryYear;
};
const metadataPrefix = "投保試算:";

export function readInsuranceSetup(note: string | null | undefined): InsuranceSetupMetadata | null {
  const line = note?.split("\n").find(value => value.startsWith(metadataPrefix));
  if (!line) return null;
  try {
    const value = JSON.parse(line.slice(metadataPrefix.length));
    const years = value?.i === undefined ? [2026, 2027] : [value.i];
    const rules = years.map(insuranceRulesForYear);
    if (rules.some(rule => rule === null)) return null;
    if (value?.v !== 1 || typeof value.p !== "boolean"
      || ![value.s, value.c, value.o, value.r, value.d, value.y].every(Number.isSafeInteger)
      || value.s < 0 || value.s > 1_000_000_000 || value.r < 0 || value.r > 1000000
      || ![0, ...rules.flatMap(rule => rule!.referenceGrades.map(grade => grade * 100))].includes(value.c)
      || ![0, ...rules.flatMap(rule => rule!.occupationGrades.map(grade => grade * 100))].includes(value.o)
      || value.d < 0 || value.d > 99 || value.y < 1900 || value.y > 9999
      || (value.a !== undefined && (!Number.isSafeInteger(value.a) || value.a < 0 || value.a > 1_000_000_000))
      || !["resident-table", "resident-flat", "nonresident", "manual"].includes(value.t)) return null;
    return value as InsuranceSetupMetadata;
  } catch { return null; }
}

export function insuranceSetupNote(value: InsuranceSetupMetadata) {
  return metadataPrefix + JSON.stringify(value);
}

export function editableProfileNote(note: string | null | undefined) {
  return (note ?? "").split("\n").filter(line => !line.startsWith(metadataPrefix) && !line.startsWith("所得稅試算：")).join("\n");
}
