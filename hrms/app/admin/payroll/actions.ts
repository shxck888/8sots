"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import {
  compensationSchema, leavePayRuleSchema, payrollIdSchema,
  payrollPeriodSchema, payrollReviewSchema, payrollStatusSchema,
  statutoryProfileSchema, incomeTaxCalculationSchema, insuranceSetupSchema, toCents,
} from "@/lib/payroll-contract";
import { percentageToPpm } from "@/lib/operations-settings";
import { calculateMonthlyIncomeTax, incomeTaxCalculationNote } from "@/lib/income-tax";
import { insuranceRulesForYear, insuranceSetupNote } from "@/lib/payroll-insurance";

async function payrollContext() {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId) redirect("/");
  const supabase = await createSupabaseServerClient();
  const { data: allowed } = await supabase.rpc("current_user_has_permission", { p_permission_code: "payroll.manage", p_tenant_id: workspace.tenantId });
  if (!allowed) redirect("/");
  return { supabase, tenantId: workspace.tenantId };
}

function finish(error: unknown, success: string): never { redirect(`/admin/payroll?${error ? "error=1" : success}`); }

function advanceSettlementError(message: string | undefined) {
  if (message?.includes("salary advance legacy duplicate")) return "advance-duplicate";
  if (message?.includes("salary advance payment unverified")) return "advance-unverified";
  if (message?.includes("salary advance payroll entry missing")) return "advance-entry";
  if (message?.includes("salary advances exceed payable wages")) return "advance-excess";
  if (message?.includes("salary advance settlement changed")) return "advance-recalculate";
  return null;
}

