"use client";

import { useState } from "react";

export function InsuredSalaryFields() {
  const [laborSalary, setLaborSalary] = useState("");
  const [employmentSalary, setEmploymentSalary] = useState("");
  const [healthSalary, setHealthSalary] = useState("");
  const [pensionSalary, setPensionSalary] = useState("");

  return <>
    <label>勞保投保薪資（元）<input
      name="laborInsuredSalary" type="number" min="0" max="10000000" step="0.01" required
      value={laborSalary}
      onChange={(event) => {
        const salary = event.target.value;
        setLaborSalary(salary);
        setEmploymentSalary(salary);
        setHealthSalary(salary);
        setPensionSalary(salary);
      }}
    /></label>
    <label>就保投保薪資（元）<input
      name="employmentInsuredSalary" type="number" min="0" max="10000000" step="0.01" required
      value={employmentSalary} onChange={(event) => setEmploymentSalary(event.target.value)}
    /></label>
    <label>健保投保金額（元）<input
      name="healthInsuredSalary" type="number" min="0" max="10000000" step="0.01" required
      value={healthSalary} onChange={(event) => setHealthSalary(event.target.value)}
    /></label>
    <label>勞退提繳工資（元）<input
      name="pensionSalary" type="number" min="0" max="10000000" step="0.01" required
      value={pensionSalary} onChange={(event) => setPensionSalary(event.target.value)}
    /></label>
  </>;
}
