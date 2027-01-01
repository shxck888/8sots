import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
vi.mock("../lib/workspace", () => ({ getWorkspaceContext: async () => ({ tenantId: "tenant" }) }));
vi.mock("../lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ rpc }) }));

import { saveStatutoryProfile } from "../app/admin/payroll/actions";

function profileForm() {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    employeeId: "ad26fb41-2161-43b9-aabc-7e70a4c8f12f", effectiveFrom: "2026-10-27",
    laborInsuredSalary: "45800", employmentInsuredSalary: "45800", healthInsuredSalary: "63800",
    healthDependentCount: "0", pensionSalary: "63800", pensionVoluntaryRate: "0",
    incomeTaxWithholding: "1", note: "會計核對",
    taxMethod: "resident-table", taxYear: "2026", taxMonthlySalary: "90501", taxDependentCount: "0",
  })) form.set(key, value);
  return form;
}

beforeEach(() => {
  rpc.mockReset();
  rpc.mockImplementation(async (name: string) => name === "current_user_has_permission" ? { data: true } : { error: null });
});

describe("saving income-tax estimates", () => {
  it("persists adjustable insurance setup and the worker's self-contribution choice", async () => {
    const form=profileForm();
    for(const [key,value] of Object.entries({insuranceSetupVersion:"1",insuranceMonthlySalary:"49000",referenceSalary:"0",occupationInsuredSalary:"50600",occupationInsuranceRate:"0.21",healthInsuredSalary:"50600",pensionSalary:"50600",taxMonthlySalary:"49000"}))form.set(key,value);
    await expect(saveStatutoryProfile(form)).rejects.toThrow("saved=statutory-profile");
    const saved=rpc.mock.calls.find(([name])=>name==="save_employee_statutory_profile")?.[1];
    expect(saved).toMatchObject({p_labor_insured_salary_cents:4580000,p_health_insured_salary_cents:5060000,p_pension_salary_cents:5060000,p_pension_voluntary_rate_ppm:0,p_income_tax_withholding_cents:0});
    expect(saved.p_note).toContain('"s":4900000');
    expect(saved.p_note).toContain('"r":2100');
  });

  it("rejects raw salaries submitted as legal insurance grades", async () => {
    const form=profileForm();
    for(const [key,value] of Object.entries({insuranceSetupVersion:"1",insuranceMonthlySalary:"49000",referenceSalary:"0",occupationInsuredSalary:"50600",occupationInsuranceRate:"0.21",laborInsuredSalary:"49000"}))form.set(key,value);
    await expect(saveStatutoryProfile(form)).rejects.toThrow("error=insurance-grade");
    expect(rpc.mock.calls.some(([name])=>name==="save_employee_statutory_profile")).toBe(false);
  });
  it("recalculates automatic withholding on the server and records its basis", async () => {
    await expect(saveStatutoryProfile(profileForm())).rejects.toThrow("saved=statutory-profile");
    expect(rpc).toHaveBeenCalledWith("save_employee_statutory_profile", expect.objectContaining({
      p_income_tax_withholding_cents: 202_000,
      p_pension_voluntary_rate_ppm: 0,
      p_note: expect.stringContaining("90501"),
    }));
    expect(rpc.mock.calls.find(([name]) => name === "save_employee_statutory_profile")?.[1].p_note).toContain("會計核對");
  });

  it("keeps an explicitly selected manual withholding amount", async () => {
    const form = profileForm();
    form.set("taxMethod", "manual");
    form.set("incomeTaxWithholding", "1234");
    await expect(saveStatutoryProfile(form)).rejects.toThrow("saved=statutory-profile");
    expect(rpc).toHaveBeenCalledWith("save_employee_statutory_profile", expect.objectContaining({ p_income_tax_withholding_cents: 123_400 }));
  });

  it("rejects unsupported years without saving a profile", async () => {
    const form = profileForm();
    form.set("taxYear", "2027");
    await expect(saveStatutoryProfile(form)).rejects.toThrow("error=income-tax");
    expect(rpc.mock.calls.some(([name]) => name === "save_employee_statutory_profile")).toBe(false);
  });
});
