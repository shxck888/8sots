import { formatHoursMinutes } from "@/lib/duration-display";
import { punchActionLabels, punchActionSchema } from "@/lib/punch-flow";
import { AttendanceEvidenceList } from "@/app/attendance/attendance-evidence-list";
import { attendanceEvidenceItems } from "@/lib/attendance-evidence";
import { getApprovedCorrections } from "@/lib/approved-corrections-server";
import { getAutomaticMealRecords } from "@/lib/automatic-meals-server";
import { AlertTriangle, ArrowLeft, Clock3 } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAdminContext } from "@/lib/admin";
import { attendanceExceptionLabels, attendanceStatusLabels } from "@/lib/attendance-contract";
import { punchEventLabels } from "@/lib/punch-contract";
import { formatTaipeiDateTime } from "@/lib/schedule-display";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AttendanceDayDetailPage({ params, searchParams }: {
  params: Promise<{ dayId: string }>;
  searchParams: Promise<{ snapshot?: string }>;
}) {
  const admin = await getAdminContext("attendance.manage");
  if (!admin) redirect("/");
  const { dayId } = await params;
  const supabase = await createSupabaseServerClient();
  const { data: day, error } = await supabase.from("attendance_days").select("*")
    .eq("tenant_id", admin.tenantId).eq("id", dayId).maybeSingle();
  if (error || !day) notFound();
  const view = await searchParams;
  const { data: latestDay } = await supabase.from("attendance_days").select("id")
    .eq("tenant_id", admin.tenantId).eq("employee_id", day.employee_id).eq("work_date", day.work_date)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
  if (latestDay && latestDay.id !== day.id && view.snapshot !== "1") redirect(`/admin/attendance/${latestDay.id}`);

  const [employeeResult, runResult, segmentsResult, exceptionsResult, punchesResult, requestsResult] = await Promise.all([
    supabase.from("employees").select("employee_no, full_name").eq("tenant_id", admin.tenantId).eq("id", day.employee_id).maybeSingle(),
    supabase.from("attendance_calculation_runs").select("calculated_at, date_from, date_to").eq("tenant_id", admin.tenantId).eq("id", day.calculation_run_id).maybeSingle(),
    supabase.from("attendance_segments").select("*").eq("tenant_id", admin.tenantId).eq("attendance_day_id", day.id).order("segment_order"),
    supabase.from("attendance_exceptions").select("*").eq("tenant_id", admin.tenantId).eq("attendance_day_id", day.id).order("created_at"),
    supabase.from("punch_records").select("*").eq("tenant_id", admin.tenantId).eq("employee_id", day.employee_id).eq("work_date", day.work_date).is("voided_at", null).order("occurred_at"),
    supabase.from("punch_correction_requests").select("*").eq("tenant_id", admin.tenantId).eq("employee_id", day.employee_id).eq("work_date", day.work_date).order("requested_at"),
  ]);
  const [automaticMeals, corrections] = await Promise.all([
    getAutomaticMealRecords(admin.tenantId, day.work_date, day.work_date, day.employee_id),
    getApprovedCorrections(admin.tenantId, day.employee_id, day.work_date, day.work_date),
  ]);
  const evidence = attendanceEvidenceItems(punchesResult.data ?? [], automaticMeals, corrections);
  const employee = employeeResult.data;
  const run = runResult.data;

  return (
    <>
      <Link className="admin-back-link" href="/admin/attendance"><ArrowLeft size={16} /> 返回出勤管理</Link>
      {latestDay && latestDay.id !== day.id ? <div className="attendance-recalc-alert">目前檢視歷史出勤快照。<Link href={`/admin/attendance/${latestDay.id}`}>查看最新計算結果</Link></div> : null}
      <header className="admin-page-header"><div><span className="admin-eyebrow">ATTENDANCE DAY</span><h1>{day.work_date} · {employee?.full_name ?? "未知員工"}</h1><p>{employee?.employee_no ?? day.employee_id.slice(0, 8)}｜快照建立於 {run ? formatTaipeiDateTime(run.calculated_at) : "未知"}</p></div><span className={`attendance-day-status ${day.status}`}>{day.disaster_status === "conflict" ? "天災設定待核對" : day.disaster_status === "store_annual_leave" ? "店內年假" : day.disaster_status === "stopped_unpaid" ? "天災停班未出勤" : attendanceStatusLabels[day.status]}</span></header>

      {day.disaster_status === "store_annual_leave" ? <div className="attendance-recalc-alert">本日已登記店內年假，當日照常給薪、不扣法定特休，也不設額度。</div> : day.disaster_status === "stopped_unpaid" ? <div className="attendance-recalc-alert">本日已登記天災停班未出勤，月薪當日工資依「月薪 ÷ 30」不計發。</div> : day.disaster_status === "conflict" ? <div className="admin-form-error">天災停班設定與本日資料不一致，請至「天災停班」核對。</div> : null}
      <section className="attendance-detail-stats"><article><small>排班工時</small><strong>{formatHoursMinutes(day.scheduled_minutes)}</strong></article><article><small>實際工時</small><strong>{formatHoursMinutes(day.actual_minutes)}</strong></article><article><small>異常</small><strong>{day.exception_count} 項</strong></article></section>

      <section className="admin-panel attendance-detail-panel"><header><div><span className="admin-eyebrow">SEGMENTS</span><h2>班段計算明細</h2></div></header>{segmentsResult.data?.length ? <div className="attendance-segment-list">{segmentsResult.data.map((segment) => <article key={segment.id}><div><span>第 {segment.segment_order} 段</span><strong>{formatTaipeiDateTime(segment.scheduled_start_at)}－{formatTaipeiDateTime(segment.scheduled_end_at)}</strong></div><div><small>有效上班</small><strong>{segment.effective_clock_in_at ? formatTaipeiDateTime(segment.effective_clock_in_at) : "缺卡"}</strong>{segment.clock_in_correction_id ? <small>已採用主管核准更正</small> : null}</div><div><small>有效下班</small><strong>{segment.effective_clock_out_at ? formatTaipeiDateTime(segment.effective_clock_out_at) : "缺卡"}</strong>{segment.clock_out_correction_id ? <small>已採用主管核准更正</small> : null}</div><div><small>實際</small><strong>{formatHoursMinutes(segment.actual_minutes)}</strong><span>遲到 {formatHoursMinutes(segment.late_minutes)}／早退 {formatHoursMinutes(segment.early_leave_minutes)}</span></div></article>)}</div> : <div className="admin-empty"><Clock3 size={26} /><strong>沒有可計算班段</strong></div>}</section>

      <section className="admin-panel attendance-detail-panel"><header><div><span className="admin-eyebrow">EXCEPTIONS</span><h2>異常證據</h2></div></header>{exceptionsResult.data?.length ? <div className="attendance-exception-list">{exceptionsResult.data.map((item) => <article key={item.id}><AlertTriangle size={18} /><div><strong>{attendanceExceptionLabels[item.exception_type]}</strong><p>{item.minutes ? formatHoursMinutes(item.minutes) : "需要人工確認"}</p></div></article>)}</div> : <div className="admin-empty"><strong>本次快照沒有異常</strong></div>}</section>

      <section className="admin-panel attendance-detail-panel"><header><div><span className="admin-eyebrow">ATTENDANCE EVIDENCE</span><h2>當日打卡與系統紀錄</h2><p>含主管核准補卡；同一打卡項目的補卡顯示最後核准版本。</p></div></header><AttendanceEvidenceList items={evidence}/></section>

      {requestsResult.data?.length ? <section className="admin-panel attendance-detail-panel"><header><div><span className="admin-eyebrow">CORRECTIONS</span><h2>補卡申請</h2></div></header><div className="attendance-exception-list">{requestsResult.data.map((request) => <article key={request.id}><Clock3 size={18} /><div><strong>{(punchActionSchema.safeParse(request.punch_action).success ? punchActionLabels[request.punch_action as keyof typeof punchActionLabels] : punchEventLabels[request.proposed_event_type])} · {formatTaipeiDateTime(request.proposed_occurred_at)}</strong><p>{request.reason}</p></div></article>)}</div></section> : null}
    </>
  );
}
