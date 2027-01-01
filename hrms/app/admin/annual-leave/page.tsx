import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AnnualLeaveLedger } from "@/app/requests/annual-leave-ledger";
import { getAdminShellContext } from "@/lib/admin";
import { getAnnualLeaveLedger } from "@/lib/annual-leave-ledger";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { annualLeavePeriodEnd, formatAnnualLeaveMinutes, parseAnnualLeaveBalance } from "@/lib/work-request-contract";

export const dynamic = "force-dynamic";

export default async function AdminAnnualLeavePage({ searchParams }: {
  searchParams: Promise<{ employee?: string }>;
}) {
  const admin = await getAdminShellContext();
  if (!admin?.permissions.requests && !admin?.permissions.employees) redirect("/");
  const { employee: selectedId } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: employees, error: employeesError } = await supabase.from("employees")
    .select("id, employee_no, full_name, hire_date")
    .eq("tenant_id", admin.tenantId).in("status", ["active", "on_leave"]).order("employee_no");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
  const balanceResults = await Promise.all((employees ?? []).map(async (employee) => {
    const { data, error } = await supabase.rpc("get_annual_leave_balance", {
      p_tenant_id: admin.tenantId, p_employee_id: employee.id, p_as_of: today,
    });
    return { employee, balance: parseAnnualLeaveBalance(data), error };
  }));
  const selected = selectedId ? balanceResults.find((row) => row.employee.id === selectedId) : balanceResults[0];
  let ledger = null;
  let ledgerError = false;
  if (selected?.balance.configured && !selected.error) {
    try {
      ledger = await getAnnualLeaveLedger(supabase, admin.tenantId, selected.employee.id);
    } catch {
      ledgerError = true;
    }
  }

  return <>
    <header className="admin-page-header"><div><span className="admin-eyebrow">ANNUAL LEAVE</span><h1>員工法定特休</h1><p>每位員工的週年制額度、截止日及已核准扣抵紀錄。</p></div></header>
    {employeesError ? <div className="admin-empty"><strong>員工資料讀取失敗</strong></div> : !balanceResults.length ? <div className="admin-empty"><CalendarDays size={28} /><strong>目前沒有在職員工</strong></div> : <>
      <section aria-label="員工特休餘額" className="leave-balance-grid annual-staff-grid">
        {balanceResults.map(({ employee, balance, error }) => {
          const currentGrant = balance.grants.find((grant) => grant.periodStart <= today && grant.periodEndExclusive > today);
          return <Link className={selected?.employee.id === employee.id ? "annual-staff-card selected" : "annual-staff-card"} href={`/admin/annual-leave?employee=${employee.id}`} key={employee.id}>
            <span>{employee.employee_no} · {employee.full_name}</span>
            {error ? <strong>讀取失敗</strong> : balance.configured ? <>
              <strong>剩餘 {formatAnnualLeaveMinutes(balance.availableMinutes, balance.standardDayMinutes)}</strong>
              <small>法定取得 {currentGrant?.grantedDays ?? 0} 天 · 已核准扣抵 {formatAnnualLeaveMinutes(balance.usedMinutes, balance.standardDayMinutes)}</small>
              <small>截止日 {currentGrant ? annualLeavePeriodEnd(currentGrant.periodEndExclusive) : "尚未取得"} · 待審 {formatAnnualLeaveMinutes(balance.pendingMinutes, balance.standardDayMinutes)}</small>
            </> : <><strong>尚未啟用</strong><small>週年制法定特休尚未設定</small></>}
          </Link>;
        })}
      </section>
      {selected ? <section className="annual-staff-detail">
        <header><h2>{selected.employee.full_name} · 特休台帳</h2><p>到職日 {selected.employee.hire_date}；特休批次於到職週年日前一日截止。</p></header>
        {selected.error ? <div className="admin-empty"><strong>特休餘額暫時無法讀取</strong></div>
          : ledgerError ? <div className="admin-empty"><strong>核准扣抵明細暫時無法讀取</strong></div>
          : ledger ? <AnnualLeaveLedger balance={selected.balance} ledger={ledger} />
          : <div className="admin-empty"><strong>尚無法定特休台帳</strong></div>}
      </section> : null}
    </>}
  </>;
}
