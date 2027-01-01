import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export { formatScheduledHours, getMonthBounds, taipeiDateKey } from "@/lib/schedule-display";

export type MyScheduleSegment = {
  endMinute: number;
  order: number;
  startMinute: number;
};

export type MyScheduleEntry = {
  leaveCode?: "ANNUAL" | "STORE_ANNUAL";
  shiftCode: string;
  shiftId: string;
  shiftName: string;
  segments: MyScheduleSegment[];
  totalMinutes: number;
  workDate: string;
};

export async function getMyRestDayOvertime(tenantId: string, employeeId: string | null, from: string, to: string) {
  if (!employeeId) return { rows: [], failed: false };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("rest_day_overtime")
    .select("id, work_date, start_minute, end_minute, break_minutes, status, prior_consent_note")
    .eq("tenant_id", tenantId).eq("employee_id", employeeId)
    .gte("work_date", from).lte("work_date", to)
    .in("status", ["pending", "accepted"])
    .order("work_date");
  return { rows: data ?? [], failed: Boolean(error) };
}

export async function getMyPublishedSchedule({
  dateFrom,
  dateTo,
  employeeId,
}: {
  dateFrom: string;
  dateTo: string;
  employeeId: string | null;
}): Promise<{ employeeId: string | null; entries: MyScheduleEntry[]; daysOff: string[]; storeClosed: string[] }> {
  if (!employeeId) return { employeeId: null, entries: [], daysOff: [], storeClosed: [] };

  const supabase = await createSupabaseServerClient();
  const [{ data, error }, { data: daysOffData, error: daysOffError }, { data: storeClosedData, error: storeClosedError }, { data: assignmentData, error: assignmentError }] = await Promise.all([
    supabase.rpc("get_my_published_schedule", { p_date_from: dateFrom, p_date_to: dateTo }),
    supabase.rpc("get_my_published_days_off", { p_date_from: dateFrom, p_date_to: dateTo }),
    supabase.rpc("get_my_published_store_closed", { p_date_from: dateFrom, p_date_to: dateTo }),
    supabase.from("schedule_assignments").select("work_date, leave_code, schedule_versions!inner(status, published_at, version)")
      .eq("employee_id", employeeId).eq("schedule_versions.status", "published").gte("work_date", dateFrom).lte("work_date", dateTo),
  ]);
  if (error) throw error;
  if (daysOffError) throw daysOffError;
  if (storeClosedError) throw storeClosedError;
  if (assignmentError) throw assignmentError;
  const leaveByDate = new Map<string, "ANNUAL" | "STORE_ANNUAL">();
  const seenDates = new Set<string>();
  for (const row of [...(assignmentData ?? [])].sort((a, b) =>
    (b.schedule_versions.published_at ?? "").localeCompare(a.schedule_versions.published_at ?? "")
    || b.schedule_versions.version - a.schedule_versions.version)) {
    if (seenDates.has(row.work_date)) continue;
    seenDates.add(row.work_date);
    if (row.leave_code === "ANNUAL" || row.leave_code === "STORE_ANNUAL") leaveByDate.set(row.work_date, row.leave_code);
  }

  const entriesByDate = new Map<string, MyScheduleEntry>();
  for (const row of data ?? []) {
    const entry = entriesByDate.get(row.work_date) ?? {
      shiftCode: row.shift_code,
      shiftId: row.shift_id,
      shiftName: row.shift_name,
      segments: [],
      totalMinutes: 0,
      workDate: row.work_date,
      ...(leaveByDate.has(row.work_date) ? { leaveCode: leaveByDate.get(row.work_date)! } : {}),
    };
    const segment = {
      endMinute: row.end_minute,
      order: row.segment_order,
      startMinute: row.start_minute,
    };
    entry.segments.push(segment);
    entry.totalMinutes += segment.endMinute - segment.startMinute;
    entriesByDate.set(row.work_date, entry);
  }

  return {
    employeeId,
    entries: [...entriesByDate.values()].sort((left, right) => left.workDate.localeCompare(right.workDate)),
    daysOff: (daysOffData ?? []).map((row) => row.work_date),
    storeClosed: (storeClosedData ?? []).map((row) => row.work_date),
  };
}
