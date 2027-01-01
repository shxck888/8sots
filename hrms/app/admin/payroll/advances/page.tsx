import Link from "next/link";
import { redirect } from "next/navigation";
import { formatMoney, payrollStatusLabels } from "@/lib/payroll-contract";
import { advanceMonthPattern, advancePaymentLabel, advanceStatus, defaultAdvanceMonth, taipeiCalendarDate } from "@/lib/payroll-advances";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getWorkspaceContext } from "@/lib/workspace";
import { createAdvance } from "./actions";
import { AdvanceForm } from "./advance-form";
import styles from "./advances.module.css";

export const dynamic = "force-dynamic";
const pageSize = 30;

export default async function PayrollAdvancesPage({ searchParams }: {
  searchParams: Promise<{ month?: string; page?: string; view?: string }>;
}) {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManagePayroll) redirect("/");
  const { tenantId } = workspace;
  const supabase = await createSupabaseServerClient();
  const params = await searchParams;
  const today = taipeiCalendarDate(new Date());
  const currentMonth = today.slice(0, 7);
  const [employeeResult, currentPeriod, ruleResult] = await Promise.all([
    supabase.from("employees").select("id,employee_no,full_name")
      .eq("tenant_id", tenantId).eq("payroll_included", true).is("archived_at", null).neq("status", "terminated").order("employee_no"),
    supabase.from("payroll_periods").select("period_month").eq("tenant_id", tenantId)
      .lte("period_start", today).gte("period_end", today).maybeSingle(),
    supabase.from("payroll_rule_versions").select("rules").eq("tenant_id", tenantId).lte("effective_from", `${currentMonth}-01`)
      .order("effective_from", { ascending: false }).order("version", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const rules = ruleResult.data?.rules;
  const closingDay = rules && typeof rules === "object" && !Array.isArray(rules) ? Number(rules.closing_day) : 31;
  const suggestedMonth = currentPeriod.data?.period_month.slice(0, 7) ?? defaultAdvanceMonth(today, closingDay || 31);
  const month = typeof params.month === "string" && advanceMonthPattern.test(params.month) ? params.month : suggestedMonth;
  const page = typeof params.page === "string" && /^[1-9]\d{0,4}$/.test(params.page) ? Number(params.page) : 1;
  const offset = (page - 1) * pageSize;
  const archived = params.view === "archived";
  const monthQuery = `month=${month}${archived ? "&view=archived" : ""}`;
  const advanceQuery = supabase.from("payroll_advances")
    .select("id,employee_name,employee_no,amount_cents,payment_method,paid_at,signed_at,reconcile_at,cancelled_at,prepayment_signature_required,payroll_advance_archives(advance_id)")
    .eq("tenant_id", tenantId).eq("period_month", `${month}-01`);
  const [advances, period] = await Promise.all([
    (archived ? advanceQuery.not("payroll_advance_archives", "is", null) : advanceQuery.is("payroll_advance_archives", null))
      .order("created_at", { ascending: false }).order("id")
      .range(offset, offset + pageSize),
    supabase.from("payroll_periods").select("id,status,period_start,period_end").eq("tenant_id", tenantId).eq("period_month", `${month}-01`).maybeSingle(),
  ]);
  const employees = employeeResult.data ?? [];
  const rows = advances.data ?? [];

  return <>
    <header className="admin-page-header">
      <div><h1>薪資預支</h1><p>員工先簽名確認，主管再付款並登記。已付款的預支會納入對應薪資月份。</p></div>
      <Link className="admin-button ghost" href={period.data ? `/admin/payroll?period=${period.data.id}` : "/admin/payroll"}>返回薪資管理</Link>
    </header>
    <section className={`admin-panel ${styles.panel}`}>
      <header><h2>新增預支</h2></header>
      {employeeResult.error || currentPeriod.error || ruleResult.error ? <p className="admin-form-error" role="alert">預支設定讀取失敗，請重新整理。</p>
        : !employees.length ? <p>目前沒有可預支的計薪員工。</p>
        : <AdvanceForm action={createAdvance} className={styles.create} submitLabel="建立預支並前往簽名">
          <input type="hidden" name="advanceId" value={crypto.randomUUID()}/>
          <label>員工<select name="employeeId" required defaultValue=""><option value="" disabled>選擇員工</option>
            {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.employee_no} · {employee.full_name}</option>)}
          </select></label>
          <label>預支金額（元）<input name="amount" type="number" min="1" max="10000000" step="1" required/></label>
          <label>薪資歸屬月份<input name="periodMonth" type="month" defaultValue={month} required/></label>
          <label>付款方式<select name="paymentMethod" defaultValue="cash"><option value="cash">現金</option><option value="transfer">轉帳</option></select></label>
          <label className={styles.check}><input name="agreed" type="checkbox" required/>已向員工確認本筆預支的結算月份。</label>
        </AdvanceForm>}
    </section>

    <section className={`admin-panel ${styles.panel}`}>
      <header className={styles.historyHeader}>
        <div><h2>{archived ? "已封存預支" : "預支紀錄"}</h2>{period.data ? <p>結算 {period.data.period_start} 至 {period.data.period_end} · {payrollStatusLabels[period.data.status]}</p> : null}</div>
        <form action="/admin/payroll/advances" className={styles.filter}>
          {archived ? <input type="hidden" name="view" value="archived"/> : null}
          <label>薪資月份<input name="month" type="month" defaultValue={month} required/></label>
          <button type="submit" className="admin-button ghost">查看</button>
        </form>
      </header>
      {advances.error || period.error ? <p className="admin-form-error" role="alert">預支紀錄讀取失敗，請重新整理。</p>
        : rows.length === 0 ? <p>{page > 1 ? "這一頁沒有預支紀錄。" : archived ? "本月沒有已封存的預支。" : "這個薪資月份還沒有預支紀錄。"}</p>
        : <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th scope="col">員工</th><th scope="col">金額</th><th scope="col">付款</th><th scope="col">狀態</th><th scope="col">明細</th></tr></thead>
          <tbody>{rows.slice(0, pageSize).map(advance => <tr key={advance.id}>
            <td>{advance.employee_no} · {advance.employee_name}</td>
            <td>{formatMoney(advance.amount_cents)}</td>
            <td>{advancePaymentLabel(advance.payment_method)}{advance.paid_at ? ` · ${taipeiCalendarDate(advance.paid_at)}` : ""}</td>
            <td><span className={`receipt-state${advance.signed_at && advance.paid_at && !advance.cancelled_at ? " signed" : ""}`}>{advanceStatus(advance)}</span></td>
            <td><Link className={styles.textLink} href={`/admin/payroll/advances/${advance.id}`}>查看預支</Link></td>
          </tr>)}</tbody>
        </table></div>}
      <nav className={styles.filter} aria-label="預支紀錄檢視">
        {page > 1 ? <Link className="admin-button ghost" href={`?${monthQuery}&page=${page - 1}`}>上一頁</Link> : null}
        {rows.length > pageSize ? <Link className="admin-button ghost" href={`?${monthQuery}&page=${page + 1}`}>下一頁</Link> : null}
        <Link className={styles.textLink} href={`?month=${month}${archived ? "" : "&view=archived"}`}>
          {archived ? "返回預支紀錄" : "查看已封存"}
        </Link>
      </nav>
    </section>
  </>;
}
