import { nationalHolidayDailyWageCents } from "@/lib/payroll-adjustment-presets";
import { PayrollEntries } from "./entries";
import type { PayrollEntryDisplay } from "@/lib/payroll-adjustments";
import { Banknote, Calculator, Settings } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { formatMoney, payBasisLabels, payrollStatusLabels } from "@/lib/payroll-contract";
import { ppmToPercentage } from "@/lib/operations-settings";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import {
  calculateDraft, changePeriodStatus, createPeriod,
  reviewPeriod, saveCompensation, saveLeavePayRule, setPayrollParticipation,
} from "./actions";
import { ConfirmSubmit } from "./confirm-submit";
import { StatutoryProfileForm } from "./statutory-profile-form";

export const dynamic = "force-dynamic";

const errors: Record<string, string> = {
  "participation-input": "請選擇員工、是否計薪，並填寫至少 5 字的設定原因。",
  "participation-amount": "此員工草稿已有薪資金額或人工調整，請先核對並處理，無法直接排除計薪。",
  "participation-reviewed": "此員工有已完成核對的薪資，請先退回草稿再變更計薪設定。",
  blockers: "仍有員工資料未完成，請查看下方橘色「阻擋核對」提示。",
  validation: "輸入格式不正確，金額最多兩位小數。",
  review: "請填寫至少 10 個字的核對說明。",
  "statutory-profile": "員工投保／扣繳資料格式不正確。",
  "income-tax": "所得稅試算資料不完整或年度不支援，請確認應稅薪資、稅務身分及扶養人數；目前支援 115、116（2026、2027）年度。",
  "insurance-grade": "請確認月薪與生效年度（115 或 116 年）的投保級距、職災費率及生效日，備註請勿超過 150 字。",
  "leave-rule": "假別給薪比例格式不正確。",
  attendance: "時薪員工仍有排班或打卡日期尚未產生出勤結果；請先完成出勤重算，再重新計算薪資。",
  "advance-duplicate": "同一位員工有人工預支扣項及已付款的預支紀錄。請逐筆比對，移除重複的人工扣項，再重新試算。",
  "advance-unverified": "本期有已付款的預支尚未簽收或完成對帳。請到薪資預支處理後重新試算。",
  "advance-entry": "本期有已付款的預支找不到可結算的員工薪資。請先核對計薪名單和歸屬月份。若確定本期無薪資可結算，可與員工約定後將本期列入金額登記為 0 元，再重新試算。",
  "advance-excess": "本期列入的預支超過員工應領薪資。請核對付款及薪資明細，依雙方約定登記本期列入金額及差額處理方式，再重新試算。",
  "advance-recalculate": "本期的預支紀錄已變更，請重新試算薪資。",
  "1": "操作失敗；請確認薪資設定、員工薪資版本與目前狀態。",
};

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export default async function PayrollPage({ searchParams }: {
  searchParams: Promise<{ saved?: string; error?: string; period?: string }>;
}) {
  const params = await searchParams;
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) redirect("/");
  const supabase = await createSupabaseServerClient();
  const [employeeResult, periodResult, compensationResult, rulesResult, statutoryRulesResult, profileResult, leaveTypeResult, leaveRuleResult] = await Promise.all([
    supabase.from("employees").select("id,employee_no,full_name,payroll_included,payroll_exclusion_reason").eq("tenant_id", workspace.tenantId).order("employee_no"),
    supabase.from("payroll_periods").select("*").eq("tenant_id", workspace.tenantId).order("period_month", { ascending: false }).limit(24),
    supabase.from("employee_compensation_versions").select("*").eq("tenant_id", workspace.tenantId).order("effective_from", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("payroll_rule_versions").select("id,effective_from,version,rules").eq("tenant_id", workspace.tenantId).order("effective_from", { ascending: false }).limit(1),
    supabase.from("payroll_statutory_rule_versions").select("*").eq("tenant_id", workspace.tenantId).order("effective_from", { ascending: false }),
    supabase.from("employee_statutory_profile_versions").select("*").eq("tenant_id", workspace.tenantId).order("effective_from", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("leave_types").select("id,code,name").eq("tenant_id", workspace.tenantId).eq("is_active", true).order("name"),
    supabase.from("leave_pay_rule_versions").select("*").eq("tenant_id", workspace.tenantId).order("effective_from", { ascending: false }).order("created_at", { ascending: false }),
  ]);
  const loadError = employeeResult.error || periodResult.error || compensationResult.error || rulesResult.error || statutoryRulesResult.error || profileResult.error || leaveTypeResult.error || leaveRuleResult.error;
  const employees = employeeResult.data ?? [];
  const periods = periodResult.data ?? [];
  const compensations = compensationResult.data ?? [];
  const profiles = profileResult.data ?? [];
  const leaveTypes = leaveTypeResult.data ?? [];
  const leaveRules = leaveRuleResult.data ?? [];
  const selected = periods.find((period) => period.id === params.period) ?? periods[0];
  const advancesHref = selected ? `/admin/payroll/advances?month=${selected.period_month.slice(0, 7)}` : "/admin/payroll/advances";
  const entryResult = selected
    ? await supabase.from("payroll_entries").select("*").eq("tenant_id", workspace.tenantId).eq("payroll_period_id", selected.id).eq("payroll_excluded", false).order("employee_id")
    : { data: [], error: null };
  const entries = entryResult.data ?? [];
  const itemResult = entries.length
    ? await supabase.from("payroll_items").select("*").eq("tenant_id", workspace.tenantId).in("payroll_entry_id", entries.map((entry) => entry.id)).order("created_at")
    : { data: [], error: null };
  const itemsByEntry = new Map<string, NonNullable<typeof itemResult.data>>();
  for (const item of itemResult.data ?? []) itemsByEntry.set(item.payroll_entry_id, [...(itemsByEntry.get(item.payroll_entry_id) ?? []), item]);
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const latestComp = new Map<string, typeof compensations[number]>();
  for (const compensation of compensations) if (!latestComp.has(compensation.employee_id)) latestComp.set(compensation.employee_id, compensation);
  const latestProfile = new Map<string, typeof profiles[number]>();
  for (const profile of profiles) if (!latestProfile.has(profile.employee_id)) latestProfile.set(profile.employee_id, profile);
  const latestLeaveRule = new Map<string, typeof leaveRules[number]>();
  for (const rule of leaveRules) if (!latestLeaveRule.has(rule.leave_type_id)) latestLeaveRule.set(rule.leave_type_id, rule);
  const hasSettings = Boolean(rulesResult.data?.length);
  const hasStatutorySettings = Boolean(statutoryRulesResult.data?.length);
  const entryDisplays: PayrollEntryDisplay[] = entries.map(entry => {
    const employee = employeeById.get(entry.employee_id);
    const snapshot = objectValue(entry.source_snapshot);
    const attendance = objectValue(snapshot.attendance);
    const disaster = objectValue(snapshot.natural_disaster);
    const compensation = objectValue(snapshot.compensation);
    const attendanceDays = Array.isArray(attendance.days) ? attendance.days : [];
    return {
      id: entry.id, gross_cents: entry.gross_cents, deduction_cents: entry.deduction_cents, net_cents: entry.net_cents,
      items: (itemsByEntry.get(entry.id) ?? []).map(({ id, name, kind, amount_cents, note, source }) => ({ id, name, kind, amount_cents, note, source })),
      employeeName: employee?.full_name ?? String(snapshot.employee_name ?? "未知員工"),
      employeeNo: employee?.employee_no ?? String(snapshot.employee_no ?? "—"),
      actualMinutes: Number(attendance.actual_minutes ?? 0),
      approvedOvertimeCents: Number(snapshot.approved_overtime_amount_cents ?? 0) + (itemsByEntry.get(entry.id) ?? [])
        .filter(item => item.code === "REST_DAY_OVERTIME").reduce((sum, item) => sum + item.amount_cents, 0),
      restDayWarnings: Array.isArray(snapshot.rest_day_warnings) ? snapshot.rest_day_warnings.map(String) : [],
      exceptionCount: Number(attendance.exception_count ?? 0),
      missingHourlyAttendance: compensation.pay_basis === "hourly" && attendanceDays.length === 0,
      disasterUnissuedCents: Number(disaster.unissued_amount_cents ?? 0),
      partialPeriod: snapshot.partial_period === true,
      blockers: Array.isArray(snapshot.payroll_blockers) ? snapshot.payroll_blockers.map(String) : [],
      dailyWageCents: nationalHolidayDailyWageCents(compensation),
      payBasis: typeof compensation.pay_basis === "string" ? compensation.pay_basis : null,
      idempotencyKey: crypto.randomUUID(),
    };
  });

  return <>
    <header className="admin-page-header"><div><span className="admin-eyebrow">PAYROLL DRAFT</span><h1>薪資管理</h1><p>每次試算保留來源快照與人工調整；完成逐筆核對後，由員工逐人核對領薪並簽收，簽收後才發布給該員工。</p></div>
      <div className="payroll-actions"><Link className="admin-button" href="/admin/payroll/advances"><Banknote size={15}/> 薪資預支</Link><Link className="admin-button ghost" href="/admin/settings"><Settings size={15}/> 薪資週期設定</Link></div>
    </header>
    {params.saved ? <div className="admin-success">{params.saved === "participation" ? "計薪名單已更新；不計薪人員不納入草稿與簽收。恢復計薪後請重新試算。" : "薪資資料已更新。"}</div> : null}
    {typeof params.error === "string" ? <div className="admin-form-error" role="alert">{errors[params.error] ?? errors["1"]}
      {params.error.startsWith("advance-") ? <> <Link className="attendance-detail-link" href={advancesHref}>查看本期預支紀錄</Link></> : null}
    </div> : null}
    {loadError || entryResult.error || itemResult.error ? <div className="admin-form-error">薪資資料讀取失敗，請確認資料庫版本已完成更新。</div> : null}
    {!hasSettings ? <div className="attendance-recalc-alert"><Settings size={20}/><div><strong>尚未建立薪資週期設定</strong><p>請先設定結算日與發薪日，系統才允許建立薪資月份。</p></div></div> : null}
    {!hasStatutorySettings ? <div className="attendance-recalc-alert"><Calculator size={20}/><div><strong>尚未建立法定扣款與加班規則</strong><p>可先建立草稿，但完成設定前不能核對或發布薪資。</p></div></div> : null}

    <section className="admin-panel payroll-setup payroll-participation"><header><div><span className="admin-eyebrow">PAYROLL PARTICIPATION</span><h2>計薪名單</h2><p>老闆或僅管理帳號可設為不計薪，後續各期沿用。已發布薪資不受影響；草稿已有金額或人工調整時，需先核對處理。</p></div></header>
      <form action={setPayrollParticipation}>
        {selected ? <input type="hidden" name="periodId" value={selected.id}/> : null}
        <label>計薪人員<select name="employeeId" defaultValue="" required><option value="" disabled>選擇員工</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.employee_no} · {employee.full_name}{employee.payroll_included ? "" : "（不計薪）"}</option>)}</select></label>
        <label>是否計薪<select name="included" defaultValue="no"><option value="no">不計薪</option><option value="yes">納入計薪</option></select></label>
        <label>設定原因<input name="reason" minLength={5} maxLength={200} placeholder="例如：老闆娘，不需要計薪" required/></label>
        <button className="admin-button">儲存計薪設定</button>
      </form><div className="payroll-chip-list">{employees.filter(employee => !employee.payroll_included).map(employee => <span key={employee.id}>{employee.employee_no} · {employee.full_name} · 不計薪{employee.payroll_exclusion_reason ? `：${employee.payroll_exclusion_reason}` : ""}</span>)}</div>
    </section>

    <section className="admin-panel payroll-setup"><header><div><span className="admin-eyebrow">COMPENSATION</span><h2>員工薪資版本</h2><p>變更薪資時請建立新的生效日版本，歷史版本不會被覆寫。</p></div></header><form action={saveCompensation}>
      <label>員工<select name="employeeId" required defaultValue=""><option value="" disabled>選擇員工</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employee_no} · {employee.full_name}</option>)}</select></label>
      <label>生效日<input name="effectiveFrom" type="date" required/></label>
      <label>薪資制度<select name="payBasis" defaultValue="monthly"><option value="monthly">月薪</option><option value="hourly">時薪</option></select></label>
      <label>薪資／時薪（元）<input name="rate" type="number" min="0" max="10000000" step="0.01" required/></label>
      <label>備註<input name="note" maxLength={200}/></label>
      <button className="admin-button">儲存版本</button>
    </form><div className="payroll-chip-list">{employees.map((employee) => { const compensation = latestComp.get(employee.id); const cents = compensation?.pay_basis === "hourly" ? compensation.hourly_rate_cents : compensation?.monthly_base_cents; return <span key={employee.id}>{employee.employee_no} {employee.full_name}：{!employee.payroll_included ? "不計薪" : compensation ? `${payBasisLabels[compensation.pay_basis as keyof typeof payBasisLabels]} ${formatMoney(cents ?? 0)}（${compensation.effective_from} 起）` : "待設定"}</span>; })}</div></section>

    <section className="admin-panel payroll-setup"><header><div><span className="admin-eyebrow">INSURANCE & TAX</span><h2>員工投保與扣繳版本</h2><p>輸入月薪，自動換算投保級距，直接看公司與員工各要付多少。特殊情況再展開進階設定。</p></div></header>
      <StatutoryProfileForm employees={employees}
        compensations={compensations.map(item => ({ employeeId: item.employee_id, effectiveFrom: item.effective_from, monthlySalaryCents: item.pay_basis === "monthly" ? item.monthly_base_cents : null }))}
        profiles={profiles.map(item => ({ employeeId: item.employee_id, effectiveFrom: item.effective_from, labor: item.labor_insured_salary_cents, employment: item.employment_insured_salary_cents, health: item.health_insured_salary_cents, pension: item.pension_salary_cents, healthDependentCount: item.health_dependent_count, pensionVoluntaryRatePpm: item.pension_voluntary_rate_ppm, incomeTaxCents: item.income_tax_withholding_cents, note: item.note }))}
        rateVersions={(statutoryRulesResult.data ?? []).map(item => ({ effectiveFrom: item.effective_from, labor: item.labor_insurance_rate_ppm, laborEmployeeShare: item.labor_employee_share_ppm, employment: item.employment_insurance_rate_ppm, employmentEmployeeShare: item.employment_employee_share_ppm, health: item.health_insurance_rate_ppm, healthEmployeeShare: item.health_employee_share_ppm, pensionEmployer: item.pension_employer_rate_ppm }))}
        today={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}/>
    <div className="payroll-chip-list">{employees.map((employee) => { const profile = latestProfile.get(employee.id); return <span key={employee.id}>{employee.employee_no} {employee.full_name}：{!employee.payroll_included ? "不計薪" : profile ? `勞保 ${formatMoney(profile.labor_insured_salary_cents)} · 健保 ${formatMoney(profile.health_insured_salary_cents)} · 眷口 ${profile.health_dependent_count} · 自提 ${ppmToPercentage(profile.pension_voluntary_rate_ppm)}%（${profile.effective_from} 起）` : "待設定"}</span>; })}</div></section>

    <section className="admin-panel payroll-setup"><header><div><span className="admin-eyebrow">LEAVE PAY</span><h2>假別給薪比例</h2><p>每個假別都必須明確設定 0–100%；核准請假才會依比例連動薪資。</p></div></header><form action={saveLeavePayRule}>
      <label>假別<select name="leaveTypeId" required defaultValue=""><option value="" disabled>選擇假別</option>{leaveTypes.map((leaveType) => <option key={leaveType.id} value={leaveType.id}>{leaveType.name}</option>)}</select></label>
      <label>生效日<input name="effectiveFrom" type="date" required/></label>
      <label>給薪比例（%）<input name="paidRatio" type="number" min="0" max="100" step="0.0001" required/></label>
      <label>規則依據<input name="note" minLength={5} maxLength={500} placeholder="例如：事假不給薪" required/></label>
      <button className="admin-button">儲存假別規則</button>
    </form><div className="payroll-chip-list">{leaveTypes.map((leaveType) => { const rule = latestLeaveRule.get(leaveType.id); return <span key={leaveType.id}>{leaveType.name}：{rule ? `${ppmToPercentage(rule.paid_ratio_ppm)}%（${rule.effective_from} 起）` : "待設定"}</span>; })}</div></section>

    <section className="admin-panel payroll-setup"><header><div><span className="admin-eyebrow">PERIOD</span><h2>建立薪資月份</h2><p>結算區間與預設發薪日由當時生效的後台設定計算；可個別指定發薪日。</p></div></header><form action={createPeriod}>
      <label>薪資月份<input name="periodMonth" type="month" required/></label>
      <label>發薪日（留空採設定）<input name="payDate" type="date"/></label>
      <button className="admin-button" disabled={!hasSettings}><Banknote size={15}/> 建立草稿</button>
    </form></section>

    {periods.length ? <nav className="payroll-period-tabs" aria-label="薪資月份">{periods.map((period) => <Link className={selected?.id === period.id ? "active" : undefined} href={`/admin/payroll?period=${period.id}`} key={period.id}>{period.period_month.slice(0, 7)}<small>{payrollStatusLabels[period.status]}</small></Link>)}</nav> : null}

    {selected ? <section className="admin-panel payroll-period"><header><div><span className="admin-eyebrow">SELECTED PERIOD</span><h2>{selected.period_month.slice(0, 7)} · {payrollStatusLabels[selected.status]}</h2><p>結算 {selected.period_start} 至 {selected.period_end} · 發薪 {selected.pay_date ?? "待設定"}</p>{selected.review_note ? <small>核對紀錄：{selected.review_note}</small> : null}</div><div className="payroll-actions">
      {selected.status === "draft" ? <form action={calculateDraft}><input type="hidden" name="periodId" value={selected.id}/><button className="admin-button"><Calculator size={15}/> {entries.length ? "重新試算" : "開始試算"}</button></form> : null}
      {selected.status === "reviewed" ? <><form action={changePeriodStatus}><input type="hidden" name="periodId" value={selected.id}/><ConfirmSubmit message="退回草稿後，已簽收的舊版本會保留並標記作廢；重新核對後所有員工須再次簽收。確定退回？" name="status" value="draft">退回草稿</ConfirmSubmit></form>
        <Link className="admin-button" href={`/admin/payroll/${selected.id}/sign`}>逐人領薪簽收</Link></> : null}
      {selected.status === "locked" ? <><span className="status-pill">{selected.receipt_required ? "全員已簽收並發布" : "已鎖定並發布"}</span>{selected.receipt_required ? <Link className="admin-button ghost" href={`/admin/payroll/${selected.id}/sign`}>查看簽收紀錄</Link> : null}</> : null}
    </div></header>
      {selected.attendance_refresh_required ? <div className="attendance-recalc-alert"><Calculator size={20}/><div><strong>出勤已更新，薪資需要重新試算</strong><p>{selected.status === "reviewed" ? "請先退回草稿並重新試算，再重新核對；完成前不能繼續簽收。" : "主管核准的更正已帶入出勤；請按「重新試算」同步工時、例外與薪資項目。"}</p></div></div> : null}
      {!entries.length ? <div className="admin-empty"><strong>尚未試算</strong><p>先確認每位員工薪資版本，再按「開始試算」。</p></div> : <PayrollEntries
        key={`${selected.id}:${selected.calculated_at}:${selected.status}`} entries={entryDisplays}
        editable={selected.status === "draft"} periodLabel={`${selected.period_start} 至 ${selected.period_end}`}
        attendanceRefreshRequired={selected.attendance_refresh_required} showTotal={!entryResult.error}>
        {selected.status === "draft" ? <form action={reviewPeriod} className="payroll-review-form"><input type="hidden" name="periodId" value={selected.id}/><label>核對說明<textarea name="reviewNote" minLength={10} maxLength={1000} placeholder="請記錄已核對的員工、出勤例外、人工加扣項與薪資設定（至少 10 字）" required/></label><button className="admin-button">完成逐筆核對</button></form> : null}
      </PayrollEntries>}
    </section> : null}
  </>;
}
