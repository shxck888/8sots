import { describe, expect, it } from "vitest";
import { calculateInsuranceCosts, deriveInsuranceBases, gradeForSalary, healthGrades, insurancePremium, insuranceSetupNote, moneyInputCents, pensionGrades, readInsuranceSetup, standardInsuranceRates } from "../lib/payroll-insurance";

function costs(salary: number, dependents = 0, selfRate = 0) {
  return calculateInsuranceCosts({ bases: deriveInsuranceBases(salary * 100), rates: standardInsuranceRates,
    occupationRatePpm: 2100, healthDependentCount: dependents, pensionVoluntaryRatePpm: selfRate, incomeTaxCents: 0 });
}

describe("salary-driven insurance setup", () => {
  it.each([
    [62000,11057,2135],[29600,5999,1228],[63000,11057,2135],[53000,9864,1967],
    [38000,7563,1547],[49000,9599,1930],[60000,10726,2088],[40000,7939,1624],
    [33000,6593,1349],[55000,10129,2004],[39000,7939,1624],[44000,9068,1855],
  ])("matches the accountant's full-month figures at salary %i", (salary, employer, employee) => {
    const result = costs(salary);
    expect(result.employerTotal).toBe(employer * 100);
    expect(result.employeeTotal).toBe(employee * 100);
  });

  it("maps 49,000 to different legal labor and health/pension bases", () => {
    expect(deriveInsuranceBases(4900000)).toEqual({ labor:4580000,employment:4580000,health:5060000,occupation:5060000,pension:5060000 });
    const result = costs(49000);
    expect(result.employer).toEqual({labor:368700,employment:32100,occupation:10600,health:244900,pension:303600});
    expect(result.employee).toEqual({labor:105300,employment:9200,health:78500,pension:0,incomeTax:0});
  });

  it("uses exact salary-band boundaries, individual ceilings and partial-time floors", () => {
    expect(gradeForSalary(5060000, healthGrades)).toBe(5060000);
    expect(gradeForSalary(5060001, healthGrades)).toBe(5300000);
    expect(deriveInsuranceBases(60000000)).toEqual({labor:4580000,employment:4580000,health:31300000,occupation:7280000,pension:15000000});
    expect(deriveInsuranceBases(800000,true)).toEqual({labor:1110000,employment:1110000,health:2950000,occupation:2950000,pension:870000});
    expect(gradeForSalary(0,pensionGrades)).toBe(0);
  });

  it("supports an adjustable reference grade without changing actual salary", () => {
    expect(deriveInsuranceBases(4900000,false,6380000)).toEqual({labor:4580000,employment:4580000,health:6380000,occupation:6380000,pension:6380000});
  });

  it("charges voluntary pension only to the employee and health dependents only to employee health", () => {
    const basic=costs(49000), voluntary=costs(49000,0,60000), dependents=costs(49000,3);
    expect(voluntary.employerTotal).toBe(basic.employerTotal);
    expect(voluntary.employeeTotal-basic.employeeTotal).toBe(303600);
    expect(dependents.employee.health).toBe(314000);
    expect(dependents.employer.health).toBe(basic.employer.health);
  });

  it("rounds each premium independently like the payroll database", () => {
    expect(insurancePremium(3030000,115000,200000)).toBe(69700);
    expect(insurancePremium(3030000,10000,200000)).toBe(6100);
    expect(insurancePremium(10000,5000)).toBe(100);
    expect(() => insurancePremium(10000,NaN)).toThrow();
  });

  it("validates money and restores saved setup without trusting malformed metadata", () => {
    expect(moneyInputCents("49000.25")).toBe(4900025);
    expect(moneyInputCents("")).toBeNull();
    expect(moneyInputCents("-1")).toBeNull();
    const setup={v:1 as const,s:4900000,c:0,o:5060000,r:2100,p:false,t:"resident-table" as const,d:0,y:2026};
    expect(readInsuranceSetup("備註\n"+insuranceSetupNote(setup))).toEqual(setup);
    expect(readInsuranceSetup('投保試算:{"v":1,"s":-1}')).toBeNull();
  });
});
