"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/payroll-contract";
import { calculateMonthlyIncomeTax, incomeTaxMethods, type IncomeTaxMethod } from "@/lib/income-tax";
import {
  calculateInsuranceCosts, deriveInsuranceBases, editableProfileNote, gradeForSalary,
  insurancePremium, insuranceRatesForYear, insuranceRulesForYear, moneyInputCents, readInsuranceSetup,
  type InsuranceBases, type InsuranceRates,
} from "@/lib/payroll-insurance";
import { saveStatutoryProfile } from "./actions";

type Employee = { id: string; employee_no: string; full_name: string };
type Compensation = { employeeId: string; effectiveFrom: string; monthlySalaryCents: number | null };
type Profile = Omit<InsuranceBases, "occupation"> & {
  employeeId: string; effectiveFrom: string; healthDependentCount: number;
  pensionVoluntaryRatePpm: number; incomeTaxCents: number; note: string | null;
};
type RateVersion = InsuranceRates & { effectiveFrom: string };
const number = (value: number) => new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 4 }).format(value);

export function StatutoryProfileForm({ employees, compensations, profiles = [], rateVersions = [], today }: {
  employees: Employee[]; compensations: Compensation[]; profiles?: Profile[]; rateVersions?: RateVersion[]; today: string;
}) {
  const [employeeId, setEmployeeId] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const compensation = compensations.find(item => item.employeeId === employeeId && item.effectiveFrom <= effectiveFrom);
  const profile = profiles.find(item => item.employeeId === employeeId && item.effectiveFrom <= effectiveFrom);
  const rates = rateVersions.find(item => item.effectiveFrom <= effectiveFrom);
  const rules = insuranceRulesForYear(Number(effectiveFrom.slice(0, 4)));
  const referenceYear = rules?.year ?? 2027;
  const rateNotice = rates && referenceYear === 2027 && (rates.effectiveFrom < "2027-01-01" || rates.labor !== 120000)
    ? "勞保按 116 年度 12% 試算，其他費率沿用公司最新版本；正式計薪前請建立 116 年度公司費率版本。"
    : rates ? "依公司當期費率計算。" : `目前採 ${referenceYear - 1911} 年度一般受僱者參考費率，正式計薪前需建立公司費率。`;
  return <form action={saveStatutoryProfile} className="insurance-form">
    <div className="insurance-employee-row">
      <label>員工<select name="employeeId" required value={employeeId} onChange={event => setEmployeeId(event.target.value)}>
        <option value="" disabled>選擇員工</option>{employees.map(employee => <option key={employee.id} value={employee.id}>{employee.employee_no} · {employee.full_name}</option>)}
      </select></label>
      <span>{rules ? `${rules.year - 1911} 年度` : "請確認年度"} · 全月試算<br/><small>{effectiveFrom.replaceAll("-", "/")} 起生效，可在進階設定調整</small></span>
    </div>
    <InsuranceEditor key={employeeId} initialSalaryCents={compensation?.monthlySalaryCents ?? null} profile={profile}
      rates={insuranceRatesForYear(referenceYear, rates)} rateNotice={rateNotice} effectiveFrom={effectiveFrom}
      onEffectiveFromChange={setEffectiveFrom} employeeSelected={Boolean(employeeId)}/>
  </form>;
}

