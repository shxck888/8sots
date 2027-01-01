import Link from "next/link";
import { redirect } from "next/navigation";
import { CloudRain } from "lucide-react";
import { getWorkspaceContext } from "@/lib/workspace";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { disasterContextSchema } from "@/lib/natural-disaster";
import { taipeiDateKey, formatTaipeiDateTime } from "@/lib/schedule-display";
import { DisasterForm } from "./disaster-form";

export const dynamic = "force-dynamic";

export default async function DisasterDaysPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const workspace = await getWorkspaceContext();
  if (!workspace?.tenantId || !workspace.canManageAttendance || !workspace.canManagePayroll) redirect("/");
  const params = await searchParams;
  const workDate = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "") ? params.date! : taipeiDateKey();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("get_natural_disaster_day", { p_tenant_id: workspace.tenantId, p_work_date: workDate });
  const parsed = disasterContextSchema.safeParse(data);

  return <>
    <header className="admin-page-header"><div><span className="admin-eyebrow">NATURAL DISASTER</span><h1><CloudRain size={26}/> 天災停班</h1><p>依日期逐人設定停班未出勤或照常出勤，連動出勤例外與薪資試算。</p></div><Link className="admin-button ghost" href="/admin/payroll">返回薪資管理</Link></header>
    <section className="admin-panel disaster-panel"><form action="/admin/disaster-days" className="disaster-date-filter"><label>處理日期<input type="date" name="date" defaultValue={workDate} required/></label><button className="admin-button">查詢當日員工</button></form></section>
    <div className="attendance-recalc-alert"><CloudRain size={22}/><div><strong>月薪按「月薪 ÷ 30」計算當日不計發工資</strong><p>僅套用原應出勤、因天災整日未出勤且沒有請假或打卡的員工。有上班或原排休的人維持原規則。員工自願使用特休時，請改選「特休」：扣抵一天特休，當日照常給薪。「店內年假」則照常給薪、不扣法定特休，也不設額度。</p></div></div>
    {error || !parsed.success ? <div className="admin-form-error" role="alert">當日資料讀取失敗，請確認日期後重新查詢。</div> : <section className="admin-panel disaster-panel"><header><div><h2>{workDate} · 員工處理</h2><p>先核對每位員工，再儲存。未設定的人不會自動視為停班或不計發。</p>{parsed.data.day ? <small>最近儲存：{formatTaipeiDateTime(parsed.data.day.created_at)}；再次儲存會保留原版本。</small> : null}</div></header><DisasterForm key={workDate} workDate={workDate} employees={parsed.data.employees} initialName={parsed.data.day?.name ?? "颱風停班"} initialNote={parsed.data.day?.note ?? ""}/></section>}
  </>;
}