export async function saveCompensation(formData: FormData) {
  const parsed = compensationSchema.safeParse({ employeeId: formData.get("employeeId"), effectiveFrom: formData.get("effectiveFrom"), payBasis: formData.get("payBasis"), rate: formData.get("rate"), note: formData.get("note") ?? "" });
  if (!parsed.success) redirect("/admin/payroll?error=validation");
  const { supabase, tenantId } = await payrollContext();
  const { error } = await supabase.rpc("save_employee_compensation", { p_tenant_id: tenantId, p_employee_id: parsed.data.employeeId, p_effective_from: parsed.data.effectiveFrom, p_pay_basis: parsed.data.payBasis, p_rate_cents: toCents(parsed.data.rate), p_note: parsed.data.note });
  revalidatePath("/admin/payroll"); finish(error, "saved=compensation");
}
export async function saveStatutoryProfile(formData: FormData) {
  const parsed = statutoryProfileSchema.safeParse({
    employeeId: formData.get("employeeId"), effectiveFrom: formData.get("effectiveFrom"),
    laborInsuredSalary: formData.get("laborInsuredSalary"), employmentInsuredSalary: formData.get("employmentInsuredSalary"),
    healthInsuredSalary: formData.get("healthInsuredSalary"), healthDependentCount: formData.get("healthDependentCount"),
    pensionSalary: formData.get("pensionSalary"), pensionVoluntaryRate: formData.get("pensionVoluntaryRate"),
    incomeTaxWithholding: formData.get("incomeTaxWithholding"), note: formData.get("note") ?? "",
  });
  if (!parsed.success) redirect("/admin/payroll?error=statutory-profile");
  const { supabase, tenantId } = await payrollContext();
  const data = parsed.data;
  const taxMethod = formData.get("taxMethod");
  if (taxMethod !== null && taxMethod !== "manual") {
    const tax = incomeTaxCalculationSchema.safeParse({
      year: formData.get("taxYear"), monthlyTaxableSalary: formData.get("taxMonthlySalary"),
      method: taxMethod, dependents: formData.get("taxDependentCount"),
    });
    if (!tax.success) redirect("/admin/payroll?error=income-tax");
    try {
      const input = { year: tax.data.year, monthlyTaxableSalaryCents: toCents(tax.data.monthlyTaxableSalary), method: tax.data.method, dependents: tax.data.dependents };
      data.incomeTaxWithholding = String(calculateMonthlyIncomeTax(input) / 100);
      data.note = [data.note, incomeTaxCalculationNote(input)].filter(Boolean).join("\n");
    } catch {
      redirect("/admin/payroll?error=income-tax");
    }
    if (data.note.length > 500) redirect("/admin/payroll?error=income-tax");
  }
  if (formData.get("insuranceSetupVersion") === "1") {
    const setup = insuranceSetupSchema.safeParse({
      salary: formData.get("insuranceMonthlySalary"), referenceSalary: formData.get("referenceSalary"),
      occupationSalary: formData.get("occupationInsuredSalary"), occupationRate: formData.get("occupationInsuranceRate"),
      partTime: formData.get("partTime") === "1", taxMethod,
      taxDependents: formData.get("taxDependentCount") ?? "0", taxYear: formData.get("taxYear") ?? data.effectiveFrom.slice(0, 4),
    });
    const rules = insuranceRulesForYear(Number(data.effectiveFrom.slice(0, 4)));
    if (!setup.success || !rules) redirect("/admin/payroll?error=insurance-grade");
    const values = setup.data;
    const laborOptions = values.partTime ? rules.partTimeLaborGrades : rules.laborGrades;
    const employmentOptions = values.partTime ? rules.partTimeEmploymentGrades : rules.employmentGrades;
    const gradeChecks: [string, number[]][] = [
      [data.laborInsuredSalary, laborOptions], [data.employmentInsuredSalary, employmentOptions],
      [data.healthInsuredSalary, rules.healthGrades], [data.pensionSalary, rules.pensionGrades],
      [values.occupationSalary, rules.occupationGrades], [values.referenceSalary, rules.referenceGrades],
    ];
    if (gradeChecks.some(([value, options]) => Number(value) !== 0 && !options.includes(Number(value)))) redirect("/admin/payroll?error=insurance-grade");
    if (toCents(values.salary) >= rules.minimumMonthlyWage * 100 && Number(data.pensionSalary) > 0 && Number(data.pensionSalary) < Math.min(150000, Math.max(Number(data.laborInsuredSalary), Number(data.employmentInsuredSalary), Number(data.healthInsuredSalary), Number(values.occupationSalary)))) redirect("/admin/payroll?error=insurance-grade");
    data.note = [data.note, insuranceSetupNote({
      v: 1, i: rules.year, s: toCents(values.salary), c: toCents(values.referenceSalary), o: toCents(values.occupationSalary),
      r: Math.round(values.occupationRate * 10000), p: values.partTime,
      t: values.taxMethod, d: values.taxDependents, y: values.taxYear,
      ...(values.taxMethod !== "manual" && formData.get("taxSalaryOverridden") === "1" ? { a: toCents(String(formData.get("taxMonthlySalary"))) } : {}),
    })].filter(Boolean).join("\n");
    if (data.note.length > 500) redirect("/admin/payroll?error=insurance-grade");
  }
  const { error } = await supabase.rpc("save_employee_statutory_profile", {
    p_tenant_id: tenantId, p_employee_id: data.employeeId, p_effective_from: data.effectiveFrom,
    p_labor_insured_salary_cents: toCents(data.laborInsuredSalary),
    p_employment_insured_salary_cents: toCents(data.employmentInsuredSalary),
    p_health_insured_salary_cents: toCents(data.healthInsuredSalary), p_health_dependent_count: data.healthDependentCount,
    p_pension_salary_cents: toCents(data.pensionSalary), p_pension_voluntary_rate_ppm: percentageToPpm(data.pensionVoluntaryRate),
    p_income_tax_withholding_cents: toCents(data.incomeTaxWithholding), p_note: data.note,
  });
  revalidatePath("/admin/payroll"); finish(error, "saved=statutory-profile");
}
export async function saveLeavePayRule(formData: FormData) {
  const parsed = leavePayRuleSchema.safeParse({
    leaveTypeId: formData.get("leaveTypeId"), effectiveFrom: formData.get("effectiveFrom"),
    paidRatio: formData.get("paidRatio"), note: formData.get("note"),
  });
  if (!parsed.success) redirect("/admin/payroll?error=leave-rule");
  const { supabase, tenantId } = await payrollContext();
  const { error } = await supabase.rpc("save_leave_pay_rule", {
    p_tenant_id: tenantId, p_leave_type_id: parsed.data.leaveTypeId, p_effective_from: parsed.data.effectiveFrom,
    p_paid_ratio_ppm: percentageToPpm(parsed.data.paidRatio), p_note: parsed.data.note,
  });
  revalidatePath("/admin/payroll"); finish(error, "saved=leave-rule");
}
export async function createPeriod(formData: FormData) {
  const parsed = payrollPeriodSchema.safeParse({ periodMonth: formData.get("periodMonth"), payDate: formData.get("payDate") });
  if (!parsed.success) redirect("/admin/payroll?error=validation");
  const { supabase, tenantId } = await payrollContext();
  const { error } = await supabase.rpc("create_payroll_period", { p_tenant_id: tenantId, p_period_month: `${parsed.data.periodMonth}-01`, p_pay_date: parsed.data.payDate });
  revalidatePath("/admin/payroll"); finish(error, "saved=period");
}
export async function calculateDraft(formData: FormData) {
  const parsed = payrollIdSchema.safeParse({ periodId: formData.get("periodId") }); if (!parsed.success) redirect("/admin/payroll?error=validation");
  const { supabase, tenantId } = await payrollContext(); const { error } = await supabase.rpc("calculate_payroll_draft", { p_tenant_id: tenantId, p_period_id: parsed.data.periodId });
  revalidatePath("/admin/payroll");
  redirect(`/admin/payroll?period=${parsed.data.periodId}&${error ? `error=${advanceSettlementError(error.message) ?? "1"}` : "saved=calculated"}`);
}
export async function reviewPeriod(formData: FormData) {
  const parsed = payrollReviewSchema.safeParse({ periodId: formData.get("periodId"), reviewNote: formData.get("reviewNote") });
  if (!parsed.success) redirect("/admin/payroll?error=review");
  const { supabase, tenantId } = await payrollContext();
  const { error } = await supabase.rpc("review_payroll_period", { p_tenant_id: tenantId, p_period_id: parsed.data.periodId, p_review_note: parsed.data.reviewNote });
  revalidatePath("/admin/payroll");
  if (error?.message.includes("hourly payroll missing attendance calculations")) redirect("/admin/payroll?error=attendance");
  if (error) {
    const code = advanceSettlementError(error.message) ?? (/unresolved blockers|compensation missing/.test(error.message) ? "blockers" : "1");
    redirect(`/admin/payroll?period=${parsed.data.periodId}&error=${code}`);
  }
  redirect(`/admin/payroll/${parsed.data.periodId}/sign`);
}
export async function changePeriodStatus(formData: FormData) {
  const parsed = payrollStatusSchema.safeParse({ periodId: formData.get("periodId"), status: formData.get("status") }); if (!parsed.success) redirect("/admin/payroll?error=validation");
  const { supabase, tenantId } = await payrollContext(); const { error } = await supabase.rpc("set_payroll_period_status", { p_tenant_id: tenantId, p_period_id: parsed.data.periodId, p_status: parsed.data.status });
  revalidatePath("/admin/payroll"); revalidatePath("/payslips");
  if (error?.message.includes("hourly payroll missing attendance calculations")) redirect("/admin/payroll?error=attendance");
  redirect(`/admin/payroll?period=${parsed.data.periodId}&${error ? `error=${advanceSettlementError(error.message) ?? "1"}` : "saved=status"}`);
}

export async function setPayrollParticipation(formData: FormData) {
  const parsed = z.object({ employeeId: z.uuid(), included: z.enum(["yes", "no"]), reason: z.string().trim().min(5).max(200), periodId: z.uuid().optional() }).safeParse({
    employeeId: formData.get("employeeId"), included: formData.get("included"), reason: formData.get("reason"), periodId: formData.get("periodId") || undefined,
  });
  if (!parsed.success) redirect("/admin/payroll?error=participation-input");
  const { supabase, tenantId } = await payrollContext();
  const { error } = await supabase.rpc("set_employee_payroll_participation", { p_tenant_id: tenantId,
    p_employee_id: parsed.data.employeeId, p_included: parsed.data.included === "yes", p_reason: parsed.data.reason });
  const query = new URLSearchParams();
  if (parsed.data.periodId) query.set("period", parsed.data.periodId);
  if (error) query.set("error", /nonzero or manual/.test(error.message) ? "participation-amount" : /reviewed payroll/.test(error.message) ? "participation-reviewed" : "1");
  else query.set("saved", "participation");
  revalidatePath("/admin/payroll");
  redirect(`/admin/payroll?${query}`);
}