function InsuranceEditor({ initialSalaryCents, profile, rates, rateNotice, effectiveFrom, onEffectiveFromChange, employeeSelected }: {
  initialSalaryCents: number | null; profile?: Profile; rates: InsuranceRates; rateNotice: string;
  effectiveFrom: string; onEffectiveFromChange: (value: string) => void; employeeSelected: boolean;
}) {
  const supportedRules = insuranceRulesForYear(Number(effectiveFrom.slice(0, 4)));
  const [lastValidYear, setLastValidYear] = useState(supportedRules?.year ?? 2027);
  const rules = supportedRules ?? insuranceRulesForYear(lastValidYear)!;
  const { year, healthGrades, pensionGrades, laborGrades, employmentGrades,
    partTimeLaborGrades, partTimeEmploymentGrades, occupationGrades, referenceGrades } = rules;
  const previous = readInsuranceSetup(profile?.note);
  const initial = initialSalaryCents ?? previous?.s ?? null;
  const sameInsuranceYear = previous !== null && (previous.i ?? Number(profile?.effectiveFrom.slice(0, 4))) === year;
  const restoreGrades = sameInsuranceYear && previous.s === initial;
  const [salary, setSalary] = useState(initial === null ? "" : String(initial / 100));
  const [partTime, setPartTime] = useState(previous?.p ?? false);
  const [reference, setReference] = useState<number | null>(restoreGrades && previous.c > 0 ? previous.c : null);
  const [overrides, setOverrides] = useState<Partial<InsuranceBases>>(() => {
    if (!profile) return {};
    const result: Partial<InsuranceBases> = {};
    for (const key of ["labor", "employment", "health", "pension"] as const) {
      const options = key === "health" ? healthGrades : key === "pension" ? pensionGrades
        : key === "employment" ? partTime ? partTimeEmploymentGrades : employmentGrades
        : partTime ? partTimeLaborGrades : laborGrades;
      if (profile[key] === 0 || (restoreGrades && options.includes(profile[key] / 100))) result[key] = profile[key];
    }
    if (restoreGrades) result.occupation = previous.o;
    return result;
  });
  const [healthDependents, setHealthDependents] = useState(profile?.healthDependentCount ?? 0);
  const [selfContribution, setSelfContribution] = useState((profile?.pensionVoluntaryRatePpm ?? 0) > 0);
  const [selfRate, setSelfRate] = useState(String((profile?.pensionVoluntaryRatePpm || 60000) / 10000));
  // The accountant's supplied cost table uses 0.21%; allow the unit's approved rate to override it.
  const [occupationRate, setOccupationRate] = useState(String((previous?.r ?? 2100) / 10000));
  const [taxMethod, setTaxMethod] = useState<IncomeTaxMethod | "manual">(previous?.t ?? ((profile?.incomeTaxCents ?? 0) > 0 ? "manual" : "resident-table"));
  const [taxYear, setTaxYear] = useState(String(sameInsuranceYear ? previous.y : year));
  const [taxDependents, setTaxDependents] = useState(String(previous?.d ?? 0));
  const [taxableOverride, setTaxableOverride] = useState<string | null>(restoreGrades && previous.a !== undefined ? String(previous.a / 100) : null);
  const [manualTax, setManualTax] = useState(String((profile?.incomeTaxCents ?? 0) / 100));
  const [note, setNote] = useState(editableProfileNote(profile?.note).slice(0, 150));
  const salaryCents = moneyInputCents(salary);
  const bases: InsuranceBases = { ...deriveInsuranceBases(salaryCents ?? 0, partTime, reference ?? undefined, year), ...overrides };
  const voluntaryPpm = selfContribution && selfRate !== "" ? Math.round(Number(selfRate) * 10000) : 0;
  const occupationPpm = Math.round(Number(occupationRate) * 10000);
  let error = "", pensionDeduction = 0, incomeTax = 0;
  try {
    if (salaryCents === null && salary !== "") throw new Error("請填入有效月薪，最多兩位小數。");
    if (!supportedRules) throw new Error("自動級距支援 115、116（2026、2027）年度，請確認生效日。");
    if (salaryCents !== null && salaryCents >= rules.minimumMonthlyWage * 100 && bases.pension > 0 && bases.pension < Math.min(15000000, Math.max(bases.labor, bases.employment, bases.health, bases.occupation))) throw new Error("勞退提繳工資須至少等於已投保級距，最高以 150,000 元計。");
    if (selfContribution && (selfRate === "" || !Number.isFinite(Number(selfRate)) || Number(selfRate) <= 0 || Number(selfRate) > 6)) throw new Error("員工自提比例請填大於 0、最高 6%。");
    if (occupationRate === "" || !Number.isFinite(occupationPpm) || occupationPpm < 0 || occupationPpm > 1000000) throw new Error("請填入有效的職災費率。");
    pensionDeduction = insurancePremium(bases.pension, voluntaryPpm);
    if (taxMethod === "manual") {
      const value = moneyInputCents(manualTax);
      if (value === null) throw new Error("請填入有效的人工所得稅金額。");
      incomeTax = value;
    } else {
      const taxable = taxableOverride === null ? Math.max(0, (salaryCents ?? 0) - pensionDeduction) : moneyInputCents(taxableOverride);
      if (taxable === null || !/^\d{4}$/.test(taxYear) || !/^\d+$/.test(taxDependents)) throw new Error("請確認所得稅年度、應稅薪資與扶養人數。");
      incomeTax = calculateMonthlyIncomeTax({ year: Number(taxYear), monthlyTaxableSalaryCents: taxable, method: taxMethod, dependents: Number(taxDependents) });
    }
  } catch (cause) { error = cause instanceof Error ? cause.message : "無法試算，請確認設定。"; }
  let costs: ReturnType<typeof calculateInsuranceCosts> | null = null;
  if (!error && salaryCents !== null) {
    try { costs = calculateInsuranceCosts({ bases, rates, occupationRatePpm: occupationPpm, healthDependentCount: healthDependents, pensionVoluntaryRatePpm: voluntaryPpm, incomeTaxCents: incomeTax }); }
    catch (cause) { error = cause instanceof Error ? cause.message : "無法計算保費。"; }
  }
  const amount = (value?: number) => costs && value !== undefined ? formatMoney(value) : "—";
  const clearOverrides = () => setOverrides(current => Object.fromEntries(Object.entries(current).filter(([, value]) => value === 0)));
  function changeEffectiveDate(value: string) {
    const next = insuranceRulesForYear(Number(value.slice(0, 4)));
    if (next && next.year !== lastValidYear) {
      setReference(null);
      clearOverrides();
      if (taxYear === String(lastValidYear)) setTaxYear(String(next.year));
      setLastValidYear(next.year);
    }
    onEffectiveFromChange(value);
  }
  const taxableSalary = taxableOverride ?? String(Math.max(0, (salaryCents ?? 0) - pensionDeduction) / 100);
  const displayedGrade = gradeForSalary(salaryCents ?? 0, partTime ? referenceGrades : healthGrades);
  const fields: { key: keyof InsuranceBases; name: string; label: string; grades: number[] }[] = [
    { key: "labor", name: "laborInsuredSalary", label: "勞保投保薪資（元）", grades: partTime ? partTimeLaborGrades : laborGrades },
    { key: "employment", name: "employmentInsuredSalary", label: "就保投保薪資（元）", grades: partTime ? partTimeEmploymentGrades : employmentGrades },
    { key: "health", name: "healthInsuredSalary", label: "健保投保金額（元）", grades: healthGrades },
    { key: "occupation", name: "occupationInsuredSalary", label: "職災投保薪資（元）", grades: occupationGrades },
    { key: "pension", name: "pensionSalary", label: "勞退提繳工資（元）", grades: pensionGrades },
  ];
  return <>
    <input type="hidden" name="insuranceSetupVersion" value="1"/><input type="hidden" name="referenceSalary" value={(reference ?? 0) / 100}/>
    <input type="hidden" name="incomeTaxWithholding" value={incomeTax / 100}/>
    <input type="hidden" name="taxSalaryOverridden" value={taxableOverride === null ? "0" : "1"}/>
    <div className="insurance-basic-grid">
      <label>每月薪資（元）<input name="insuranceMonthlySalary" type="number" min="0" max="10000000" step="0.01" required placeholder="例如 49000" value={salary} onChange={event => { setSalary(event.target.value); setReference(null); clearOverrides(); setTaxableOverride(null); }}/><small>帶入既有月薪，也可修改來試算投保費用</small></label>
      <label>薪資級距（可調）<select aria-label="薪資級距（可調）" value={reference ?? "auto"} onChange={event => { setReference(event.target.value === "auto" ? null : Number(event.target.value)); clearOverrides(); }}>
        <option value="auto">自動 · {number(displayedGrade / 100)} 元</option>{(partTime ? referenceGrades : healthGrades).map(value => <option key={value} value={value * 100}>{number(value)} 元</option>)}
      </select><small>各保險依自己的上限換算，不直接複製月薪</small></label>
      <div className="insurance-self-choice"><span>員工要勞退自提嗎？</span><label className="insurance-checkbox"><input type="checkbox" checked={selfContribution} onChange={event => setSelfContribution(event.target.checked)}/>要自提，從員工薪資扣除</label>
        {selfContribution ? <label className="insurance-self-rate">自提比例（%）<input name="pensionVoluntaryRate" aria-label="員工勞退自提（%）" type="number" min="0.0001" max="6" step="0.0001" required value={selfRate} onChange={event => setSelfRate(event.target.value)}/></label> : <><input name="pensionVoluntaryRate" type="hidden" value="0"/><small>目前不自提；公司仍另負擔 {number(rates.pensionEmployer / 10000)}%</small></>}
      </div>
    </div>
    <div className="insurance-grade-strip" aria-label="自動換算投保級距">{fields.map(field => <span key={field.key}>{field.label.split("（")[0]} <b>{number(bases[field.key] / 100)}</b></span>)}</div>
    {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
    <div className="insurance-cost-grid" aria-live="polite">
      <section className="insurance-cost-card employer" aria-label="雇主負擔明細"><header><span>公司額外負擔</span><strong>{amount(costs?.employerTotal)}</strong><small>每月保費＋公司勞退</small></header><dl>
        <CostRow label="勞工保險" detail={`${number(rates.labor / 10000)}% × 公司 70%`} amount={amount(costs?.employer.labor)}/>
        <CostRow label="就業保險" detail={`${number(rates.employment / 10000)}% × 公司 70%`} amount={amount(costs?.employer.employment)}/>
        <CostRow label="職業災害保險" detail={`公司全額負擔 · ${occupationRate}%`} amount={amount(costs?.employer.occupation)}/>
        <CostRow label="全民健康保險" detail="公司 60% · 平均眷口 0.56 人" amount={amount(costs?.employer.health)}/>
        <CostRow label="勞退提繳" detail={`公司另提 ${number(rates.pensionEmployer / 10000)}%`} amount={amount(costs?.employer.pension)}/>
      </dl><footer><span>月薪＋上述公司負擔</span><b>{amount(costs && salaryCents !== null ? salaryCents + costs.employerTotal : undefined)}</b></footer></section>
      <section className="insurance-cost-card employee" aria-label="員工自付明細"><header><span>員工自付與扣繳</span><strong>{amount(costs?.employeeTotal)}</strong><small>從每月薪資扣除</small></header><dl>
        <CostRow label="勞工保險" detail={`員工負擔 ${number(rates.laborEmployeeShare / 10000)}%`} amount={amount(costs?.employee.labor)}/>
        <CostRow label="就業保險" detail={`員工負擔 ${number(rates.employmentEmployeeShare / 10000)}%`} amount={amount(costs?.employee.employment)}/>
        <CostRow label="全民健康保險" detail={`本人${healthDependents ? `＋${healthDependents} 位眷屬` : "，無眷屬"}`} amount={amount(costs?.employee.health)}/>
        <CostRow label="職業災害保險" detail="由公司全額負擔" amount={amount(costs ? 0 : undefined)}/>
        <CostRow label="勞退自提" detail={selfContribution ? `員工自願提繳 ${selfRate}%` : "不自提"} amount={amount(costs?.employee.pension)}/>
        <CostRow label="所得稅扣繳" detail={taxMethod === "manual" ? "依會計填寫" : incomeTaxMethods[taxMethod]} amount={amount(costs?.employee.incomeTax)}/>
      </dl><footer><span>預估每月實領</span><b>{amount(costs && salaryCents !== null ? salaryCents - costs.employeeTotal : undefined)}</b></footer></section>
    </div>
    <p className="insurance-assumption">{rateNotice}預估實領未包含出勤、加班及其他人工加扣項。</p>
    <details className="insurance-advanced"><summary>進階設定 <span>個別級距、眷屬、稅務與職災費率</span></summary><div className="insurance-advanced-grid">
      <label>生效日<input name="effectiveFrom" type="date" required value={effectiveFrom} onChange={event => changeEffectiveDate(event.target.value)}/></label>
      <label>健保眷口數<select name="healthDependentCount" value={healthDependents} onChange={event => setHealthDependents(Number(event.target.value))}>{[0,1,2,3].map(value => <option key={value} value={value}>{value === 3 ? "3（上限）" : value}</option>)}</select></label>
      <label className="insurance-checkbox"><input name="partTime" type="checkbox" value="1" checked={partTime} onChange={event => { setPartTime(event.target.checked); setReference(null); clearOverrides(); }}/>部分工時，適用較低勞保級距</label>
      {fields.map(field => <label key={field.key}>{field.label}<select name={field.name} value={bases[field.key] / 100} onChange={event => {
        const value = Number(event.target.value) * 100;
        setOverrides(current => ({ ...current, [field.key]: value,
          ...(field.key !== "pension" && (salaryCents ?? 0) >= rules.minimumMonthlyWage * 100 && bases.pension > 0 && value > bases.pension ? { pension: Math.min(value, 15000000) } : {}),
        }));
      }}>
        <option value="0">0（此項未投保／不提繳）</option>{field.grades.map(value => <option key={value} value={value}>{number(value)}</option>)}
      </select></label>)}
      <label>職災費率（%）<input name="occupationInsuranceRate" type="number" min="0" max="100" step="0.0001" required value={occupationRate} onChange={event => setOccupationRate(event.target.value)}/><small>先沿用會計表的 0.21%，可依單位核定費率調整。</small></label>
      <label>所得稅身分與扣繳方式<select name="taxMethod" value={taxMethod} onChange={event => { if (event.target.value === "manual") setManualTax(String(incomeTax / 100)); setTaxMethod(event.target.value as typeof taxMethod); }}>
        {Object.entries(incomeTaxMethods).map(([value,label]) => <option key={value} value={value}>{label}</option>)}<option value="manual">會計人工填寫</option>
      </select></label>
      {taxMethod === "manual" ? <label>每月所得稅扣繳（元）<input type="number" min="0" max="10000000" step="0.01" required value={manualTax} onChange={event => setManualTax(event.target.value)}/></label> : <>
        <label>扣繳年度（西元）<input name="taxYear" type="number" min="1900" max="9999" step="1" required value={taxYear} onChange={event => setTaxYear(event.target.value)}/></label>
        <label>全月應稅薪資（元）<input name="taxMonthlySalary" type="number" min="0" max="10000000" step="0.01" required value={taxableSalary} onChange={event => setTaxableOverride(event.target.value)}/><small>自動扣除勞退自提；免稅項目可再調整，年終獎金另計。</small></label>
        <label>配偶及受扶養親屬人數<input name="taxDependentCount" type="number" min="0" max="99" step="1" required value={taxDependents} onChange={event => setTaxDependents(event.target.value)}/></label>
      </>}
      <label>備註<input name="note" maxLength={150} value={note} onChange={event => setNote(event.target.value)} placeholder="選填"/></label>
    </div><p>所得稅預設依居住者稅額表、無配偶及扶養親屬試算；有既存設定時會沿用。健保眷口與所得稅扶養人數分開計算。</p>
      <p>積欠工資墊償基金依全公司投保薪資合計 × 0.025% 計收；雇主補充保費依公司薪資與健保投保總額差額計算，兩者不攤入上述個人合計。部分月份及特殊身分請依實際繳款單核對。</p>
      <div className="insurance-source-links"><a href={year === 2027 ? "https://www.bli.gov.tw/Files/26684" : "https://www.bli.gov.tw/Files/25661"} target="_blank" rel="noreferrer">勞保級距</a><a href="https://www.bli.gov.tw/0110680.html" target="_blank" rel="noreferrer">116 年就保級距</a><a href={year === 2027 ? "https://www.nhi.gov.tw/ch/cp-20818-66daa-2569-1.html" : "https://www.nhi.gov.tw/ch/cp-19421-f9533-2569-1.html"} target="_blank" rel="noreferrer">健保級距</a><a href={year === 2027 ? "https://www.bli.gov.tw/Files/26719" : "https://www.bli.gov.tw/Files/25709"} target="_blank" rel="noreferrer">勞退級距</a><a href="https://www.ntbca.gov.tw/singlehtml/a15c33c827e4470c9263930ab2087812?cntId=822c27718d4c4cb8beaf536773e81dca" target="_blank" rel="noreferrer">所得稅扣繳表</a></div>
    </details>
    <div className="insurance-save-row"><p>儲存的是本次投保與扣繳設定，薪資版本仍由「員工薪資版本」管理。</p><button className="admin-button" disabled={!employeeSelected || salaryCents === null || Boolean(error)}>儲存投保設定</button></div>
  </>;
}

function CostRow({ label, detail, amount }: { label: string; detail: string; amount: string }) {
  return <div><dt>{label}<small>{detail}</small></dt><dd>{amount}</dd></div>;
}
