"use client";

import { useState } from "react";
import { calculateMonthlyIncomeTax, incomeTaxMethods, type IncomeTaxMethod } from "@/lib/income-tax";

export function IncomeTaxFields({ monthlySalaryCents, defaultYear }: {
  monthlySalaryCents: number | null;
  defaultYear: number;
}) {
  const [method, setMethod] = useState<IncomeTaxMethod | "manual" | "">("");
  const [year, setYear] = useState(String(defaultYear));
  const [salary, setSalary] = useState(monthlySalaryCents === null ? "" : String(monthlySalaryCents / 100));
  const [dependents, setDependents] = useState("0");
  const [manualTax, setManualTax] = useState("0");
  const automatic = method !== "manual";
  let calculatedTax = "";
  let error = "";
  if (method && method !== "manual") {
    try {
      if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(salary)) throw new Error("請填入全月應稅薪資，最多兩位小數。");
      if (!/^\d{4}$/.test(year)) throw new Error("請填入扣繳年度。");
      if (method === "resident-table" && !/^\d+$/.test(dependents)) throw new Error("請填入配偶及受扶養親屬人數。");
      calculatedTax = String(calculateMonthlyIncomeTax({
        year: Number(year), monthlyTaxableSalaryCents: Math.round(Number(salary) * 100),
        method, dependents: method === "resident-table" ? Number(dependents) : 0,
      }) / 100);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "所得稅試算失敗，請確認輸入。";
    }
  }

  return <>
    <label>所得稅身分與扣繳方式<select name="taxMethod" required value={method} onChange={(event) => {
      const nextMethod = event.target.value as typeof method;
      if (nextMethod === "manual" && calculatedTax !== "") setManualTax(calculatedTax);
      setMethod(nextMethod);
    }}>
      <option value="" disabled>依員工稅務資料選擇</option>
      {Object.entries(incomeTaxMethods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      <option value="manual">會計人工填寫</option>
    </select></label>
    {automatic ? <>
      <label>扣繳年度（西元給付年度）<input name="taxYear" type="number" min="1900" max="9999" step="1" value={year} onChange={(event) => setYear(event.target.value)} required/></label>
      <label>全月應稅薪資（元）<input name="taxMonthlySalary" type="number" min="0" max="10000000" step="0.01" value={salary} onChange={(event) => setSalary(event.target.value)} required/></label>
      {method === "resident-table" ? <label>配偶及受扶養親屬人數<input name="taxDependentCount" type="number" min="0" max="99" step="1" value={dependents} onChange={(event) => setDependents(event.target.value)} required/></label> : <input name="taxDependentCount" type="hidden" value="0"/>}
    </> : null}
    <label>每月所得稅扣繳（元）<input
      name="incomeTaxWithholding" type="number" min="0" max="10000000" step="0.01" required
      value={automatic ? calculatedTax : manualTax} readOnly={automatic}
      onChange={(event) => setManualTax(event.target.value)}
    /></label>
    {error ? <p className="payroll-tax-hint payroll-warning" role="alert">{error}</p> : null}
    <p className="payroll-tax-hint">{automatic
      ? "依所選員工與生效日的月薪版本帶入應稅薪資；時薪制請填當月總額。請扣除免稅項目及勞退自提，年終等非每月給付獎金另計。所得稅扶養人數與健保眷口分開設定。"
      : "依會計核定金額填入，不使用自動試算。"}
      本次金額會存入投保版本，之後薪資或稅務條件異動時，請重新試算並建立新版。需修正金額可改選「會計人工填寫」。
      <a href="https://www.ntbca.gov.tw/singlehtml/a15c33c827e4470c9263930ab2087812?cntId=822c27718d4c4cb8beaf536773e81dca" target="_blank" rel="noreferrer">查看官方 115／116 年度稅額表</a>
    </p>
  </>;
}
