import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const migrationsDirectory = join(process.cwd(), "supabase/migrations");
const fixtureIds = {
  tenant: "10000000-0000-4000-8000-000000000001",
  admin: "10000000-0000-4000-8000-000000000002",
  employeeUser: "10000000-0000-4000-8000-000000000003",
  outsider: "10000000-0000-4000-8000-000000000004",
  company: "10000000-0000-4000-8000-000000000005",
  role: "10000000-0000-4000-8000-000000000006",
  employee: "10000000-0000-4000-8000-000000000007",
  overnightUser: "10000000-0000-4000-8000-000000000020",
  overnightEmployee: "10000000-0000-4000-8000-000000000021",
  weekdayShift: "10000000-0000-4000-8000-000000000010",
  octoberShift: "10000000-0000-4000-8000-000000000013",
  holidayShift: "10000000-0000-4000-8000-000000000011",
  overnightShift: "10000000-0000-4000-8000-000000000012",
};

let db: PGlite;

async function setUser(userId: string) {
  await db.exec(`select set_config('request.jwt.claim.sub','${userId}',false)`);
}

const testSignature = [[[0.1,0.5],[0.3,0.2],[0.6,0.7],[0.9,0.4]]];
async function signAllPayrollEntries(periodId: string) {
  const entries = await db.query<{id:string}>("select id from public.payroll_entries where payroll_period_id=$1 and not payroll_excluded order by id",[periodId]);
  for (const entry of entries.rows) {
    const loaded = await db.query<{data:{snapshot_hash:string}}>("select public.get_payroll_signing_entry($1,$2) data",[fixtureIds.tenant,entry.id]);
    await db.query("select public.sign_payroll_receipt($1,$2,$3,$4::jsonb,true,$5)",
      [fixtureIds.tenant,entry.id,loaded.rows[0].data.snapshot_hash,JSON.stringify(testSignature),crypto.randomUUID()]);
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$
      select string_to_array(name,'/')
    $$;
  `);

  for (const file of readdirSync(migrationsDirectory).filter((name) => name.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(migrationsDirectory, file), "utf8")
      .replace(/create extension if not exists pgcrypto;\s*/gi, "");
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
  }

  await db.exec(`
    insert into auth.users(id,email) values
      ('${fixtureIds.admin}','admin@example.test'),
      ('${fixtureIds.employeeUser}','employee@example.test'),
      ('${fixtureIds.outsider}','outsider@example.test');
    insert into public.tenants(id,name,slug) values('${fixtureIds.tenant}','Integration Tenant','integration-tenant');
    insert into public.companies(id,tenant_id,name) values('${fixtureIds.company}','${fixtureIds.tenant}','Test Company');
    insert into public.tenant_memberships(tenant_id,user_id,status) values
      ('${fixtureIds.tenant}','${fixtureIds.admin}','active'),
      ('${fixtureIds.tenant}','${fixtureIds.employeeUser}','active');
    insert into public.roles(id,tenant_id,code,name,is_system) values('${fixtureIds.role}','${fixtureIds.tenant}','platform_admin','Platform Admin',true);
    insert into public.membership_roles(tenant_id,membership_id,role_id)
      select tenant_id,id,'${fixtureIds.role}' from public.tenant_memberships where user_id='${fixtureIds.admin}';
    insert into public.role_permissions(tenant_id,role_id,permission_id)
      select '${fixtureIds.tenant}','${fixtureIds.role}',id from public.permissions on conflict do nothing;
    insert into public.employees(id,tenant_id,auth_user_id,employee_no,full_name,hire_date,status)
      values('${fixtureIds.employee}','${fixtureIds.tenant}','${fixtureIds.employeeUser}','E001','測試員工','2026-01-01','active');
    insert into public.employee_auth_accounts(employee_id,tenant_id,auth_user_id,username,status)
      values('${fixtureIds.employee}','${fixtureIds.tenant}','${fixtureIds.employeeUser}','employee001','active');
    insert into public.employment_records(tenant_id,employee_id,employment_type,hire_date,status,effective_from)
      values('${fixtureIds.tenant}','${fixtureIds.employee}','full_time','2026-01-01','active','2026-01-01');
    insert into public.shifts(id,tenant_id,code,name,status) values
      ('${fixtureIds.weekdayShift}','${fixtureIds.tenant}','WEEKDAY_SPLIT','平日班','active'),
      ('${fixtureIds.octoberShift}','${fixtureIds.tenant}','WEEKDAY_SPLIT_OCT2026','平日班','active'),
      ('${fixtureIds.holidayShift}','${fixtureIds.tenant}','HOLIDAY_CONTINUOUS','假日班','active'),
      ('${fixtureIds.overnightShift}','${fixtureIds.tenant}','OVERNIGHT_TEST','跨日測試班','active');
    insert into public.shift_segments(tenant_id,shift_id,segment_order,start_minute,end_minute) values
      ('${fixtureIds.tenant}','${fixtureIds.weekdayShift}',1,600,840),
      ('${fixtureIds.tenant}','${fixtureIds.weekdayShift}',2,960,1260),
      ('${fixtureIds.tenant}','${fixtureIds.octoberShift}',1,600,870),
      ('${fixtureIds.tenant}','${fixtureIds.octoberShift}',2,990,1260),
      ('${fixtureIds.tenant}','${fixtureIds.holidayShift}',1,600,1260),
      ('${fixtureIds.tenant}','${fixtureIds.overnightShift}',1,1439,2879);
    insert into public.attendance_rule_sets(tenant_id,version,late_grace_minutes,early_leave_grace_minutes,effective_from)
      values('${fixtureIds.tenant}',1,0,0,'2026-01-01');
  `);
  await setUser(fixtureIds.admin);
}, 60_000);

afterAll(async () => { await db?.close(); });

beforeEach(({ task }) => {
  // Only these request-window fixtures need a historical date. Other workflows
  // depend on increasing database timestamps for revisions and audit ordering.
  if (/^(allows leave on a special date|grants statutory annual leave|charges full-day leave)/.test(task.name)) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-27T04:00:00Z"));
  }
});

afterEach(() => vi.useRealTimers());

describe("database migrations and critical workflows", () => {
  it("enforces tenant isolation and anonymous denial under real database roles", async () => {
    await setUser(fixtureIds.outsider);
    await db.exec("set role authenticated");
    try {
      const rows = await db.query("select id from public.employees where tenant_id = $1", [fixtureIds.tenant]);
      expect(rows.rows).toEqual([]);
      await expect(db.query("insert into public.companies(tenant_id,name) values($1,'Unauthorized')", [fixtureIds.tenant]))
        .rejects.toThrow(/permission denied|row-level security/);
    } finally {
      await db.exec("reset role");
    }
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from public.employees")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.get_current_workspace_context()"))
        .rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
      await setUser(fixtureIds.admin);
    }
  });

  it("syncs published employee schedules and review statuses without treating pending or withdrawn leave as approved", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      const version=async(number:number)=> (await db.query<{id:string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by)
        values($1,'2026-11-01','2026-11-10',$2,'draft',$3) returning id`,[fixtureIds.tenant,number,fixtureIds.admin])).rows[0].id;
      const assign=async(id:string,date:string,kind:string)=>db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,is_day_off,is_store_closed,created_by)
        values($1,$2,$3,$4,$5,$6,$7,$8)`,[fixtureIds.tenant,id,fixtureIds.employee,date,kind==='work'?fixtureIds.octoberShift:null,kind==='off',kind==='closed',fixtureIds.admin]);
      const first=await version(791);
      await assign(first,'2026-11-02','closed'); await assign(first,'2026-11-03','off'); await assign(first,'2026-11-04','work');
      await db.query('select public.publish_schedule($1,$2)',[fixtureIds.tenant,first]);
      const newer=await version(792); await assign(newer,'2026-11-02','work'); await assign(newer,'2026-11-03','off'); await assign(newer,'2026-11-04','work'); await assign(newer,'2026-11-09','closed');
      await db.query('select public.publish_schedule($1,$2)',[fixtureIds.tenant,newer]);
      const draft=await version(793); await assign(draft,'2026-11-03','work');
      const leaveType=(await db.query<{id:string}>(`insert into public.leave_types(tenant_id,code,name) values($1,'CONTEXT_SICK','病假') returning id`,[fixtureIds.tenant])).rows[0].id;
      await db.query(`insert into public.employees(tenant_id,auth_user_id,employee_no,full_name,hire_date,status) values($1,$2,'CTX-MANAGER','審核主管','2026-01-01','active')`,[fixtureIds.tenant,fixtureIds.admin]);
      const leave=async(date:string,state:string)=>{
        const id=(await db.query<{id:string}>(`insert into public.work_requests(tenant_id,employee_id,request_type,leave_type_id,starts_at,ends_at,timezone,requested_minutes,reason,idempotency_key,requested_by)
          values($1,$2,'leave',$3,$4::date::timestamp at time zone 'Asia/Taipei',($4::date+1)::timestamp at time zone 'Asia/Taipei','Asia/Taipei',480,'敏感請假原因不應回傳',gen_random_uuid(),$5) returning id`,[fixtureIds.tenant,fixtureIds.employee,leaveType,date,fixtureIds.employeeUser])).rows[0].id;
        if(state!=='pending') await db.query(`insert into public.work_request_decisions(tenant_id,work_request_id,decision,review_note,decided_by) values($1,$2,$3,'敏感審核備註不應回傳',$4)`,[fixtureIds.tenant,id,state==='rejected'?'rejected':'approved',fixtureIds.admin]);
        if(state==='withdrawn') await db.query(`insert into public.work_request_withdrawals(tenant_id,work_request_id,withdrawn_by) values($1,$2,$3)`,[fixtureIds.tenant,id,fixtureIds.admin]);
        return id;
      };
      await leave('2026-11-04','approved'); await leave('2026-11-05','pending'); await leave('2026-11-06','rejected'); await leave('2026-11-07','withdrawn');
      await db.query(`insert into public.punch_correction_requests(tenant_id,employee_id,work_date,proposed_event_type,punch_action,proposed_occurred_at,timezone,reason,idempotency_key,requested_by)
        values($1,$2,'2026-11-08','clock_out','clock_out','2026-11-08 21:00+08','Asia/Taipei','補卡待審測試原因',gen_random_uuid(),$3)`,[fixtureIds.tenant,fixtureIds.employee,fixtureIds.employeeUser]);
      for(const [action,time,event] of [['meal_morning','11:00','clock_out'],['meal_afternoon','16:00','clock_out'],['meal_end','16:15','clock_in']]) {
        await db.query(`insert into public.punch_correction_requests(tenant_id,employee_id,work_date,proposed_event_type,punch_action,proposed_occurred_at,timezone,reason,idempotency_key,requested_by)
          values($1,$2,'2026-11-08',$3,$4,('2026-11-08'::date+$5::time) at time zone 'Asia/Taipei','Asia/Taipei','吃飯補卡待審測試原因',gen_random_uuid(),$6)`,[fixtureIds.tenant,fixtureIds.employee,event,action,time,fixtureIds.employeeUser]);
      }
      const read=async(tenant=fixtureIds.tenant,employee=fixtureIds.employee,from='2026-11-01',to='2026-11-10')=>(await db.query<{data:Array<{date:string;schedule:{kind:string;segments:unknown[]}|null;requests:Array<{label:string;status:string;kind:string;reviewer:string|null}>}>}>('select public.get_employee_attendance_context($1,$2,$3,$4) data',[tenant,employee,from,to])).rows[0].data;
      const days=await read(),byDate=new Map(days.map(day=>[day.date,day]));
      expect(days).toHaveLength(10);
      expect(byDate.get('2026-11-01')?.schedule).toBeNull();
      expect(byDate.get('2026-11-02')?.schedule).toMatchObject({kind:'work',segments:[{startMinute:600,endMinute:870},{startMinute:990,endMinute:1260}]});
      expect(byDate.get('2026-11-03')?.schedule).toMatchObject({kind:'day_off'});
      expect(byDate.get('2026-11-09')?.schedule).toMatchObject({kind:'store_closed'});
      for(const [date,status] of [['04','approved'],['05','pending'],['06','rejected'],['07','withdrawn']]) expect(byDate.get('2026-11-'+date)?.requests).toMatchObject([{kind:'leave',label:'病假',status}]);
      expect(byDate.get('2026-11-04')?.requests[0].reviewer).toBe('審核主管');
      expect(byDate.get('2026-11-05')?.requests).toHaveLength(1); // Full-day leave ends exclusively at midnight.
      expect(byDate.get('2026-11-08')?.requests.map(item=>item.label)).toEqual(['補卡 · 開始上午吃飯','補卡 · 開始下午吃飯','補卡 · 提前結束吃飯','補卡 · 下班']);
      expect(byDate.get('2026-11-08')?.requests.every(item=>item.kind==='correction' && item.status==='pending')).toBe(true);
      expect(JSON.stringify(days)).not.toContain('敏感');
      const rejected=async(operation:()=>Promise<unknown>,pattern:RegExp)=>{await db.exec('savepoint denied_context');await expect(operation()).rejects.toThrow(pattern);await db.exec('rollback to savepoint denied_context');};
      await rejected(()=>read(fixtureIds.tenant,crypto.randomUUID()),/employee not found/);
      await rejected(()=>read(fixtureIds.tenant,fixtureIds.employee,'2026-11-01','2026-12-02'),/31 days/);
      await setUser(fixtureIds.employeeUser);
      await rejected(()=>read(),/attendance.manage permission required/);
      await setUser(fixtureIds.admin);
      await db.query('select public.set_employee_admin_permissions($1,$2,$3)',[fixtureIds.tenant,fixtureIds.employee,['attendance.manage']]);
      await setUser(fixtureIds.employeeUser);
      expect((await db.query<{allowed:boolean}>(`select public.current_user_has_permission($1,'request.manage') allowed`,[fixtureIds.tenant])).rows[0].allowed).toBe(false);
      expect(await read()).toHaveLength(10); // Attendance managers can read the bounded status projection only.
      await rejected(()=>read(crypto.randomUUID()),/attendance.manage permission required/);
      await db.exec('set role anon');
      await rejected(()=>read(),/permission denied/);
      await db.exec('reset role');
    } finally {await db.exec('rollback');await db.exec('reset role');await setUser(fixtureIds.admin);}
  });

  async function mealSchedule(date: string) {
    await setUser(fixtureIds.admin);
    const result = await db.query<{id: string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by)
      values($1,$2,$2,401,'draft',$3) returning id`, [fixtureIds.tenant,date,fixtureIds.admin]);
    await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by)
      values($1,$2,$3,$4,$5,$6)`, [fixtureIds.tenant,result.rows[0].id,fixtureIds.employee,date,date >= "2026-10-01" ? fixtureIds.octoberShift : fixtureIds.weekdayShift,fixtureIds.admin]);
    await db.query('select public.publish_schedule($1,$2)', [fixtureIds.tenant,result.rows[0].id]);
  }
  async function mealEvent(date: string, time: string, action: string) {
    return db.query<{id: string}>(`insert into public.punch_records(tenant_id,employee_id,work_date,event_type,punch_action,
      occurred_at,client_occurred_at,timezone,source,latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by)
      values($1,$2,$3,case when $4 in ('clock_in','lunch_end','meal_end') then 'clock_in'::public.punch_event_type else 'clock_out'::public.punch_event_type end,
      $4,($3::date+$5::time) at time zone 'Asia/Taipei',($3::date+$5::time) at time zone 'Asia/Taipei','Asia/Taipei','web_gps',
      25.1291,121.7841,15,statement_timestamp(),gen_random_uuid(),$6) returning id`, [fixtureIds.tenant,fixtureIds.employee,date,action,time,fixtureIds.employeeUser]);
  }
  async function breakRecipient() {
    const user = crypto.randomUUID(), employee = crypto.randomUUID();
    await db.query("insert into auth.users(id,email) values($1,$2)", [user, `${user}@example.test`]);
    await db.query("insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active')", [fixtureIds.tenant, user]);
    await db.query("insert into public.employees(id,tenant_id,auth_user_id,employee_no,full_name,hire_date,status) values($1,$2,$3,$4,'通知測試主管','2026-01-01','active')", [employee, fixtureIds.tenant, user, user.slice(0, 8).toUpperCase()]);
    await db.query("insert into public.employee_auth_accounts(employee_id,tenant_id,auth_user_id,username,status) values($1,$2,$3,$4,'active')", [employee, fixtureIds.tenant, user, user.replaceAll("-", "")]);
    await setUser(fixtureIds.admin);
    await db.query("select public.set_employee_admin_permissions($1,$2,$3)", [fixtureIds.tenant, employee, ["attendance.break_notify"]]);
    await setUser(user);
    const subscription = await db.query<{ id: string }>("select public.save_my_push_subscription($1,$2,$3,$4) id", [fixtureIds.tenant, `https://web.push.apple.com/${user}`, "A".repeat(65), "B".repeat(22)]);
    return { user, employee, subscription: subscription.rows[0].id };
  }

  it("keeps rest days on the roster and pays each consented day once from corrected punches", async () => {
    const { tenant, employee, admin, employeeUser, outsider } = fixtureIds;
    const dates = ["2026-02-04", "2026-02-05", "2026-02-06"];
    const invite = (workDates: string[], historical: boolean) => db.query<{ count: number }>(
      "select public.invite_rest_day_overtime($1,$2,$3::jsonb) count", [tenant, employee, JSON.stringify(workDates.map(work_date => ({
        work_date, start_minute: 600, end_minute: 1140, break_minutes: 60,
        ...(historical ? { prior_consent_note: "原排班確認單已記錄同意" } : {}),
      })))],
    );
    async function refused(operation: () => Promise<unknown>, reason: RegExp) {
      await db.exec("savepoint rest_day_refused");
      await expect(operation()).rejects.toThrow(reason);
      await db.exec("rollback to savepoint rest_day_refused; release savepoint rest_day_refused");
    }
    await db.exec("begin");
    try {
      await setUser(admin);
      await db.query("insert into public.four_week_schedule_settings(tenant_id,cycle_start) values($1,'2026-02-01')", [tenant]);
      const roster = (await db.query<{ id: string }>(`insert into public.schedule_versions(
        tenant_id,period_start,period_end,version,status,created_by
      ) values($1,'2026-02-01','2026-02-07',750,'draft',$2) returning id`, [tenant, admin])).rows[0].id;
      await db.query(`insert into public.schedule_assignments(
        tenant_id,schedule_version_id,employee_id,work_date,is_day_off,is_store_closed,created_by
      ) select $1,$2,$3,d,d<>'2026-02-02'::date,d='2026-02-02'::date,$4 from unnest($5::date[]) d`,
      [tenant, roster, employee, admin, ["2026-02-02", ...dates]]);
      await db.query("select public.publish_schedule($1,$2)", [tenant, roster]);
      await refused(() => invite(dates, true), /setup required/);
      await db.query("select public.enable_rest_day_overtime($1)", [tenant]);
      await refused(() => invite(["2026-02-02"], true), /published rest day required/);
      await refused(() => invite(dates, true), /complete punches/);

      for (const date of dates) {
        for (const [action, time] of [["clock_in", "10:00"], ["lunch_start", "13:00"], ["lunch_end", "14:00"], ["clock_out", "19:00"]]) {
          await mealEvent(date, time, action);
        }
      }
      const correction = (await db.query<{ id: string }>(`insert into public.punch_correction_requests(
        tenant_id,employee_id,work_date,proposed_event_type,punch_action,proposed_occurred_at,timezone,reason,idempotency_key,requested_by
      ) values($1,$2,$3,'clock_out','clock_out',($3::date+time '20:00') at time zone 'Asia/Taipei',
        'Asia/Taipei','核對實際下班時間','${crypto.randomUUID()}',$4) returning id`, [tenant, employee, dates[2], employeeUser])).rows[0].id;
      await db.query("select public.decide_punch_correction($1,$2,'approved',null)", [tenant, correction]);
      await refused(() => invite(dates, false), /prior consent evidence/);
      expect((await invite(dates, true)).rows[0].count).toBe(3);
      expect((await invite(dates, true)).rows[0].count).toBe(0);
      const getCycle = () => db.query<{ data: {
        start: string; end: string; employees: { id: string; days: { date: string; kind: string }[] }[];
        overtime: { id: string; status: string; actual_minutes: number | null }[];
      } }>("select public.get_four_week_schedule($1,'2026-02-07',null) data", [tenant]);
      const cycle = (await getCycle()).rows[0].data;
      expect(cycle).toMatchObject({ start: "2026-02-01", end: "2026-02-28" });
      expect(cycle.employees.find(item => item.id === employee)?.days.filter(day => day.kind === "rest")).toHaveLength(3);
      const decide = (id: string) => db.query("select public.decide_rest_day_overtime($1,$2,'accepted')", [tenant, id]);
      await refused(() => decide(cycle.overtime[0].id), /employee consent required/);
      await db.exec("set role authenticated");
      await setUser(outsider);
      expect((await db.query("select id from public.rest_day_overtime")).rows).toEqual([]);
      await setUser(employeeUser);
      expect((await db.query("select id from public.rest_day_overtime")).rows).toHaveLength(3);
      for (const option of cycle.overtime) await decide(option.id);
      await db.exec("reset role");
      await setUser(admin);
      const accepted = (await getCycle()).rows[0].data.overtime;
      expect(accepted.map(item => [item.status, item.actual_minutes])).toEqual([
        ["accepted", 480], ["accepted", 480], ["accepted", 540],
      ]);
      const replacement = (await db.query<{ id: string }>(`insert into public.schedule_versions(
        tenant_id,period_start,period_end,version,status,created_by
      ) values($1,$2,$2,752,'draft',$3) returning id`, [tenant, dates[0], admin])).rows[0].id;
      await refused(() => db.query("select public.publish_schedule($1,$2)", [tenant, replacement]), /requires a rest day/);
      const half = (await db.query<{ id: string }>(`insert into public.schedule_versions(
        tenant_id,period_start,period_end,version,status,created_by
      ) values($1,'2026-02-14','2026-02-14',753,'draft',$2) returning id`, [tenant, admin])).rows[0].id;
      await db.query(`insert into public.schedule_assignments(
        tenant_id,schedule_version_id,employee_id,work_date,is_day_off,created_by
      ) values($1,$2,$3,'2026-02-14',true,$4)`, [tenant, half, employee, admin]);
      await db.query("select public.publish_schedule($1,$2)", [tenant, half]);
      expect((await db.query<{ status: string }>("select status from public.schedule_versions where id=$1", [half])).rows[0].status).toBe("published");

      await db.query("select public.save_payroll_settings($1,'2026-01-01',25,5,1,'monthly','測試規則')", [tenant]);
      await db.query(`select public.save_payroll_statutory_settings(
        $1,'2026-01-01',115000,200000,10000,200000,51700,300000,60000,240,
        120,1333333,120,1666667,0,2000000,'休息日試算用規則')`, [tenant]);
      await db.query("select public.save_employee_compensation($1,$2,'2026-01-01','hourly',15000,'測試時薪')", [tenant, employee]);
      const period = (await db.query<{ id: string }>("select public.create_payroll_period($1,'2026-02-01',null) id", [tenant])).rows[0].id;
      for (let attempt = 0; attempt < 2; attempt++) {
        await db.query("select public.calculate_payroll_draft($1,$2)", [tenant, period]);
      }
      const items = await db.query<{ code: string; amount_cents: number }>(`select i.code,i.amount_cents
        from public.payroll_items i join public.payroll_entries p on p.id=i.payroll_entry_id
        where p.payroll_period_id=$1 and p.employee_id=$2 and i.kind='earning' and i.amount_cents>0 order by i.name`, [period, employee]);
      expect(items.rows).toEqual([
        { code: "REST_DAY_OVERTIME", amount_cents: 190_000 },
        { code: "REST_DAY_OVERTIME", amount_cents: 190_000 },
        { code: "REST_DAY_OVERTIME", amount_cents: 230_000 },
      ]);
    } finally {
      await db.exec("rollback; reset role");
      await setUser(admin);
    }
  });

  it("publishes over-limit hours and insufficient rest days while preserving employee visibility and auditing", async () => {
    const { tenant, employee, admin, employeeUser, overnightShift } = fixtureIds;
    await db.exec("begin");
    try {
      await setUser(admin);
      await db.query("insert into public.four_week_schedule_settings(tenant_id,cycle_start) values($1,'2026-04-01')", [tenant]);
      await db.query("select public.enable_rest_day_overtime($1)", [tenant]);
      const versions: string[] = [];
      for (let week = 0; week < 4; week++) {
        const roster = (await db.query<{ id: string }>(`insert into public.schedule_versions(
          tenant_id,period_start,period_end,version,status,created_by
        ) values($1,'2026-04-01'::date+$2::integer*7,'2026-04-07'::date+$2::integer*7,800,'draft',$3) returning id`,
        [tenant, week, admin])).rows[0].id;
        versions.push(roster);
        await db.query(`insert into public.schedule_assignments(
          tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by
        ) select $1,$2,$3,d,$4,$5 from generate_series(
          '2026-04-01'::date+$6::integer*7,'2026-04-07'::date+$6::integer*7,'1 day') d`,
        [tenant, roster, employee, overnightShift, admin, week]);
        await db.query("select public.publish_schedule($1,$2)", [tenant, roster]);
      }
      const totals = await db.query<{ minutes: number; longest: number; days_off: number }>(`select
        sum(normal_minutes)::int minutes,max(normal_minutes) longest,
        count(*) filter(where day_kind in ('rest','regular_off'))::int days_off
        from public.four_week_schedule_cells($1,'2026-04-01','2026-04-28',null) where employee_id=$2`, [tenant, employee]);
      expect(totals.rows[0]).toMatchObject({ longest: 1440, days_off: 0 });
      expect(totals.rows[0].minutes).toBeGreaterThan(9600);
      const audit = await db.query(`select id from public.audit_logs where tenant_id=$1
        and action='schedule.published' and entity_id=any($2::text[])`, [tenant, versions]);
      expect(audit.rows).toHaveLength(4);
      await db.exec("set role authenticated");
      await setUser(employeeUser);
      const visible = await db.query("select id from public.schedule_assignments where tenant_id=$1 and schedule_version_id=any($2::uuid[])", [tenant, versions]);
      expect(visible.rows).toHaveLength(28);
    } finally {
      await db.exec("rollback; reset role");
      await setUser(admin);
    }
  });

  it("allows a fourth rest-day consent and shares the monthly cap with regular overtime", async () => {
    const { tenant, employee, admin, employeeUser } = fixtureIds;
    await db.exec("begin");
    try {
      await setUser(admin);
      const dates = (await db.query<{ date: string }>(`select d::date::text date from generate_series(
        date_trunc('month',current_date::timestamp)+interval '2 months',
        date_trunc('month',current_date::timestamp)+interval '2 months 6 days',interval '1 day') d`)).rows.map(row => row.date);
      const roster = (await db.query<{ id: string }>(`insert into public.schedule_versions(
        tenant_id,period_start,period_end,version,status,created_by
      ) values($1,$2,$3,751,'draft',$4) returning id`, [tenant, dates[0], dates[6], admin])).rows[0].id;
      await db.query(`insert into public.schedule_assignments(
        tenant_id,schedule_version_id,employee_id,work_date,is_day_off,created_by
      ) select $1,$2,$3,d,true,$4 from unnest($5::date[]) d`, [tenant, roster, employee, admin, dates.slice(0, 5)]);
      await db.query("insert into public.four_week_schedule_settings(tenant_id,cycle_start) values($1,$2)", [tenant, dates[0]]);
      await db.query("select public.enable_rest_day_overtime($1)", [tenant]);
      await db.query("select public.publish_schedule($1,$2)", [tenant, roster]);
      await db.query("select public.invite_rest_day_overtime($1,$2,$3::jsonb)", [tenant, employee, JSON.stringify(dates.slice(0, 5).map(work_date => ({
        work_date, start_minute: 540, end_minute: 1200, break_minutes: 60,
      })))]);
      const offers = (await db.query<{ id: string }>("select id from public.rest_day_overtime where tenant_id=$1 order by work_date", [tenant])).rows;
      await setUser(employeeUser);
      const accept = (id: string) => db.query("select public.decide_rest_day_overtime($1,$2,'accepted')", [tenant, id]);
      for (const offer of offers.slice(0, 4)) await accept(offer.id);
      await db.exec("savepoint fifth_rest_day");
      await expect(accept(offers[4].id)).rejects.toThrow(/monthly overtime limit/);
      await db.exec("rollback to savepoint fifth_rest_day");
      const request = (await db.query<{ id: string }>(`insert into public.work_requests(
        tenant_id,employee_id,request_type,starts_at,ends_at,timezone,requested_minutes,reason,idempotency_key,requested_by
      ) values($1,$2,'overtime',($3::date+time '13:00') at time zone 'Asia/Taipei',
        ($3::date+time '20:00') at time zone 'Asia/Taipei','Asia/Taipei',420,'每月加班合併上限測試',gen_random_uuid(),$4)
        returning id`, [tenant, employee, dates[5], employeeUser])).rows[0].id;
      await setUser(admin);
      await expect(db.query("select public.decide_work_request($1,$2,'approved',null)", [tenant, request])).rejects.toThrow(/monthly overtime limit/);
    } finally {
      await db.exec("rollback");
      await setUser(admin);
    }
  });

  it("rounds each payroll item before totals, preserves rounded adjustments on retry and prints whole-dollar acknowledgements", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','整數薪資測試週期')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'整數薪資測試費率設定')`,[fixtureIds.tenant]);
      await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','monthly',5500050,'測試半元進位')`,[fixtureIds.tenant,fixtureIds.employee]);
      await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'整數薪資測試投保')`,[fixtureIds.tenant,fixtureIds.employee]);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-10-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      const entry=(await db.query<{id:string}>(`select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0].id;
      const key=crypto.randomUUID();
      const add=()=>db.query<{id:string}>(`select public.add_payroll_adjustment_once($1,$2,'deduction','半元扣款',10050,'四捨五入測試',$3) id`,[fixtureIds.tenant,entry,key]);
      const adjustment=(await add()).rows[0].id;
      expect((await add()).rows[0].id).toBe(adjustment);
      // Simulate two fractional manual items retained from before the migration.
      await db.query(`insert into public.payroll_items(tenant_id,payroll_entry_id,code,name,kind,amount_cents,source)
        values($1,$2,'ADJUSTMENT','舊津貼一','earning',10049,'manual'),($1,$2,'ADJUSTMENT','舊津貼二','earning',10049,'manual')`,[fixtureIds.tenant,entry]);
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      const snapshot=async()=>(await db.query<{data:{gross_cents:number;deduction_cents:number;net_cents:number;acknowledgement_text:string;items:Array<{amount_cents:number}>}}>(`select public.payroll_receipt_snapshot($1,$2) data`,[fixtureIds.tenant,entry])).rows[0].data;
      const rounded=await snapshot();
      expect(rounded).toMatchObject({gross_cents:5520100,deduction_cents:10100,net_cents:5510000});
      expect(rounded.items.every(item=>item.amount_cents%100===0)).toBe(true);
      expect(rounded.acknowledgement_text).toContain('55,100 元');
      expect((await db.query<{data:{amount_cents:number}}>(`select after_data data from public.audit_logs where action='payroll.adjustment_added' and after_data->>'item_id'=$1`,[adjustment])).rows[0].data.amount_cents).toBe(10100);
      await db.query(`select public.remove_payroll_adjustment($1,$2)`,[fixtureIds.tenant,adjustment]);
      expect(await snapshot()).toMatchObject({gross_cents:5520100,deduction_cents:0,net_cents:5520100});
    } finally {await db.exec('rollback');await setUser(fixtureIds.admin);}
  });

  it("settles paid and verified salary advances once and blocks unresolved payroll advances", async () => {
    const { tenant, employee, admin, employeeUser, outsider } = fixtureIds;
    const month = "2026-11-01";
    const cash = crypto.randomUUID();
    const transfer = crypto.randomUUID();
    const unpaid = crypto.randomUUID();
    const unsigned = crypto.randomUUID();
    const createAdvance = (id: string, amount: number, method: "cash" | "transfer" = "cash", agreed = true) => db.query(
      "select public.create_payroll_advance($1,$2,$3,$4,$5,$6,$7)", [tenant, id, employee, month, amount, method, agreed],
    );
    const transitionAdvance = (id: string, action: string, reference: string | null = null, acknowledged = true, paidOn: string | null = null) => db.query(
      "select public.transition_payroll_advance($1,$2,$3,$4,$5::jsonb,$6,$7)",
      [tenant, id, action, reference, action === "sign" ? JSON.stringify(testSignature) : null, acknowledged, paidOn],
    );
    const readAdvance = async (id: string) => (await db.query<{
      prepayment_signature_required: boolean; acknowledgement_text: string; signed_at: Date | null; paid_at: Date | null;
    }>("select prepayment_signature_required,acknowledgement_text,signed_at,paid_at from public.payroll_advances where id=$1", [id])).rows[0];
    const seedLegacyPayment = () => db.query(
      `insert into public.payroll_advances(id,tenant_id,employee_id,employee_name,employee_no,tenant_name,period_month,
          amount_cents,payment_method,created_by,paid_at,paid_by,payment_reference,acknowledgement_text,prepayment_signature_required)
        select $2,e.tenant_id,e.id,e.full_name,e.employee_no,t.name,$4,300000,'transfer',$5,clock_timestamp(),$5,
          'TEST-BANK-TRANSFER','本人確認已收到原預支款項。',false
        from public.employees e join public.tenants t on t.id=e.tenant_id where e.tenant_id=$1 and e.id=$3`,
      [tenant, transfer, employee, month, admin],
    );
    const resolveAdvance = (id: string, amount: number, note: string) => db.query(
      "select public.resolve_payroll_advance($1,$2,$3,$4,true)", [tenant, id, amount, note],
    );
    async function expectPayrollError(action: () => Promise<unknown>, message: RegExp) {
      await db.exec("savepoint advance_guard");
      await expect(action()).rejects.toThrow(message);
      await db.exec("rollback to savepoint advance_guard");
      await db.exec("release savepoint advance_guard");
    }

    await db.exec("begin");
    try {
      await setUser(admin);
      await db.query("select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','測試薪資預支結算週期')", [tenant]);
      await db.query("select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'測試薪資預支費率設定')", [tenant]);
      await db.query("select public.save_employee_compensation($1,$2,'2026-01-01','monthly',3600000,'測試薪資預支月薪')", [tenant, employee]);
      await db.query("select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,120000,'測試薪資預支扣繳')", [tenant, employee]);

      await expectPayrollError(() => createAdvance(cash, 500000, "cash", false), /settlement agreement required/);
      await createAdvance(cash, 500000);
      await createAdvance(cash, 500000);
      await expectPayrollError(() => transitionAdvance(cash, "pay"), /signature before payment/);
      await transitionAdvance(cash, "sign");
      await transitionAdvance(cash, "sign");
      const authorization = await readAdvance(cash);
      expect(authorization).toMatchObject({ prepayment_signature_required: true, signed_at: expect.any(Date), paid_at: null });
      expect(authorization.acknowledgement_text).not.toMatch(/已收到|已領取/);
      await expectPayrollError(() => transitionAdvance(cash, "pay", null, false), /payment confirmation required/);
      const yesterday = (await db.query<{ date: string }>(
        "select ((clock_timestamp() at time zone 'Asia/Taipei')::date - 1)::text date",
      )).rows[0].date;
      await expectPayrollError(() => transitionAdvance(cash, "pay", null, true, yesterday), /payment date cannot precede signature date/);
      await transitionAdvance(cash, "pay");
      await transitionAdvance(cash, "pay");
      expect(await readAdvance(cash)).toMatchObject({ ...authorization, paid_at: expect.any(Date) });
      await seedLegacyPayment();
      await createAdvance(unpaid, 200000);
      await transitionAdvance(unpaid, "sign");
      await createAdvance(unsigned, 100000);

      const period = (await db.query<{ id: string }>("select public.create_payroll_period($1,$2,null) id", [tenant, month])).rows[0].id;
      const calculate = () => db.query("select public.calculate_payroll_draft($1,$2)", [tenant, period]);
      const review = () => db.query("select public.review_payroll_period($1,$2,'逐筆核對兩筆預支款與月底實發薪資')", [tenant, period]);
      await calculate();
      const entry = (await db.query<{ id: string }>("select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2", [period, employee])).rows[0].id;
      const lines = async () => (await db.query<{ id: string; salary_advance_id: string; name: string; amount_cents: number; note: string | null }>(
        "select id,salary_advance_id,name,amount_cents,note from public.payroll_items where payroll_entry_id=$1 and source='salary_advance' order by amount_cents desc", [entry],
      )).rows;
      expect(await lines()).toEqual([expect.objectContaining({ salary_advance_id: cash, amount_cents: 500000, name: expect.stringMatching(/已領預支（\d{4}-\d{2}-\d{2}）/) })]);
      await expectPayrollError(review, /salary advance payment unverified/);
      await expectPayrollError(() => resolveAdvance(transfer, 0, "未確認付款不能略過查核"), /payment must be signed or reconciled/);
      await expectPayrollError(() => transitionAdvance(transfer, "reconcile", "確認入帳 TEST-BANK-TRANSFER", false), /reconciliation confirmation required/);
      await transitionAdvance(transfer, "reconcile", "確認入帳 TEST-BANK-TRANSFER");
      await expectPayrollError(review, /salary advance settlement changed/);

      await db.query(`insert into public.payroll_items(tenant_id,payroll_entry_id,code,name,kind,amount_cents,source)
        values($1,$2,'ADJUSTMENT','預支薪水','deduction',49,'manual')`, [tenant, entry]);
      const legacy = (await db.query<{ id: string }>("select public.add_payroll_adjustment($1,$2,'deduction','預支薪水',500000,'測試舊手動扣項') id", [tenant, entry])).rows[0].id;
      await calculate();
      expect(await lines()).toEqual([]);
      await expectPayrollError(review, /salary advance legacy duplicate/);
      await db.query("select public.remove_payroll_adjustment($1,$2)", [tenant, legacy]);
      await calculate();
      const settled = await lines();
      expect(settled.map(({ salary_advance_id, amount_cents }) => [salary_advance_id, amount_cents])).toEqual([[cash, 500000], [transfer, 300000]]);
      await calculate();
      expect(await lines()).toEqual(settled);
      const snapshot = (await db.query<{ data: Record<string, unknown> }>("select public.payroll_receipt_snapshot($1,$2) data", [tenant, entry])).rows[0].data;
      expect(snapshot).toMatchObject({ gross_cents: 3600000, deduction_cents: 920000, advance_cents: 800000, net_cents: 2680000 });
      await expectPayrollError(() => db.query("select public.remove_payroll_adjustment($1,$2)", [tenant, settled[0].id]), /manual adjustment required/);

      await db.exec("savepoint zero_payroll_balance");
      await db.query("select public.add_payroll_adjustment($1,$2,'deduction','測試一般扣款',2680000,'依約扣款測試')", [tenant, entry]);
      expect((await db.query("select net_cents from public.payroll_entries where id=$1", [entry])).rows).toEqual([{ net_cents: 0 }]);
      await review();
      await signAllPayrollEntries(period);
      await db.exec("rollback to savepoint zero_payroll_balance");
      await db.exec("release savepoint zero_payroll_balance");

      const oversized = crypto.randomUUID();
      await createAdvance(oversized, 3000000);
      await transitionAdvance(oversized, "sign");
      await transitionAdvance(oversized, "pay");
      await calculate();
      await expectPayrollError(review, /salary advances exceed payable wages/);
      const oversizedItemId = (await lines()).find(line => line.salary_advance_id === oversized)!.id;
      await resolveAdvance(oversized, 2600000, "依個別約定部分結算，內部備註");
      await expectPayrollError(review, /salary advance settlement changed/);
      await calculate();
      expect((await lines()).find(line => line.salary_advance_id === oversized)).toMatchObject({
        id: oversizedItemId, amount_cents: 2600000, note: "本期僅結算部分預支，原領取新臺幣 30,000 元。",
      });
      expect((await db.query("select net_cents from public.payroll_entries where id=$1", [entry])).rows).toEqual([{ net_cents: 80000 }]);
      await db.exec("savepoint partial_advance_review");
      await review();
      await signAllPayrollEntries(period);
      await expectPayrollError(() => resolveAdvance(oversized, 0, "結算後不可變更本期金額"), /payroll period is reviewed or locked/);
      await db.exec("rollback to savepoint partial_advance_review");
      await db.exec("release savepoint partial_advance_review");

      await transitionAdvance(oversized, "reverse", "本筆預支款項全數退回", true);
      await expectPayrollError(review, /salary advance settlement changed/);
      await calculate();
      expect(await lines()).toEqual(settled);

      await db.exec("savepoint missing_advance_payroll_entry");
      const futureEmployee = crypto.randomUUID();
      const orphanAdvance = crypto.randomUUID();
      await db.query("insert into public.employees(id,tenant_id,employee_no,full_name,hire_date,status) values($1,$2,'ADV002','下月入職員工','2026-12-01','active')", [futureEmployee, tenant]);
      await db.query("select public.create_payroll_advance($1,$2,$3,$4,100000,'cash',true)", [tenant, orphanAdvance, futureEmployee, month]);
      await expectPayrollError(() => transitionAdvance(orphanAdvance, "pay"), /signature before payment/);
      await transitionAdvance(orphanAdvance, "paper", "紙本預支確認單 TEST-RECEIPT", true);
      await transitionAdvance(orphanAdvance, "pay");
      await calculate();
      await expectPayrollError(review, /salary advance payroll entry missing/);
      await db.query("select public.archive_employee($1,$2,'測試保留有預支紀錄的封存員工')", [tenant, futureEmployee]);
      expect((await db.query("select public.get_employee_deletion_eligibility($1,$2) data", [tenant, futureEmployee])).rows[0])
        .toEqual({ data: { eligible: false, archived: true, blockers: ["薪資預支"] } });
      await resolveAdvance(orphanAdvance, 0, "依約本期無薪資，另行處理差額");
      await calculate();
      expect(await lines()).toEqual(settled);
      await review();
      await signAllPayrollEntries(period);
      await db.exec("rollback to savepoint missing_advance_payroll_entry");
      await db.exec("release savepoint missing_advance_payroll_entry");

      await review();
      await signAllPayrollEntries(period);
      await transitionAdvance(transfer, "sign", null, true);
      expect(await readAdvance(transfer)).toMatchObject({
        prepayment_signature_required: false, acknowledgement_text: "本人確認已收到原預支款項。",
      });
      await expectPayrollError(() => transitionAdvance(unpaid, "pay"), /payroll period is reviewed or locked/);
      expect((await db.query("select status from public.payroll_periods where id=$1", [period])).rows).toEqual([{ status: "locked" }]);
      expect(await lines()).toEqual(settled);

      const setArchived = (id: string, archived: boolean) => db.query(
        "select public.set_payroll_advance_archived($1,$2,$3)", [tenant, id, archived],
      );
      await expectPayrollError(() => setArchived(cash, true), /cancelled payroll advance required/);
      await setArchived(oversized, true);
      await setArchived(oversized, true);
      expect((await db.query("select advance_id from public.payroll_advance_archives")).rows).toEqual([{ advance_id: oversized }]);
      expect((await db.query("select count(*)::int count from public.audit_logs where entity_id=$1 and action='payroll.advance_archived'", [oversized])).rows).toEqual([{ count: 1 }]);
      expect((await readAdvance(oversized)).paid_at).toEqual(expect.any(Date));
      expect(await lines()).toEqual(settled);
      await setArchived(oversized, false);
      expect((await db.query("select advance_id from public.payroll_advance_archives")).rows).toEqual([]);

      await db.exec("set local role authenticated");
      await setUser(employeeUser);
      await expectPayrollError(() => setArchived(oversized, true), /payroll.manage permission required/);
      expect((await db.query("select id from public.payroll_advances where id=$1", [unpaid])).rows).toEqual([]);
      const ownAdvances = (await db.query<{ records: { id: string }[] }>("select public.get_my_payroll_advances($1) records", [tenant])).rows[0].records;
      expect(ownAdvances.map(row => row.id).sort()).toEqual([cash, transfer, oversized, unpaid].sort());
      const signedBeforePay = (await db.query<{ records: object[] }>(
        "select public.get_my_payroll_advances($1,$2) records", [tenant, unpaid],
      )).rows[0].records;
      expect(signedBeforePay).toEqual([expect.objectContaining({ paid_at: null, signed_at: expect.any(String), prepayment_signature_required: true })]);
      const reversed = (await db.query<{ records: object[] }>("select public.get_my_payroll_advances($1,$2) records", [tenant, oversized])).rows[0].records;
      expect(reversed).toEqual([expect.objectContaining({ signature: testSignature, signed_at: expect.any(String), cancelled_at: expect.any(String) })]);
      await setUser(outsider);
      expect((await db.query("select public.get_my_payroll_advances($1) records", [tenant])).rows).toEqual([{ records: [] }]);
    } finally {
      await db.exec("rollback");
      await setUser(admin);
    }
  });

  it("itemizes disaster days without reducing base pay, rounds deductions and protects worked days, rest days and locked payroll", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      const peer='20000000-0000-4000-8000-000000000123';
      await db.query(`insert into public.employees(id,tenant_id,employee_no,full_name,hire_date,status) values($1,$2,'D002','天災測試員工','2026-01-01','active')`,[peer,fixtureIds.tenant]);
      const sv=(await db.query<{id:string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by) values($1,'2026-10-23','2026-10-24',731,'draft',$2) returning id`,[fixtureIds.tenant,fixtureIds.admin])).rows[0].id;
      for(const date of ['2026-10-23','2026-10-24']) {
        await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by) values($1,$2,$3,$4,$5,$6)`,[fixtureIds.tenant,sv,fixtureIds.employee,date,fixtureIds.octoberShift,fixtureIds.admin]);
        await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,is_day_off,created_by) values($1,$2,$3,$4,$5,$6,$7)`,[fixtureIds.tenant,sv,peer,date,date==='2026-10-23'?null:fixtureIds.octoberShift,date==='2026-10-23',fixtureIds.admin]);
      }
      await db.query(`select public.publish_schedule($1,$2)`,[fixtureIds.tenant,sv]);
      for(const [time,action] of [['10:00','clock_in'],['14:30','lunch_start'],['16:30','lunch_end'],['21:00','clock_out']])await mealEvent('2026-10-24',time,action);
      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','天災停班測試薪資週期')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'天災停班測試費率設定')`,[fixtureIds.tenant]);
      for(const [employee,salary] of [[fixtureIds.employee,4900000],[peer,3000000]]) {
        await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','monthly',$3,'天災停班測試月薪')`,[fixtureIds.tenant,employee,salary]);
        await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'天災停班測試投保')`,[fixtureIds.tenant,employee]);
      }
      await db.query(`select public.calculate_attendance($1,'2026-10-23','2026-10-24')`,[fixtureIds.tenant]);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-10-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      const save=async(date:string,status:string,peerStatus:string)=>db.query<{id:string}>(`select public.save_natural_disaster_day($1,$2,'颱風停班','測試依約當日未出勤工資不計發',$3::jsonb) id`,[fixtureIds.tenant,date,JSON.stringify([{employeeId:fixtureIds.employee,status},{employeeId:peer,status:peerStatus}])]);
      const first=(await save('2026-10-23','stopped_unpaid','scheduled_off')).rows[0].id;
      await save('2026-10-24','worked','stopped_unpaid');
      const amounts=await db.query<{employee_id:string;gross:number;deductions:number;amount:number}>(`select employee_id,gross_cents gross,deduction_cents deductions,(source_snapshot->'natural_disaster'->>'unissued_amount_cents')::integer amount from public.payroll_entries where payroll_period_id=$1 order by employee_id`,[period]);
      expect(amounts.rows).toEqual([{employee_id:fixtureIds.employee,gross:4900000,deductions:163300,amount:163300},{employee_id:peer,gross:3000000,deductions:100000,amount:100000}]);
      const entry=(await db.query<{id:string}>(`select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0].id;
      const disasterItems=async()=> (await db.query<{code:string;name:string;kind:string;amount_cents:number;source:string}>(`select code,name,kind,amount_cents,source from public.payroll_items where payroll_entry_id=$1 and source='natural_disaster' order by code`,[entry])).rows;
      expect(await disasterItems()).toEqual([{code:'DISASTER_UNPAID_2026-10-23',name:'2026-10-23 天災停班未出勤工資',kind:'deduction',amount_cents:163300,source:'natural_disaster'}]);
      expect((await db.query(`select name,amount_cents from public.payroll_items where payroll_entry_id=$1 and code='BASE'`,[entry])).rows).toEqual([{name:'本薪',amount_cents:4900000}]);
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      expect(await disasterItems()).toHaveLength(1);
      expect((await db.query<{net:number}>(`select net_cents net from public.payroll_entries where id=$1`,[entry])).rows[0].net).toBe(4736700);
      // Multiple dates remain separate through recalculation, manual adjustments
      // and the snapshot used by salary signing/printing.
      await db.exec('savepoint multiple_disaster_days');
      const extraSchedule=(await db.query<{id:string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by) values($1,'2026-10-27','2026-10-27',732,'draft',$2) returning id`,[fixtureIds.tenant,fixtureIds.admin])).rows[0].id;
      await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by) values($1,$2,$3,'2026-10-27',$4,$5)`,[fixtureIds.tenant,extraSchedule,fixtureIds.employee,fixtureIds.octoberShift,fixtureIds.admin]);
      await db.query(`select public.publish_schedule($1,$2)`,[fixtureIds.tenant,extraSchedule]);
      await save('2026-10-27','stopped_unpaid','unchanged');
      await db.query(`select public.add_payroll_adjustment_once($1,$2,'earning','測試津貼',10000,'天災扣項保留人工調整',gen_random_uuid())`,[fixtureIds.tenant,entry]);
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      expect((await disasterItems()).map(item=>item.name)).toEqual(['2026-10-23 天災停班未出勤工資','2026-10-27 天災停班未出勤工資']);
      const receiptSnapshot=(await db.query<{snapshot:{gross_cents:number;deduction_cents:number;net_cents:number;items:Array<{name:string;source:string;amount_cents:number}>}}>(`select public.payroll_receipt_snapshot($1,$2) snapshot`,[fixtureIds.tenant,entry])).rows[0].snapshot;
      expect(receiptSnapshot).toMatchObject({gross_cents:4910000,deduction_cents:326600,net_cents:4583400});
      expect(receiptSnapshot.items.filter(item=>item.source==='natural_disaster')).toHaveLength(2);
      expect(receiptSnapshot.items.find(item=>item.source==='manual')).toMatchObject({name:'測試津貼',amount_cents:10000});
      await save('2026-10-27','unchanged','unchanged');
      expect(await disasterItems()).toHaveLength(1);
      await db.exec('rollback to savepoint multiple_disaster_days');
      const dates=await db.query<{employee_id:string;status:string;exceptions:number}>(`select distinct on(ad.employee_id) ad.employee_id,ad.disaster_status status,ad.exception_count exceptions from public.attendance_days ad join public.attendance_calculation_runs cr on cr.id=ad.calculation_run_id where ad.work_date='2026-10-24' order by ad.employee_id,cr.calculated_at desc,ad.created_at desc`);
      expect(dates.rows).toEqual([{employee_id:fixtureIds.employee,status:'worked',exceptions:0},{employee_id:peer,status:'stopped_unpaid',exceptions:0}]);
      await db.exec('savepoint invalid_stop');
      await expect(save('2026-10-24','stopped_unpaid','stopped_unpaid')).rejects.toThrow(/conflicts/);
      await db.exec('rollback to savepoint invalid_stop');
      await db.exec('savepoint invalid_off');
      await expect(save('2026-10-23','unchanged','stopped_unpaid')).rejects.toThrow(/conflicts/);
      await db.exec('rollback to savepoint invalid_off');
      await db.exec('savepoint late_evidence');
      await db.query(`insert into public.punch_records(tenant_id,employee_id,work_date,event_type,punch_action,occurred_at,client_occurred_at,timezone,source,latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by)
        values($1,$2,'2026-10-24','clock_in','clock_in','2026-10-24 10:00+08','2026-10-24 10:00+08','Asia/Taipei','web_gps',25.1291,121.7841,15,clock_timestamp(),gen_random_uuid(),$3)`,[fixtureIds.tenant,peer,fixtureIds.admin]);
      await db.query(`select public.calculate_attendance($1,'2026-10-24','2026-10-24')`,[fixtureIds.tenant]);
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      await db.exec('savepoint conflicting_review');
      await expect(db.query(`select public.review_payroll_period($1,$2,'確認後來出勤不得仍不計發薪資')`,[fixtureIds.tenant,period])).rejects.toThrow(/natural disaster|blocked/);
      await db.exec('rollback to savepoint late_evidence');
      await save('2026-10-23','unchanged','scheduled_off');
      expect((await db.query<{gross:number}>(`select gross_cents gross from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0].gross).toBe(4900000);
      expect(await disasterItems()).toHaveLength(0);
      expect((await db.query(`select id from public.natural_disaster_day_versions where id=$1`,[first])).rows).toHaveLength(1);
      await db.query(`select public.review_payroll_period($1,$2,'已逐筆核對天災停班及未出勤工資')`,[fixtureIds.tenant,period]);
      await signAllPayrollEntries(period);
      const frozen=await db.query(`select to_jsonb(e) frozen from public.payroll_entries e where payroll_period_id=$1 order by employee_id`,[period]);
      await save('2026-10-23','stopped_unpaid','scheduled_off');
      expect((await db.query(`select to_jsonb(e) frozen from public.payroll_entries e where payroll_period_id=$1 order by employee_id`,[period])).rows).toEqual(frozen.rows);
      await setUser(fixtureIds.employeeUser);
      await db.exec('savepoint unauthorized');
      await expect(save('2026-10-23','stopped_unpaid','scheduled_off')).rejects.toThrow(/permissions required/);
      await db.exec('rollback to savepoint unauthorized');
      await db.exec('set role authenticated');
      expect((await db.query(`select id from public.natural_disaster_day_versions`)).rows).toHaveLength(0);
    } finally {await db.exec('rollback');await db.exec('reset role');await setUser(fixtureIds.admin);}
  });

  it("deducts disaster annual leave once, pays it in full, returns cancelled allocations and rejects conflicts atomically", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      const peer='20000000-0000-4000-8000-000000000123';
      await db.query(`insert into public.employees(id,tenant_id,employee_no,full_name,hire_date,status) values($1,$2,'D002','天災測試員工','2026-01-01','active')`,[peer,fixtureIds.tenant]);
      const sv=(await db.query<{id:string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by) values($1,'2026-10-23','2026-10-24',731,'draft',$2) returning id`,[fixtureIds.tenant,fixtureIds.admin])).rows[0].id;
      for(const date of ['2026-10-23','2026-10-24']) {
        await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by) values($1,$2,$3,$4,$5,$6)`,[fixtureIds.tenant,sv,fixtureIds.employee,date,fixtureIds.octoberShift,fixtureIds.admin]);
        await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,is_day_off,created_by) values($1,$2,$3,$4,$5,$6,$7)`,[fixtureIds.tenant,sv,peer,date,date==='2026-10-23'?null:fixtureIds.octoberShift,date==='2026-10-23',fixtureIds.admin]);
      }
      await db.query(`select public.publish_schedule($1,$2)`,[fixtureIds.tenant,sv]);

      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','天災停班測試薪資週期')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'天災停班測試費率設定')`,[fixtureIds.tenant]);
      for(const [employee,salary] of [[fixtureIds.employee,4900000],[peer,3000000]]) {
        await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','monthly',$3,'天災停班測試月薪')`,[fixtureIds.tenant,employee,salary]);
        await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'天災停班測試投保')`,[fixtureIds.tenant,employee]);
      }
      await db.query(`select public.calculate_attendance($1,'2026-10-23','2026-10-24')`,[fixtureIds.tenant]);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-10-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);

      await db.query(`insert into public.leave_types(tenant_id,code,name) values($1,'ANNUAL','特別休假') on conflict do nothing`,[fixtureIds.tenant]);
      await db.query(`select public.save_annual_leave_policy($1,'2026-01-01',480,'天災特休週年制測試')`,[fixtureIds.tenant]);
      const save=async(status:string,confirmed=true,peerStatus='unchanged')=>db.query<{id:string}>(`select public.save_natural_disaster_day($1,'2026-10-23','颱風停班','員工自願申請使用特休一天',$2::jsonb) id`,[fixtureIds.tenant,JSON.stringify([{employeeId:fixtureIds.employee,status,annualLeaveConfirmed:confirmed},{employeeId:peer,status:peerStatus,annualLeaveConfirmed:confirmed}])]);
      const balance=async()=>((await db.query<{b:{available_minutes:number}}>(`select public.get_annual_leave_balance($1,$2,'2026-10-23') b`,[fixtureIds.tenant,fixtureIds.employee])).rows[0].b.available_minutes);
      expect(await balance()).toBe(1440);
      await db.exec('savepoint no_consent');
      await expect(save('annual_leave',false)).rejects.toThrow(/voluntary/);
      await db.exec('rollback to savepoint no_consent');
      expect((await db.query(`select id from public.natural_disaster_day_versions`)).rows).toHaveLength(0);
      await save('annual_leave');
      expect(await balance()).toBe(960);
      const allocation=(await db.query<{work_request_id:string}>(`select work_request_id from public.annual_leave_usages where employee_id=$1`,[fixtureIds.employee])).rows;
      expect(allocation).toHaveLength(1);
      const context=(await db.query<{ctx:{employees:Array<Record<string,unknown>>}}>(`select public.get_natural_disaster_day($1,'2026-10-23') ctx`,[fixtureIds.tenant])).rows[0].ctx.employees.find(e=>e.employeeId===fixtureIds.employee);
      expect(context).toMatchObject({status:'annual_leave',annualLeaveManaged:true,annualLeaveUsedMinutes:480,annualLeaveAvailableMinutes:960,hasLeave:false});
      const attendance=(await db.query<{status:string;minutes:number;exceptions:number}>(`select ad.status,ad.approved_leave_minutes minutes,ad.exception_count exceptions from public.attendance_days ad join public.attendance_calculation_runs cr on cr.id=ad.calculation_run_id where ad.employee_id=$1 and ad.work_date='2026-10-23' order by cr.calculated_at desc,ad.created_at desc limit 1`,[fixtureIds.employee])).rows[0];
      expect(attendance).toEqual({status:'leave',minutes:540,exceptions:0});
      const pay=async()=>((await db.query<{gross:number;deductions:number;amount:number;paid:number}>(`select gross_cents gross,deduction_cents deductions,(source_snapshot->'natural_disaster'->>'unissued_amount_cents')::integer amount,(source_snapshot->'approved_leave_pay'->0->>'paid_ratio_ppm')::integer paid from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0]);
      expect(await pay()).toEqual({gross:4900000,deductions:0,amount:0,paid:1000000});
      await save('annual_leave');
      expect(await balance()).toBe(960);
      expect((await db.query(`select work_request_id from public.annual_leave_usages where employee_id=$1`,[fixtureIds.employee])).rows).toEqual(allocation);
      await save('stopped_unpaid');
      expect(await balance()).toBe(1440);
      expect(await pay()).toMatchObject({gross:4900000,deductions:163300,amount:163300});
      await save('stopped_unpaid');
      expect(await balance()).toBe(1440);
      expect((await db.query(`select * from public.work_request_withdrawals where work_request_id=$1`,[allocation[0].work_request_id])).rows).toHaveLength(1);
      await save('annual_leave');
      expect(await balance()).toBe(960);
      expect((await pay()).gross).toBe(4900000);
      // A failure for a second employee rolls back the first employee's refund.
      await db.exec('savepoint bad_peer');
      await expect(save('unchanged',true,'annual_leave')).rejects.toThrow(/conflicts/);
      await db.exec('rollback to savepoint bad_peer');
      expect(await balance()).toBe(960);
      await save('unchanged');
      expect(await balance()).toBe(1440);
      const grant=(await db.query<{id:string}>(`select id from public.valid_annual_leave_grants where employee_id=$1 and period_start<='2026-10-23' and period_end_exclusive>'2026-10-23'`,[fixtureIds.employee])).rows[0].id;
      await db.query(`select public.add_annual_leave_adjustment($1,$2,-1200,'測試餘額不足一天')`,[fixtureIds.tenant,grant]);
      await db.exec('savepoint insufficient');
      await expect(save('annual_leave')).rejects.toThrow(/insufficient/);
      await db.exec('rollback to savepoint insufficient');
      expect(await balance()).toBe(240);
      await db.query(`select public.add_annual_leave_adjustment($1,$2,1200,'恢復測試特休餘額')`,[fixtureIds.tenant,grant]);
      await db.exec('savepoint hourly_pay');
      await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','hourly',20000,'天災特休時薪給付測試')`,[fixtureIds.tenant,fixtureIds.employee]);
      await save('annual_leave');
      expect((await pay()).gross).toBe(160000);
      expect((await pay()).deductions).toBe(0);
      await db.exec('rollback to savepoint hourly_pay');
      await save('annual_leave');
      await db.query(`select public.review_payroll_period($1,$2,'已核對特休給薪及出勤')`,[fixtureIds.tenant,period]);
      await signAllPayrollEntries(period);
      await db.exec('savepoint locked_cancel');
      await expect(save('unchanged')).rejects.toThrow(/locked payroll/);
      await db.exec('rollback to savepoint locked_cancel');
      expect(await balance()).toBe(960);
      // Attendance/payroll managers do not acquire leave approval permission.
      await db.query(`update public.roles set code='disaster_test_limited' where id=$1`,[fixtureIds.role]);
      await db.query(`delete from public.role_permissions where role_id=$1 and permission_id in (select id from public.permissions where code in ('request.manage','platform.admin'))`,[fixtureIds.role]);
      await db.exec('savepoint no_leave_permission');
      await expect(save('annual_leave')).rejects.toThrow(/request.manage/);
      await db.exec('rollback to savepoint no_leave_permission');
    } finally {await db.exec('rollback');await setUser(fixtureIds.admin);}
  });

  it("refreshes payroll from the latest published work and off days without resurrecting historical missing punches", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','排休重算來源一致性測試')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'排休重算費率設定測試')`,[fixtureIds.tenant]);
      await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','monthly',4400000,'排休測試月薪設定')`,[fixtureIds.tenant,fixtureIds.employee]);
      await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'排休測試投保設定')`,[fixtureIds.tenant,fixtureIds.employee]);
      const draft=async()=>(await db.query<{id:string}>(`select public.create_schedule_draft($1,'2026-11-09','2026-11-15') id`,[fixtureIds.tenant])).rows[0].id;
      const save=async(version:string,off:boolean)=>db.query('select public.save_schedule_assignments($1,$2,$3::jsonb)',[fixtureIds.tenant,version,JSON.stringify([{employee_id:fixtureIds.employee,work_date:'2026-11-11',shift_id:off?null:fixtureIds.octoberShift,is_day_off:off,is_store_closed:false}])]);
      const publish=async(version:string)=>db.query('select public.publish_schedule($1,$2)',[fixtureIds.tenant,version]);
      const first=await draft();await publish(first);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-11-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      const calculate=async()=>db.query('select public.calculate_payroll_draft($1,$2)',[fixtureIds.tenant,period]);
      const pay=async()=>(await db.query<{id:string;net:number;stale:boolean;snapshot:{attendance:{calculation_run_ids:string[];exception_count:number;days:Array<{id:string;work_date:string;status:string;exception_count:number;scheduled_minutes:number;calculation_run_id:string}>}}}>(`select pe.id,pe.net_cents net,pe.source_snapshot snapshot,pp.attendance_refresh_required stale from public.payroll_entries pe join public.payroll_periods pp on pp.id=pe.payroll_period_id where pp.id=$1 and pe.employee_id=$2`,[period,fixtureIds.employee])).rows[0];
      await calculate();
      const initial=await pay(),oldDay=initial.snapshot.attendance.days.find(d=>d.work_date==='2026-11-11')!;
      expect(oldDay.exception_count).toBe(4);
      await db.query(`select public.add_payroll_adjustment($1,$2,'earning','保留排休測試人工加項',12000,'重新試算必須保留')`,[fixtureIds.tenant,initial.id]);
      const second=await draft();await save(second,true);await publish(second);
      expect((await pay()).stale).toBe(true);
      await calculate();
      const off=await pay();expect(off.stale).toBe(false);expect(off.net).toBe(4412000);
      expect(off.snapshot.attendance.days.some(d=>d.work_date==='2026-11-11')).toBe(false);
      expect(off.snapshot.attendance.exception_count).toBe(initial.snapshot.attendance.exception_count-4);
      expect(off.snapshot.attendance.days.every(d=>off.snapshot.attendance.calculation_run_ids.includes(d.calculation_run_id))).toBe(true);
      expect((await db.query<{exception_count:number}>(`select exception_count from public.attendance_days where id=$1`,[oldDay.id])).rows[0].exception_count).toBe(4);
      // Restoring a work day restores its real missing-punch exceptions.
      const third=await draft();await save(third,false);await publish(third);await calculate();
      expect((await pay()).snapshot.attendance.days.find(d=>d.work_date==='2026-11-11')?.exception_count).toBe(4);
      // Genuine punches on a day off remain visible for review.
      const fourth=await draft();await save(fourth,true);await publish(fourth);
      await mealEvent('2026-11-11','10:00','clock_in');await calculate();
      const evidence=await pay(),evidenceDay=evidence.snapshot.attendance.days.find(d=>d.work_date==='2026-11-11')!;
      expect(evidenceDay).toMatchObject({status:'unscheduled',exception_count:1,scheduled_minutes:0});
      expect((await db.query<{exception_type:string}>(`select exception_type from public.attendance_exceptions where attendance_day_id=$1`,[evidenceDay.id])).rows).toEqual([{exception_type:'unscheduled_punch'}]);
      // Payroll permission alone must not acquire attendance write access.
      await db.query('select public.set_employee_admin_permissions($1,$2,$3)',[fixtureIds.tenant,fixtureIds.employee,['payroll.manage']]);
      await setUser(fixtureIds.employeeUser);await db.exec('savepoint payroll_without_attendance');
      await expect(calculate()).rejects.toThrow(/attendance.manage permission required to refresh payroll/);
      await db.exec('rollback to savepoint payroll_without_attendance');expect(await pay()).toEqual(evidence);
      await setUser(fixtureIds.admin);
      await db.query(`select public.review_payroll_period($1,$2,'已核對排休日實際打卡與所有薪資項目')`,[fixtureIds.tenant,period]);
      const reviewed=await pay();await db.exec('savepoint reviewed_refresh');await expect(calculate()).rejects.toThrow(/only draft payroll/);await db.exec('rollback to savepoint reviewed_refresh');expect(await pay()).toEqual(reviewed);
    } finally {await db.exec('rollback');await setUser(fixtureIds.admin);}
  });

  it("publishes schedule leave with full pay, spends annual balance once, and reconciles later versions without overriding independent requests", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      for(const [code,name] of [['ANNUAL','特別休假'],['STORE_ANNUAL','店內年假']]) await db.query(`insert into public.leave_types(tenant_id,code,name) values($1,$2,$3) on conflict do nothing`,[fixtureIds.tenant,code,name]);
      await db.query(`select public.save_annual_leave_policy($1,'2026-01-01',480,'週排班特休額度測試')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','班表有薪假薪資同步測試')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'班表有薪假費率設定')`,[fixtureIds.tenant]);
      await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','monthly',3300000,'班表有薪假月薪設定')`,[fixtureIds.tenant,fixtureIds.employee]);
      await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'班表有薪假投保設定')`,[fixtureIds.tenant,fixtureIds.employee]);
      const draft=async()=>(await db.query<{id:string}>(`select public.create_schedule_draft($1,'2026-11-02','2026-11-08') id`,[fixtureIds.tenant])).rows[0].id;
      const save=async(version:string,date:string,code:string|null)=>db.query(`select public.save_schedule_assignments($1,$2,$3::jsonb)`,[fixtureIds.tenant,version,JSON.stringify([{employee_id:fixtureIds.employee,work_date:date,shift_id:code?null:fixtureIds.octoberShift,is_day_off:false,is_store_closed:false,leave_code:code}])]);
      const publish=async(version:string)=>db.query(`select public.publish_schedule($1,$2)`,[fixtureIds.tenant,version]);
      const balance=async()=>(await db.query<{b:{available_minutes:number}}>(`select public.get_annual_leave_balance($1,$2,'2026-11-03') b`,[fixtureIds.tenant,fixtureIds.employee])).rows[0].b.available_minutes;
      const requests=async()=>(await db.query<{id:string;code:string}>(`select wr.id,lt.code from public.work_requests wr join public.leave_types lt on lt.id=wr.leave_type_id where wr.employee_id=$1 and (wr.starts_at at time zone wr.timezone)::date between '2026-11-02' and '2026-11-08' and not exists(select 1 from public.work_request_withdrawals w where w.work_request_id=wr.id) order by wr.starts_at`,[fixtureIds.employee])).rows;
      const version=await draft();
      await save(version,'2026-11-03','ANNUAL'); await save(version,'2026-11-04','STORE_ANNUAL');
      expect(await requests()).toEqual([]); expect(await balance()).toBe(1440);
      const selected=(await db.query<{leave_code:string;shift_id:string}>(`select leave_code,shift_id from public.schedule_assignments where schedule_version_id=$1 and leave_code is not null order by work_date`,[version])).rows;
      expect(selected.map(x=>x.leave_code)).toEqual(['ANNUAL','STORE_ANNUAL']); expect(selected.every(x=>x.shift_id===fixtureIds.octoberShift)).toBe(true);
      await db.exec('savepoint schedule_leave_evidence');
      await mealEvent('2026-11-03','10:00','clock_in');
      await expect(publish(version)).rejects.toThrow(/conflicts with attendance evidence/);
      await db.exec('rollback to savepoint schedule_leave_evidence');
      await publish(version); expect(await balance()).toBe(960);
      const first=await requests(); expect(first.map(x=>x.code)).toEqual(['ANNUAL','STORE_ANNUAL']);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-11-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      await db.query('select public.calculate_payroll_draft($1,$2)',[fixtureIds.tenant,period]);
      const pay=async()=>(await db.query<{net:number;source_snapshot:{attendance:{days:Array<{work_date:string;status:string;exception_count:number}>};approved_leave_pay:Array<{paid_ratio_ppm:number;amount_cents:number}>}}>(`select net_cents net,source_snapshot from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0];
      expect((await pay()).net).toBe(3300000);
      expect((await pay()).source_snapshot.approved_leave_pay).toEqual([expect.objectContaining({paid_ratio_ppm:1000000,amount_cents:0}),expect.objectContaining({paid_ratio_ppm:1000000,amount_cents:0})]);
      for(const date of ['2026-11-03','2026-11-04']) expect((await pay()).source_snapshot.attendance.days.find(d=>d.work_date===date)).toMatchObject({status:'leave',exception_count:0});
      const second=await draft();
      expect((await db.query(`select id from public.schedule_assignments where schedule_version_id=$1 and leave_code is not null`,[second])).rows).toHaveLength(2);
      await publish(second); expect(await requests()).toEqual(first);expect(await balance()).toBe(960);
      const third=await draft();await save(third,'2026-11-03','STORE_ANNUAL');await publish(third);
      expect(await balance()).toBe(1440);expect((await requests()).map(x=>x.code)).toEqual(['STORE_ANNUAL','STORE_ANNUAL']);expect((await pay()).net).toBe(3300000);
      expect((await db.query(`select id from public.work_request_withdrawals where work_request_id=$1`,[first[0].id])).rows).toHaveLength(1);
      const fourth=await draft();await save(fourth,'2026-11-04',null);await publish(fourth);
      expect(await requests()).toHaveLength(1);expect(await balance()).toBe(1440);
      // An independently approved request is reused, with no duplicate or ownership takeover.
      const ordinary=(await db.query<{id:string}>(`insert into public.work_requests(tenant_id,employee_id,request_type,leave_type_id,starts_at,ends_at,timezone,requested_minutes,reason,idempotency_key,requested_by)
        select $1,$2,'leave',id,'2026-11-05 00:00+08','2026-11-06 00:00+08','Asia/Taipei',480,'原本獨立申請的店內年假',gen_random_uuid(),$3 from public.leave_types where tenant_id=$1 and code='STORE_ANNUAL' returning id`,[fixtureIds.tenant,fixtureIds.employee,fixtureIds.employeeUser])).rows[0].id;
      await db.query(`select public.decide_work_request($1,$2,'approved','核准既有獨立申請')`,[fixtureIds.tenant,ordinary]);
      const fifth=await draft();await save(fifth,'2026-11-05','STORE_ANNUAL');await publish(fifth);
      expect((await db.query<{managed:boolean}>(`select managed from public.schedule_leave_links l join public.schedule_assignments sa on sa.id=l.schedule_assignment_id where sa.schedule_version_id=$1 and sa.work_date='2026-11-05'`,[fifth])).rows).toEqual([{managed:false}]);
      expect((await requests()).filter(x=>x.id===ordinary)).toHaveLength(1);
      const sixth=await draft();await save(sixth,'2026-11-05',null);
      await db.exec('savepoint independent_leave');await expect(publish(sixth)).rejects.toThrow(/conflicts with existing leave/);await db.exec('rollback to savepoint independent_leave');
      expect((await db.query(`select id from public.work_request_withdrawals where work_request_id=$1`,[ordinary])).rows).toEqual([]);
      // A failed balance allocation rolls the publication and cancellation back together.
      await save(sixth,'2026-11-05','STORE_ANNUAL');await save(sixth,'2026-11-06','ANNUAL');
      const grant=(await db.query<{id:string}>(`select id from public.annual_leave_grants where tenant_id=$1 and employee_id=$2 order by period_start desc limit 1`,[fixtureIds.tenant,fixtureIds.employee])).rows[0].id;
      await db.query(`select public.add_annual_leave_adjustment($1,$2,-1440,'週排班特休餘額不足測試')`,[fixtureIds.tenant,grant]);
      await db.exec('savepoint insufficient_schedule_leave');await expect(publish(sixth)).rejects.toThrow(/insufficient annual leave balance/);await db.exec('rollback to savepoint insufficient_schedule_leave');
      expect((await db.query<{status:string}>(`select status from public.schedule_versions where id=$1`,[sixth])).rows[0].status).toBe('draft');
      expect((await requests()).map(x=>x.code)).toEqual(['STORE_ANNUAL','STORE_ANNUAL']);
      await db.query('select public.set_employee_admin_permissions($1,$2,$3)',[fixtureIds.tenant,fixtureIds.employee,['schedule.manage']]);
      await setUser(fixtureIds.employeeUser);
      await db.exec('savepoint schedule_leave_permission');await expect(publish(sixth)).rejects.toThrow(/requires request and attendance permissions/);await db.exec('rollback to savepoint schedule_leave_permission');
      await db.exec('set role authenticated');
      await db.exec('savepoint schedule_leave_private_helper');await expect(db.query('select public.publish_schedule_without_leave($1,$2)',[fixtureIds.tenant,sixth])).rejects.toThrow(/permission denied/);await db.exec('rollback to savepoint schedule_leave_private_helper');
      await db.exec('reset role');
    } finally {await db.exec('reset role');await db.exec('rollback');await setUser(fixtureIds.admin);}
  });

  it("syncs ordinary store leave approvals into attendance and draft payroll without changing reviewed payroll or reviewer permissions", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      const sv=(await db.query<{id:string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by)
        values($1,'2026-11-24','2026-11-26',881,'draft',$2) returning id`,[fixtureIds.tenant,fixtureIds.admin])).rows[0].id;
      for(const date of ['2026-11-24','2026-11-25','2026-11-26']) await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by)
        values($1,$2,$3,$4,$5,$6)`,[fixtureIds.tenant,sv,fixtureIds.employee,date,fixtureIds.octoberShift,fixtureIds.admin]);
      await db.query('select public.publish_schedule($1,$2)',[fixtureIds.tenant,sv]);
      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','核准店內年假同步測試')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'核准店內年假同步費率')`,[fixtureIds.tenant]);
      await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','monthly',3300000,'核准店內年假同步月薪')`,[fixtureIds.tenant,fixtureIds.employee]);
      await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'核准店內年假同步投保')`,[fixtureIds.tenant,fixtureIds.employee]);
      const leaveType=(await db.query<{id:string}>(`insert into public.leave_types(tenant_id,code,name) values($1,'STORE_ANNUAL','店內年假') returning id`,[fixtureIds.tenant])).rows[0].id;
      await db.query(`select public.save_leave_pay_rule($1,$2,'2026-01-01',1000000,'店內年假全薪不扣法定特休')`,[fixtureIds.tenant,leaveType]);
      await db.query(`select public.calculate_attendance($1,'2026-11-24','2026-11-26')`,[fixtureIds.tenant]);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-11-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      await db.query('select public.calculate_payroll_draft($1,$2)',[fixtureIds.tenant,period]);
      const entry=(await db.query<{id:string}>(`select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0].id;
      await db.query(`select public.add_payroll_adjustment($1,$2,'earning','同步保留人工加項',12000,'核對人工加項保留')`,[fixtureIds.tenant,entry]);
      const state=async()=>(await db.query<{data:{gross:number;deduction:number;net:number;snapshot:{attendance:{exception_count:number;days:Array<{work_date:string;status:string;exception_count:number;approved_leave_minutes:number}>};approved_leave_pay:Array<{paid_ratio_ppm:number;amount_cents:number}>};stale:boolean}}>(`select jsonb_build_object('gross',pe.gross_cents,'deduction',pe.deduction_cents,'net',pe.net_cents,'snapshot',pe.source_snapshot,'stale',pp.attendance_refresh_required) data from public.payroll_entries pe join public.payroll_periods pp on pp.id=pe.payroll_period_id where pe.id=$1`,[entry])).rows[0].data;
      const request=async(date:string)=>(await db.query<{id:string}>(`insert into public.work_requests(tenant_id,employee_id,request_type,leave_type_id,starts_at,ends_at,timezone,requested_minutes,reason,idempotency_key,requested_by)
        values($1,$2,'leave',$3,$4::date::timestamp at time zone 'Asia/Taipei',($4::date+1)::timestamp at time zone 'Asia/Taipei','Asia/Taipei',480,'一般店內年假核准同步測試',gen_random_uuid(),$5) returning id`,[fixtureIds.tenant,fixtureIds.employee,leaveType,date,fixtureIds.employeeUser])).rows[0].id;
      const first=await request('2026-11-24');
      const before=await state(); expect(before.snapshot.attendance.exception_count).toBe(12);
      // Pending/rejected requests must not clear absence exceptions.
      const rejected=await request('2026-11-25');
      await db.query(`select public.decide_work_request($1,$2,'rejected','測試拒絕不影響出勤')`,[fixtureIds.tenant,rejected]);
      expect(await state()).toEqual(before);
      await db.query(`select public.decide_work_request($1,$2,'approved','核准整日店內年假照常給薪')`,[fixtureIds.tenant,first]);
      const after=await state();
      expect(after).toMatchObject({gross:3312000,deduction:0,net:3312000,stale:false});
      expect(after.snapshot.attendance.exception_count).toBe(8);
      expect(after.snapshot.attendance.days.find(d=>d.work_date==='2026-11-24')).toMatchObject({status:'leave',exception_count:0,approved_leave_minutes:540});
      expect(after.snapshot.approved_leave_pay).toEqual([expect.objectContaining({paid_ratio_ppm:1000000,amount_cents:0})]);
      expect((await db.query(`select id from public.annual_leave_usages where work_request_id=$1`,[first])).rows).toEqual([]);
      // Retrying an already-decided request cannot create another run or pay item.
      await db.exec('savepoint duplicate_store_decision');
      await expect(db.query(`select public.decide_work_request($1,$2,'approved','重複核准測試')`,[fixtureIds.tenant,first])).rejects.toThrow(/already decided/);
      await db.exec('rollback to savepoint duplicate_store_decision');
      expect(await state()).toEqual(after);
      const second=await request('2026-11-26');
      await db.exec('savepoint reviewed_store_leave');
      await db.query(`select public.review_payroll_period($1,$2,'逐筆核對店內年假同步測試完成')`,[fixtureIds.tenant,period]);
      const frozen=await state();
      await db.query(`select public.decide_work_request($1,$2,'approved','核准後已核對薪資必須重新核對')`,[fixtureIds.tenant,second]);
      const reviewed=await state();
      expect(reviewed.snapshot).toEqual(frozen.snapshot); expect(reviewed.net).toBe(frozen.net); expect(reviewed.stale).toBe(true);
      await db.exec('rollback to savepoint reviewed_store_leave');
      // Request-only reviewers may approve but cannot silently change payroll.
      const reviewer=crypto.randomUUID(),role=crypto.randomUUID();
      await db.query('insert into auth.users(id,email) values($1,$2)',[reviewer,`${reviewer}@example.test`]);
      await db.query(`insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active')`,[fixtureIds.tenant,reviewer]);
      await db.query(`insert into public.roles(id,tenant_id,code,name) values($1,$2,$3,'請假審核測試')`,[role,fixtureIds.tenant,`review_${role.slice(0,8)}`]);
      await db.query(`insert into public.role_permissions(tenant_id,role_id,permission_id) select $1,$2,id from public.permissions where code='request.manage'`,[fixtureIds.tenant,role]);
      await db.query(`insert into public.membership_roles(tenant_id,membership_id,role_id) select tenant_id,id,$2 from public.tenant_memberships where tenant_id=$1 and user_id=$3`,[fixtureIds.tenant,role,reviewer]);
      await setUser(reviewer);
      await db.query(`select public.decide_work_request($1,$2,'approved','僅審核權限不得更新出勤薪資')`,[fixtureIds.tenant,second]);
      const limited=await state(); expect(limited.snapshot).toEqual(after.snapshot); expect(limited.stale).toBe(true);
      expect((await db.query<{allowed:boolean}>(`select public.current_user_has_permission($1,'attendance.manage') allowed`,[fixtureIds.tenant])).rows[0].allowed).toBe(false);
    } finally {await db.exec('rollback'); await setUser(fixtureIds.admin);}
  });

  it("pays store annual leave without statutory balances or quotas, keeps history and safely switches leave kinds", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      const peer='20000000-0000-4000-8000-000000000123';
      await db.query(`insert into public.employees(id,tenant_id,employee_no,full_name,hire_date,status) values($1,$2,'D002','天災測試員工','2026-01-01','active')`,[peer,fixtureIds.tenant]);
      const sv=(await db.query<{id:string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by) values($1,'2026-10-23','2026-10-24',731,'draft',$2) returning id`,[fixtureIds.tenant,fixtureIds.admin])).rows[0].id;
      for(const date of ['2026-10-23','2026-10-24']) {
        await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by) values($1,$2,$3,$4,$5,$6)`,[fixtureIds.tenant,sv,fixtureIds.employee,date,fixtureIds.octoberShift,fixtureIds.admin]);
        await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,is_day_off,created_by) values($1,$2,$3,$4,$5,$6,$7)`,[fixtureIds.tenant,sv,peer,date,date==='2026-10-23'?null:fixtureIds.octoberShift,date==='2026-10-23',fixtureIds.admin]);
      }
      await db.query(`select public.publish_schedule($1,$2)`,[fixtureIds.tenant,sv]);

      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'monthly','天災停班測試薪資週期')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,0,0,0,0,0,60000,240,120,1333334,120,1666667,0,2000000,'天災停班測試費率設定')`,[fixtureIds.tenant]);
      for(const [employee,salary] of [[fixtureIds.employee,4900000],[peer,3000000]]) {
        await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','monthly',$3,'天災停班測試月薪')`,[fixtureIds.tenant,employee,salary]);
        await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'天災停班測試投保')`,[fixtureIds.tenant,employee]);
      }
      await db.query(`select public.calculate_attendance($1,'2026-10-23','2026-10-24')`,[fixtureIds.tenant]);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-10-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);


      const save=async(status:string,date='2026-10-23')=>db.query<{id:string}>(`select public.save_natural_disaster_day($1,$2,'颱風停班','公司給予店內年假照常給薪',$3::jsonb) id`,[fixtureIds.tenant,date,JSON.stringify([{employeeId:fixtureIds.employee,status,annualLeaveConfirmed:status==='annual_leave'},{employeeId:peer,status:'unchanged'}])]);
      const pay=async()=>((await db.query<{gross:number;deductions:number;unissued:number}>(`select gross_cents gross,deduction_cents deductions,(source_snapshot->'natural_disaster'->>'unissued_amount_cents')::integer unissued from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0]);
      const usage=async()=>((await db.query<{usages:number;grants:number;entitlements:number}>(`select (select count(*)::integer from public.annual_leave_usages where employee_id=$1) usages,(select count(*)::integer from public.annual_leave_grants where employee_id=$1) grants,(select count(*)::integer from public.leave_entitlements where employee_id=$1) entitlements`,[fixtureIds.employee])).rows[0]);
      // No annual leave policy, grant, consent checkbox or allowance is needed.
      await save('store_annual_leave');
      expect(await pay()).toEqual({gross:4900000,deductions:0,unissued:0});
      expect(await usage()).toEqual({usages:0,grants:0,entitlements:0});
      const requests=async()=>((await db.query<{id:string;code:string;requested_minutes:number;requested_by:string}>(`select wr.id,lt.code,wr.requested_minutes,wr.requested_by from public.work_requests wr join public.leave_types lt on lt.id=wr.leave_type_id where wr.employee_id=$1 and not exists(select 1 from public.work_request_withdrawals ww where ww.work_request_id=wr.id) order by wr.id`,[fixtureIds.employee])).rows);
      const first=await requests();
      expect(first).toHaveLength(1);
      expect(first[0]).toMatchObject({code:'STORE_ANNUAL',requested_minutes:480,requested_by:fixtureIds.admin});
      expect((await db.query<{paid_ratio_ppm:number}>(`select lp.paid_ratio_ppm from public.leave_pay_rule_versions lp join public.leave_types lt on lt.id=lp.leave_type_id where lt.tenant_id=$1 and lt.code='STORE_ANNUAL'`,[fixtureIds.tenant])).rows).toEqual([{paid_ratio_ppm:1000000}]);
      await save('store_annual_leave');
      expect(await requests()).toEqual(first);
      const ctx=(await db.query<{ctx:{employees:Array<Record<string,unknown>>}}>(`select public.get_natural_disaster_day($1,'2026-10-23') ctx`,[fixtureIds.tenant])).rows[0].ctx.employees.find(e=>e.employeeId===fixtureIds.employee);
      expect(ctx).toMatchObject({status:'store_annual_leave',annualLeaveManaged:false,annualLeaveUsedMinutes:0,hasLeave:false});
      const day=(await db.query<{status:string;disaster_status:string;actual_minutes:number;exception_count:number}>(`select ad.status,ad.disaster_status,ad.actual_minutes,ad.exception_count from public.attendance_days ad join public.attendance_calculation_runs cr on cr.id=ad.calculation_run_id where ad.employee_id=$1 and ad.work_date='2026-10-23' order by cr.calculated_at desc,ad.created_at desc limit 1`,[fixtureIds.employee])).rows[0];
      expect(day).toEqual({status:'leave',disaster_status:'store_annual_leave',actual_minutes:0,exception_count:0});
      await save('store_annual_leave','2026-10-24');
      expect(await requests()).toHaveLength(2);
      expect(await usage()).toEqual({usages:0,grants:0,entitlements:0});
      await save('unchanged','2026-10-24');
      await save('stopped_unpaid');
      expect(await pay()).toMatchObject({gross:4900000,deductions:163300,unissued:163300});
      expect(await requests()).toHaveLength(0);
      expect(await usage()).toEqual({usages:0,grants:0,entitlements:0});
      await save('store_annual_leave');
      expect((await pay()).gross).toBe(4900000);
      await db.exec('savepoint later_punch');
      await mealEvent('2026-10-23','10:00','clock_in');
      await db.query(`select public.calculate_attendance($1,'2026-10-23','2026-10-23')`,[fixtureIds.tenant]);
      const conflict=(await db.query<{disaster_status:string}>(`select ad.disaster_status from public.attendance_days ad join public.attendance_calculation_runs cr on cr.id=ad.calculation_run_id where ad.employee_id=$1 and ad.work_date='2026-10-23' order by cr.calculated_at desc,ad.created_at desc limit 1`,[fixtureIds.employee])).rows[0];
      expect(conflict.disaster_status).toBe('conflict');
      await db.exec('savepoint bad_save');
      await expect(save('store_annual_leave')).rejects.toThrow(/conflicts/);
      await db.exec('rollback to savepoint later_punch');
      await db.query(`insert into public.leave_types(tenant_id,code,name) values($1,'ANNUAL','特別休假') on conflict do nothing`,[fixtureIds.tenant]);
      await db.query(`select public.save_annual_leave_policy($1,'2026-01-01',480,'店內年假與法定特休分開測試')`,[fixtureIds.tenant]);
      const balance=async()=>((await db.query<{b:{available_minutes:number}}>(`select public.get_annual_leave_balance($1,$2,'2026-10-23') b`,[fixtureIds.tenant,fixtureIds.employee])).rows[0].b.available_minutes);
      expect(await balance()).toBe(1440);
      await save('annual_leave');expect(await balance()).toBe(960);
      await save('store_annual_leave');expect(await balance()).toBe(1440);
      expect((await requests())[0].code).toBe('STORE_ANNUAL');
      await save('annual_leave');expect(await balance()).toBe(960);
      await save('store_annual_leave');expect(await balance()).toBe(1440);
      await db.exec('savepoint hourly_store');
      await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','hourly',20000,'店內年假時薪給付測試')`,[fixtureIds.tenant,fixtureIds.employee]);
      await save('store_annual_leave');
      expect(await pay()).toEqual({gross:160000,deductions:0,unissued:0});
      expect(await balance()).toBe(1440);
      await db.exec('rollback to savepoint hourly_store');
      await db.query(`select public.review_payroll_period($1,$2,'已核對店內年假照常給薪')`,[fixtureIds.tenant,period]);
      await signAllPayrollEntries(period);
      const frozen=await pay();
      await save('store_annual_leave');expect(await pay()).toEqual(frozen);
      await db.exec('savepoint locked_switch');
      await expect(save('annual_leave')).rejects.toThrow(/locked payroll/);
      await db.exec('rollback to savepoint locked_switch');
      expect(await balance()).toBe(1440);
      await setUser(fixtureIds.employeeUser);
      await db.exec('savepoint denied');
      await expect(save('store_annual_leave')).rejects.toThrow(/permissions/);
      await db.exec('rollback to savepoint denied');
    } finally {await db.exec('rollback');await setUser(fixtureIds.admin);}
  });

  it("records automatic afternoon meals separately and starts actual work after the meal without a second deduction or false lateness", async () => {
    await db.exec('begin');
    try {
      const date='2026-10-20';await mealSchedule(date);
      await db.query(`select public.create_attendance_rule_set($1,0,0,'2026-10-01')`,[fixtureIds.tenant]);
      for(const [time,action] of [['09:48:31','clock_in'],['10:52:37','meal_morning'],['14:30:45','lunch_start'],['16:18:50','lunch_end'],['20:58:42','clock_out']]) await mealEvent(date,time,action);
      const run=(await db.query<{id:string}>(`select public.calculate_attendance($1,$2,$2) id`,[fixtureIds.tenant,date])).rows[0].id;
      const segment=await db.query<{at:string;actual:number;late:number;early:number}>(`select to_char(effective_clock_in_at at time zone 'Asia/Taipei','HH24:MI:SS') at,s.actual_minutes actual,s.late_minutes late,s.early_leave_minutes early
        from public.attendance_segments s join public.attendance_days d on d.id=s.attendance_day_id where d.calculation_run_id=$1 and s.segment_order=2`,[run]);
      expect(segment.rows[0]).toEqual({at:'16:48:50',actual:249,late:0,early:1});
      const system=await db.query<{at:string;resume:string}>(`select to_char(started_at at time zone 'Asia/Taipei','HH24:MI:SS') at,to_char(resumes_at at time zone 'Asia/Taipei','HH24:MI:SS') resume from public.get_automatic_meal_records($1,$2,$2,$3)`,[fixtureIds.tenant,date,fixtureIds.employee]);
      expect(system.rows).toEqual([{at:'16:18:50',resume:'16:48:50'}]);
      expect((await db.query(`select id from public.punch_records where employee_id=$1 and work_date=$2`,[fixtureIds.employee,date])).rows).toHaveLength(5);
      await db.query(`insert into public.automatic_meal_events(tenant_id,employee_id,work_date,origin_punch_id,started_at,planned_end_at,creation_reason)
        select tenant_id,employee_id,work_date,id,occurred_at,occurred_at+interval '30 minutes','historical_backfill' from public.punch_records where employee_id=$1 and work_date=$2 and starts_afternoon_meal on conflict(origin_punch_id) do nothing`,[fixtureIds.employee,date]);
      expect((await db.query(`select id from public.automatic_meal_events where employee_id=$1 and work_date=$2`,[fixtureIds.employee,date])).rows).toHaveLength(1);
      await setUser(fixtureIds.employeeUser);
      expect((await db.query(`select * from public.get_automatic_meal_records($1,$2,$2,$3)`,[fixtureIds.tenant,date,fixtureIds.employee])).rows).toHaveLength(1);
      await db.exec('set role authenticated');
      await expect(db.query(`select * from public.automatic_meal_events`)).rejects.toThrow(/permission denied/);
    } finally {await db.exec('rollback');await db.exec('reset role');}
  });

  it("keeps automatic meals through approved lunch-end replacements, respects early meal ends and hides voided origins", async () => {
    await db.exec('begin');
    try {
      const date='2026-10-21';await mealSchedule(date);
      for(const [time,action] of [['10:00','clock_in'],['14:30','lunch_start'],['16:18:50','lunch_end'],['16:31:10','meal_end'],['21:00','clock_out']]) await mealEvent(date,time,action);
      const correction=await approvedBoundaryCorrection(date,'16:20:00','lunch_end');
      const events=await db.query<{origin_correction_id:string;at:string}>(`select origin_correction_id,to_char(resumes_at at time zone 'Asia/Taipei','HH24:MI:SS') at from public.get_automatic_meal_records($1,$2,$2,$3)`,[fixtureIds.tenant,date,fixtureIds.employee]);
      expect(events.rows).toEqual([{origin_correction_id:correction,at:'16:31:10'}]);
      expect((await db.query(`select id from public.automatic_meal_events where employee_id=$1 and work_date=$2`,[fixtureIds.employee,date])).rows).toHaveLength(2);
      const actual=await db.query<{at:string}>(`select to_char(s.effective_clock_in_at at time zone 'Asia/Taipei','HH24:MI:SS') at from public.attendance_segments s join public.attendance_days d on d.id=s.attendance_day_id join public.attendance_calculation_runs cr on cr.id=d.calculation_run_id where d.employee_id=$1 and d.work_date=$2 and s.segment_order=2 order by cr.calculated_at desc limit 1`,[fixtureIds.employee,date]);
      expect(actual.rows[0].at).toBe('16:31:10');
      await setUser(fixtureIds.outsider);
      await db.exec('savepoint access_check');
      await expect(db.query(`select * from public.get_automatic_meal_records($1,$2,$2,$3)`,[fixtureIds.tenant,date,fixtureIds.employee])).rejects.toThrow(/permission/);
      await db.exec('rollback to savepoint access_check');
      await setUser(fixtureIds.employeeUser);
      await db.exec('savepoint access_check_2');
      await expect(db.query(`select * from public.get_automatic_meal_records($1,$2,$2,null)`,[fixtureIds.tenant,date])).rejects.toThrow(/permission/);
      await db.exec('rollback to savepoint access_check_2');
    } finally {await db.exec('rollback');}
  });

  async function approvedBoundaryCorrection(date: string, time: string, action: string, decision = 'approved') {
    const result = await db.query<{id:string}>(`insert into public.punch_correction_requests(
      tenant_id,employee_id,work_date,proposed_event_type,punch_action,proposed_occurred_at,timezone,reason,idempotency_key,requested_by)
      values($1,$2,$3,case when $4 in ('clock_in','lunch_end','meal_end') then 'clock_in'::public.punch_event_type else 'clock_out'::public.punch_event_type end,
        $4,($3::date+$5::time) at time zone 'Asia/Taipei','Asia/Taipei','核對原始資料後更正時間',gen_random_uuid(),$6) returning id`,
      [fixtureIds.tenant,fixtureIds.employee,date,action,time,fixtureIds.employeeUser]);
    await db.query(`select public.decide_punch_correction($1,$2,$3::public.punch_correction_decision_type,'主管確認正確出勤時間')`,
      [fixtureIds.tenant,result.rows[0].id,decision]);
    return result.rows[0].id;
  }

  it("automatically applies approved action corrections while preserving unrelated exceptions and raw punches", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      const date='2026-10-14';await mealSchedule(date);
      await db.query(`select public.create_attendance_rule_set($1,0,0,'2026-10-01')`,[fixtureIds.tenant]);
      for(const [time,action] of [['10:30','clock_in'],['14:30','lunch_start'],['16:30','lunch_end'],['20:30','clock_out']]) await mealEvent(date,time,action);
      await db.query(`select public.calculate_attendance($1,$2,$2)`,[fixtureIds.tenant,date]);
      const correction=await approvedBoundaryCorrection(date,'10:00','clock_in');
      const rows=await db.query<{raw:string|null;correction:string;at:string;late:number;early:number;unmatched:number}>(`
        select s.clock_in_punch_id raw,s.clock_in_correction_id correction,to_char(s.effective_clock_in_at at time zone 'Asia/Taipei','HH24:MI') at,
          s.late_minutes late,(select sum(early_leave_minutes)::integer from public.attendance_segments where attendance_day_id=ad.id) early,
          (select count(*)::integer from public.attendance_exceptions where attendance_day_id=ad.id and exception_type='unmatched_punch') unmatched
        from public.attendance_days ad join public.attendance_calculation_runs cr on cr.id=ad.calculation_run_id
        join public.attendance_segments s on s.attendance_day_id=ad.id and s.segment_order=1
        where ad.tenant_id=$1 and ad.employee_id=$2 and ad.work_date=$3 order by cr.calculated_at desc limit 1`,[fixtureIds.tenant,fixtureIds.employee,date]);
      expect(rows.rows[0]).toEqual({raw:null,correction,at:'10:00',late:0,early:30,unmatched:0});
      expect((await db.query(`select id from public.active_punch_records where tenant_id=$1 and employee_id=$2 and work_date=$3 and punch_action='clock_in'`,[fixtureIds.tenant,fixtureIds.employee,date])).rows).toHaveLength(1);
      await approvedBoundaryCorrection(date,'21:00','clock_out');
      await approvedBoundaryCorrection(date,'10:10','clock_in');
      const latest=await db.query<{exceptions:number;at:string}>(`select ad.exception_count exceptions,to_char(s.effective_clock_in_at at time zone 'Asia/Taipei','HH24:MI') at
        from public.attendance_days ad join public.attendance_calculation_runs cr on cr.id=ad.calculation_run_id
        join public.attendance_segments s on s.attendance_day_id=ad.id and s.segment_order=1
        where ad.employee_id=$1 and ad.work_date=$2 order by cr.calculated_at desc limit 1`,[fixtureIds.employee,date]);
      expect(latest.rows[0]).toEqual({exceptions:0,at:'10:10'});
    } finally { await db.exec('rollback'); }
  });

  it("applies meal corrections once and does not let a meal approval clear a missing boundary", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);const date='2026-10-15';await mealSchedule(date);
      for(const [time,action] of [['11:00','meal_morning'],['14:30','lunch_start'],['16:30','lunch_end'],['21:00','clock_out']]) await mealEvent(date,time,action);
      await approvedBoundaryCorrection(date,'11:05','meal_morning');
      const meals=await db.query<{at:string}>(`select to_char(starts_at at time zone 'Asia/Taipei','HH24:MI') at from public.meal_break_intervals($1,$2,$3) order by starts_at`,[fixtureIds.tenant,fixtureIds.employee,date]);
      expect(meals.rows.map(x=>x.at)).toEqual(['11:05','16:30']);
      const missing=await db.query<{count:number}>(`select count(*)::integer count from public.attendance_exceptions ae join public.attendance_days ad on ad.id=ae.attendance_day_id
        where ad.calculation_run_id=(select id from public.attendance_calculation_runs where tenant_id=$1 order by calculated_at desc limit 1) and ad.employee_id=$2 and ae.exception_type='missing_clock_in'`,[fixtureIds.tenant,fixtureIds.employee]);
      expect(missing.rows[0].count).toBe(1);
      await approvedBoundaryCorrection(date,'10:00','clock_in','rejected');
      expect((await db.query(`select * from public.attendance_correction_requests r join public.punch_correction_decisions d on d.correction_request_id=r.id and d.decision='approved' where r.employee_id=$1 and r.work_date=$2`,[fixtureIds.employee,date])).rows).toHaveLength(0);
    } finally {await db.exec('rollback');}
  });

  it("refreshes authorized payroll drafts, preserves adjustments, requires payroll review after attendance-only approval and keeps locked pay immutable", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);const date='2026-10-16';await mealSchedule(date);
      for(const [time,action] of [['11:00','meal_morning'],['14:30','lunch_start'],['16:30','lunch_end'],['21:00','clock_out']]) await mealEvent(date,time,action);
      await db.query(`select public.calculate_attendance($1,$2,$2)`,[fixtureIds.tenant,date]);
      await db.query(`select public.save_payroll_settings($1,'2026-01-01',31,1,1,'hourly','測試核准補卡同步薪資')`,[fixtureIds.tenant]);
      await db.query(`select public.save_payroll_statutory_settings($1,'2026-01-01',0,20,0,20,0,30,60000,240,120,1333334,120,1666667,0,2000000,'測試核准補卡與薪資來源')`,[fixtureIds.tenant]);
      await db.query(`select public.save_employee_compensation($1,$2,'2026-01-01','hourly',20000,'測試時薪200元')`,[fixtureIds.tenant,fixtureIds.employee]);
      await db.query(`select public.save_employee_statutory_profile($1,$2,'2026-01-01',0,0,0,0,0,0,0,'測試已設定投保資料')`,[fixtureIds.tenant,fixtureIds.employee]);
      const period=(await db.query<{id:string}>(`select public.create_payroll_period($1,'2026-10-01',null) id`,[fixtureIds.tenant])).rows[0].id;
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      const entry=(await db.query<{id:string}>(`select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period,fixtureIds.employee])).rows[0].id;
      await db.query(`select public.add_payroll_adjustment_once($1,$2,'earning','保留測試津貼',10000,'更正出勤不得清除津貼',gen_random_uuid())`,[fixtureIds.tenant,entry]);
      await approvedBoundaryCorrection(date,'10:00','clock_in');
      const refreshed=await db.query<{gross:number;count:number;minutes:number;stale:boolean}>(`select pe.gross_cents gross,
        (select count(*)::integer from public.payroll_items where payroll_entry_id=pe.id and source='manual') count,
        (pe.source_snapshot->'attendance'->>'actual_minutes')::integer minutes,pp.attendance_refresh_required stale
        from public.payroll_entries pe join public.payroll_periods pp on pp.id=pe.payroll_period_id where pe.id=$1`,[entry]);
      expect(refreshed.rows[0]).toEqual({gross:170000,count:1,minutes:480,stale:false});
      await db.query(`select public.set_employee_admin_permissions($1,$2,array['attendance.manage'])`,[fixtureIds.tenant,fixtureIds.employee]);
      await setUser(fixtureIds.employeeUser);
      expect((await db.query<{allowed:boolean}>(`select public.current_user_has_permission($1,'payroll.manage') allowed`,[fixtureIds.tenant])).rows[0].allowed).toBe(false);
      await approvedBoundaryCorrection(date,'10:10','clock_in');
      const stale=(await db.query<{stale:boolean;gross:number}>(`select pp.attendance_refresh_required stale,pe.gross_cents gross from public.payroll_periods pp join public.payroll_entries pe on pe.payroll_period_id=pp.id where pe.id=$1`,[entry])).rows[0];
      expect(stale).toEqual({stale:true,gross:170000});
      await setUser(fixtureIds.admin);
      await db.exec('savepoint stale_review');
      await expect(db.query(`select public.review_payroll_period($1,$2,'測試出勤更新後禁止使用舊薪資核對')`,[fixtureIds.tenant,period])).rejects.toThrow(/attendance changed/);
      await db.exec('rollback to savepoint stale_review');
      await db.query(`select public.calculate_payroll_draft($1,$2)`,[fixtureIds.tenant,period]);
      await db.query(`select public.review_payroll_period($1,$2,'已核對更新後工時及人工津貼')`,[fixtureIds.tenant,period]);
      await signAllPayrollEntries(period);
      const frozen=await db.query(`select to_jsonb(pe) frozen from public.payroll_entries pe where id=$1`,[entry]);
      await approvedBoundaryCorrection(date,'10:20','clock_in');
      expect((await db.query(`select to_jsonb(pe) frozen from public.payroll_entries pe where id=$1`,[entry])).rows).toEqual(frozen.rows);
      expect((await db.query<{stale:boolean}>(`select attendance_refresh_required stale from public.payroll_periods where id=$1`,[period])).rows[0].stale).toBe(false);
    } finally {await db.exec('rollback');}
  });

  async function dueMeal(action = "meal_morning") {
    const date = (await db.query<{ date: string }>("select (statement_timestamp() at time zone 'Asia/Taipei')::date::text date")).rows[0].date;
    if (action === "lunch_end") await mealSchedule(date);
    const punch = await db.query<{ id: string }>(`insert into public.punch_records(
      tenant_id,employee_id,work_date,event_type,punch_action,occurred_at,client_occurred_at,timezone,source,
      latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by)
      values($1,$2,$3,case when $4='lunch_end' then 'clock_in'::public.punch_event_type else 'clock_out'::public.punch_event_type end,
      $4,statement_timestamp()-interval '31 minutes',statement_timestamp()-interval '31 minutes','Asia/Taipei',
      'web_gps',25.1291,121.7841,15,statement_timestamp(),gen_random_uuid(),$5) returning id`,
    [fixtureIds.tenant, fixtureIds.employee, date, action, fixtureIds.employeeUser]);
    return punch.rows[0].id;
  }

  it.each(["meal_morning", "meal_afternoon", "lunch_end"])("notifies all authorized supervisors when %s completes, without an end punch", async (action) => {
    await db.exec("begin");
    try {
      const manager1 = await breakRecipient(), manager2 = await breakRecipient();
      await setUser(fixtureIds.admin);
      const adminSubscription = await db.query<{ id: string }>("select public.save_my_push_subscription($1,$2,$3,$4) id", [fixtureIds.tenant, "https://web.push.apple.com/admin-device", "A".repeat(65), "B".repeat(22)]);
      await setUser(fixtureIds.employeeUser);
      await db.query("select public.save_my_push_subscription($1,$2,$3,$4)", [fixtureIds.tenant, "https://web.push.apple.com/ordinary-employee", "A".repeat(65), "B".repeat(22)]);
      // A subscribed full administrator of a different tenant is never included.
      const otherTenant = crypto.randomUUID(), otherRole = crypto.randomUUID();
      await db.query("insert into public.tenants(id,name,slug) values($1,'Other tenant',$2)", [otherTenant, otherTenant]);
      const membership = await db.query<{ id: string }>("insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active') returning id", [otherTenant, fixtureIds.outsider]);
      await db.query("insert into public.roles(id,tenant_id,code,name) values($1,$2,'platform_admin','Other admin')", [otherRole, otherTenant]);
      await db.query("insert into public.role_permissions(tenant_id,role_id,permission_id) select $1,$2,id from public.permissions where code='platform.admin'", [otherTenant, otherRole]);
      await db.query("insert into public.membership_roles(tenant_id,membership_id,role_id) values($1,$2,$3)", [otherTenant, membership.rows[0].id, otherRole]);
      await setUser(fixtureIds.outsider);
      await db.query("select public.save_my_push_subscription($1,$2,$3,$4)", [otherTenant, "https://web.push.apple.com/other-tenant", "A".repeat(65), "B".repeat(22)]);

      const punch = await dueMeal(action);
      const queued = await db.query<{ kind: string; minutes: number }>("select j.kind,(extract(epoch from (j.due_at-p.occurred_at))/60)::integer minutes from public.meal_push_jobs j join public.punch_records p on p.id=j.punch_id where j.punch_id=$1 order by j.kind", [punch]);
      expect(queued.rows).toEqual([{ kind: "meal_ending", minutes: 27 }, { kind: "supervisor_meal_finished", minutes: 30 }]);
      const beforeCount = (await db.query<{ count: number }>("select count(*)::integer count from public.punch_records")).rows[0].count;
      type Claimed = { id: string; lease_id: string; kind: string; employee_name: string; subscriptions: { id: string }[] };
      expect((await db.query<{ jobs: unknown[] }>("select public.claim_meal_push_jobs() jobs")).rows[0].jobs).toEqual([]);
      const first = await db.query<{ jobs: Claimed[] }>("select public.claim_meal_push_jobs_v2() jobs");
      expect(first.rows[0].jobs).toHaveLength(1);
      const job = first.rows[0].jobs[0];
      expect(job.kind).toBe("supervisor_meal_finished");
      expect(job.employee_name).toBe("測試員工");
      expect(job.subscriptions.map((s) => s.id).sort()).toEqual([manager1.subscription, manager2.subscription, adminSubscription.rows[0].id].sort());
      expect((await db.query<{ jobs: unknown[] }>("select public.claim_meal_push_jobs_v2() jobs")).rows[0].jobs).toEqual([]);
      await db.query("select public.mark_meal_push_delivered($1,$2,$3)", [job.id, job.lease_id, manager1.subscription]);
      await db.query("update public.meal_push_jobs set lease_until=statement_timestamp()-interval '1 second' where id=$1", [job.id]);
      const retry = (await db.query<{ jobs: Claimed[] }>("select public.claim_meal_push_jobs_v2() jobs")).rows[0].jobs[0];
      expect(retry.subscriptions.map((s) => s.id).sort()).toEqual([manager2.subscription, adminSubscription.rows[0].id].sort());
      expect((await db.query<{ count: number }>("select count(*)::integer count from public.punch_records")).rows[0].count).toBe(beforeCount);
    } finally { await db.exec("rollback"); }
  });

  it.each(["revoked", "membership_suspended", "account_suspended", "employee_terminated"])("stops notifying a supervisor after %s", async (change) => {
    await db.exec("begin");
    try {
      const manager = await breakRecipient();
      await dueMeal();
      await setUser(fixtureIds.admin);
      if (change === "revoked") await db.query("select public.set_employee_admin_permissions($1,$2,$3)", [fixtureIds.tenant, manager.employee, []]);
      if (change === "membership_suspended") await db.query("update public.tenant_memberships set status='suspended' where user_id=$1", [manager.user]);
      if (change === "account_suspended") await db.query("update public.employee_auth_accounts set status='suspended' where employee_id=$1", [manager.employee]);
      if (change === "employee_terminated") await db.query("update public.employees set status='terminated' where id=$1", [manager.employee]);
      const result = await db.query<{ jobs: { subscriptions: unknown[] }[] }>("select public.claim_meal_push_jobs_v2() jobs");
      expect(result.rows[0].jobs).toHaveLength(1);
      expect(result.rows[0].jobs[0].subscriptions).toEqual([]);
    } finally { await db.exec("rollback"); }
  });

  it.each(["early_end", "voided", "end_at_30"])("handles %s when determining whether a supervisor reminder is still due", async (change) => {
    await db.exec("begin");
    try {
      await breakRecipient();
      const punch = await dueMeal();
      if (change === "voided") {
        await setUser(fixtureIds.admin);
        await db.query("select public.void_punch_records($1,$2::uuid[],'測試作廢錯誤休息卡')", [fixtureIds.tenant, [punch]]);
      } else {
        await db.query(`insert into public.punch_records(tenant_id,employee_id,work_date,event_type,punch_action,
          occurred_at,client_occurred_at,timezone,source,latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by)
          select tenant_id,employee_id,work_date,'clock_in','meal_end',occurred_at+make_interval(mins=>$2),
          occurred_at+make_interval(mins=>$2),timezone,source,latitude,longitude,accuracy_m,location_consent_at,
          gen_random_uuid(),created_by from public.punch_records where id=$1`, [punch, change === "early_end" ? 29 : 30]);
      }
      const result = await db.query<{ jobs: unknown[] }>("select public.claim_meal_push_jobs_v2() jobs");
      expect(result.rows[0].jobs).toHaveLength(change === "end_at_30" ? 1 : 0);
    } finally { await db.exec("rollback"); }
  });

  it("delegates break notifications independently and protects push subscriptions and cron RPCs", async () => {
    await db.exec("begin");
    try {
      const manager = await breakRecipient();
      const workspace = await db.query<{ can_receive_break_notifications: boolean; can_manage_attendance: boolean }>("select can_receive_break_notifications,can_manage_attendance from public.get_current_workspace_context()");
      expect(workspace.rows[0]).toEqual({ can_receive_break_notifications: true, can_manage_attendance: false });
      await setUser(fixtureIds.admin);
      const permissions = await db.query<{ data: { permissions: string[] } }>("select public.get_employee_admin_permissions($1,$2) data", [fixtureIds.tenant, manager.employee]);
      expect(permissions.rows[0].data.permissions).toEqual(["attendance.break_notify"]);
      await setUser(fixtureIds.outsider);
      await expect(db.query("select public.save_my_push_subscription($1,$2,$3,$4)", [fixtureIds.tenant, "https://web.push.apple.com/outsider", "A".repeat(65), "B".repeat(22)])).rejects.toThrow(/active tenant member required/);
    } finally { await db.exec("rollback"); }
    const execution = await db.query<{ anon: boolean; employee: boolean }>("select has_function_privilege('anon','public.claim_meal_push_jobs_v2()','execute') anon,has_function_privilege('authenticated','public.claim_meal_push_jobs_v2()','execute') employee");
    expect(execution.rows[0]).toEqual({ anon: false, employee: false });
  });
  it("selects old/new weekday templates across October 1 and rejects the wrong date version", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.admin);
      const draft=await db.query<{id:string}>(`select public.create_schedule_draft($1,'2026-09-28','2026-10-04') id`,[fixtureIds.tenant]);
      const rows=await db.query<{work_date:string;code:string}>(`select sa.work_date::text,s.code from public.schedule_assignments sa join public.shifts s on s.id=sa.shift_id where sa.schedule_version_id=$1 order by sa.work_date`,[draft.rows[0].id]);
      expect(rows.rows).toEqual([{work_date:'2026-09-29',code:'WEEKDAY_SPLIT'},{work_date:'2026-09-30',code:'WEEKDAY_SPLIT'},{work_date:'2026-10-01',code:'WEEKDAY_SPLIT_OCT2026'},{work_date:'2026-10-02',code:'WEEKDAY_SPLIT_OCT2026'},{work_date:'2026-10-03',code:'HOLIDAY_CONTINUOUS'},{work_date:'2026-10-04',code:'HOLIDAY_CONTINUOUS'}]);
      await expect(db.query('select public.save_schedule_assignments($1,$2,$3::jsonb)',[fixtureIds.tenant,draft.rows[0].id,JSON.stringify([{employee_id:fixtureIds.employee,work_date:'2026-10-01',shift_id:fixtureIds.weekdayShift}])])).rejects.toThrow('shift does not match date default');
    } finally {await db.exec('rollback');}
  });
  it("publishes Monday and Friday holiday overrides without automatically starting an afternoon meal", async () => {
    await db.exec("begin");
    try {
      await setUser(fixtureIds.admin);
      const draft = await db.query<{ id: string }>(
        "select public.create_schedule_draft($1,'2026-10-12','2026-10-18') id", [fixtureIds.tenant],
      );
      const defaults = await db.query<{ work_date: string; is_store_closed: boolean; shift_id: string | null }>(
        "select work_date::text,is_store_closed,shift_id from public.schedule_assignments where schedule_version_id=$1 and work_date in ('2026-10-12','2026-10-16') order by work_date",
        [draft.rows[0].id],
      );
      expect(defaults.rows).toEqual([
        { work_date: "2026-10-12", is_store_closed: true, shift_id: null },
        { work_date: "2026-10-16", is_store_closed: false, shift_id: fixtureIds.octoberShift },
      ]);
      await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
        fixtureIds.tenant, draft.rows[0].id,
        JSON.stringify(["2026-10-12", "2026-10-16"].map((date) => ({
          employee_id: fixtureIds.employee, work_date: date, shift_id: fixtureIds.holidayShift,
        }))),
      ]);
      await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, draft.rows[0].id]);
      await setUser(fixtureIds.employeeUser);
      const published = await db.query<{ work_date: string; shift_code: string; start_minute: number; end_minute: number }>(
        "select work_date::text,shift_code,start_minute,end_minute from public.get_my_published_schedule('2026-10-12','2026-10-16') where work_date in ('2026-10-12','2026-10-16') order by work_date",
      );
      expect(published.rows).toEqual([
        { work_date: "2026-10-12", shift_code: "HOLIDAY_CONTINUOUS", start_minute: 600, end_minute: 1260 },
        { work_date: "2026-10-16", shift_code: "HOLIDAY_CONTINUOUS", start_minute: 600, end_minute: 1260 },
      ]);
      for (const date of ["2026-10-12", "2026-10-16"]) {
        const event = await mealEvent(date, "16:30", "lunch_end");
        const recorded = await db.query<{ starts_afternoon_meal: boolean }>(
          "select starts_afternoon_meal from public.punch_records where id=$1", [event.rows[0].id],
        );
        expect(recorded.rows[0].starts_afternoon_meal).toBe(false);
      }
    } finally { await db.exec("rollback"); }
  });

  it("still rejects holiday shifts during an explicit company shutdown", async () => {
    await db.exec("begin");
    try {
      await setUser(fixtureIds.admin);
      await db.query("insert into public.holiday_calendar_entries(tenant_id,holiday_date,name,kind) values($1,'2026-10-16','公司停業','company')", [fixtureIds.tenant]);
      const draft = await db.query<{ id: string }>(
        "select public.create_schedule_draft($1,'2026-10-12','2026-10-18') id", [fixtureIds.tenant],
      );
      await expect(db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
        fixtureIds.tenant, draft.rows[0].id,
        JSON.stringify([{ employee_id: fixtureIds.employee, work_date: "2026-10-16", shift_id: fixtureIds.holidayShift }]),
      ])).rejects.toThrow(/shift does not match date default/);
    } finally { await db.exec("rollback"); }
  });

  it("counts the new weekday as eight hours with a real morning meal and automatic 16:30–17:00 meal", async () => {
    await db.exec('begin');
    try {
      const date='2026-10-01';await mealSchedule(date);
      for(const [time,action] of [['10:00','clock_in'],['11:00','meal_morning'],['14:30','lunch_start'],['16:30','lunch_end'],['21:00','clock_out']])await mealEvent(date,time,action);
      const auto=await db.query<{starts_afternoon_meal:boolean}>(`select starts_afternoon_meal from public.punch_records where work_date=$1 and employee_id=$2 and punch_action='lunch_end'`,[date,fixtureIds.employee]);
      expect(auto.rows[0].starts_afternoon_meal).toBe(true);
      // Freeze the meal calculation clock after this future fixture day.
      const definition=await db.query<{ddl:string}>("select pg_get_functiondef('public.meal_break_intervals(uuid,uuid,date)'::regprocedure) ddl");
      await db.exec(definition.rows[0].ddl.replaceAll('statement_timestamp()',"timestamptz '2026-10-02T00:00:00+08:00'"));
      const run=await db.query<{id:string}>('select public.calculate_attendance_v1($1,$2,$2) id',[fixtureIds.tenant,date]);
      const day=await db.query<{actual_minutes:number;payroll_regular_minutes:number;exception_count:number}>('select actual_minutes,payroll_regular_minutes,exception_count from public.attendance_days where calculation_run_id=$1',[run.rows[0].id]);
      expect(day.rows[0]).toEqual({actual_minutes:480,payroll_regular_minutes:480,exception_count:0});
      const schedule=await db.query<{start_minute:number;end_minute:number}>('select start_minute,end_minute from public.shift_segments where shift_id=$1 order by segment_order',[fixtureIds.octoberShift]);
      expect(schedule.rows).toEqual([{start_minute:600,end_minute:870},{start_minute:990,end_minute:1260}]);
    } finally {await db.exec('rollback');}
  });
  it("deducts only recorded meals and reports actual work beyond eight hours", async () => {
    await db.exec('begin');
    try {
      const date='2026-09-15';
      await mealSchedule(date);
      for (const [time,action] of [['10:00','clock_in'],['11:00','meal_morning'],['14:00','lunch_start'],['16:00','lunch_end'],['21:15','clock_out']])
        await mealEvent(date,time,action);
      const run=await db.query<{id: string}>(`select public.calculate_attendance_v1($1,$2,$2) id`,[fixtureIds.tenant,date]);
      const day=await db.query<{actual_minutes: number; payroll_regular_minutes: number; exception_count: number}>(`select actual_minutes,payroll_regular_minutes,exception_count from public.attendance_days where calculation_run_id=$1`,[run.rows[0].id]);
      expect(day.rows[0]).toEqual({actual_minutes:495,payroll_regular_minutes:480,exception_count:0});
    } finally { await db.exec('rollback'); }
  });
  it("keeps the missing morning boundary while deducting the automatic afternoon meal", async () => {
    await db.exec('begin');
    try {
      const date='2026-09-15'; await mealSchedule(date);
      for (const [time,action] of [['14:00','lunch_start'],['16:00','lunch_end'],['21:00','clock_out']]) await mealEvent(date,time,action);
      const run=await db.query<{id: string}>(`select public.calculate_attendance_v1($1,$2,$2) id`,[fixtureIds.tenant,date]);
      const segments=await db.query<{segment_order: number; actual_minutes: number; effective_clock_in_at: string | null}>(`select s.segment_order,s.actual_minutes,s.effective_clock_in_at from public.attendance_segments s join public.attendance_days d on d.id=s.attendance_day_id where d.calculation_run_id=$1 order by segment_order`,[run.rows[0].id]);
      expect(segments.rows[0].effective_clock_in_at).toBeNull();
      expect(segments.rows[1].actual_minutes).toBe(270);
    } finally { await db.exec('rollback'); }
  });
  it("uses the actual end for an interrupted meal and excludes voided meals", async () => {
    await db.exec('begin');
    try {
      const date='2026-09-15'; await mealSchedule(date);
      for (const [time,action] of [['10:00','clock_in'],['11:00','meal_morning'],['11:20','meal_end'],['14:00','lunch_start'],['16:00','lunch_end'],['21:00','clock_out']]) await mealEvent(date,time,action);
      const run=await db.query<{id: string}>(`select public.calculate_attendance_v1($1,$2,$2) id`,[fixtureIds.tenant,date]);
      const day=await db.query<{actual_minutes: number}>(`select actual_minutes from public.attendance_days where calculation_run_id=$1`,[run.rows[0].id]);
      expect(day.rows[0].actual_minutes).toBe(490);
      const meal=await db.query<{id:string}>(`select id from public.punch_records where tenant_id=$1 and work_date=$2 and punch_action='meal_morning'`,[fixtureIds.tenant,date]);
      await db.query(`select public.void_punch_records($1,$2::uuid[],'測試取消錯誤吃飯紀錄')`,[fixtureIds.tenant,[meal.rows[0].id]]);
      const intervals=await db.query(`select * from public.meal_break_intervals($1,$2,$3)`,[fixtureIds.tenant,fixtureIds.employee,date]);
      expect(intervals.rows).toHaveLength(1);
    } finally { await db.exec('rollback'); }
  });
  it("keeps no-schedule and continuous-shift lunch ends from starting an automatic meal", async () => {
    await db.exec('begin');
    try {
      const date='2026-09-15';
      const absent=await mealEvent(date,'16:00','lunch_end');
      expect((await db.query<{starts_afternoon_meal:boolean}>(`select starts_afternoon_meal from public.punch_records where id=$1`,[absent.rows[0].id])).rows[0].starts_afternoon_meal).toBe(false);
      await mealSchedule('2026-09-16');
      const manual=await mealEvent('2026-09-16','15:30','meal_afternoon');
      const lunch=await mealEvent('2026-09-16','16:00','lunch_end');
      expect((await db.query<{starts_afternoon_meal:boolean}>(`select starts_afternoon_meal from public.punch_records where id=$1`,[lunch.rows[0].id])).rows[0].starts_afternoon_meal).toBe(false);
      expect(manual.rows).toHaveLength(1);
      await setUser(fixtureIds.admin);
      const version=await db.query<{id:string}>(`insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by) values($1,'2026-09-17','2026-09-17',402,'draft',$2) returning id`,[fixtureIds.tenant,fixtureIds.admin]);
      await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by) values($1,$2,$3,'2026-09-17',$4,$5)`,[fixtureIds.tenant,version.rows[0].id,fixtureIds.employee,fixtureIds.holidayShift,fixtureIds.admin]);
      await db.query('select public.publish_schedule($1,$2)',[fixtureIds.tenant,version.rows[0].id]);
      const continuous=await mealEvent('2026-09-17','16:00','lunch_end');
      expect((await db.query<{starts_afternoon_meal:boolean}>(`select starts_afternoon_meal from public.punch_records where id=$1`,[continuous.rows[0].id])).rows[0].starts_afternoon_meal).toBe(false);
    } finally { await db.exec('rollback'); }
  });
  it("deducts the automatic meal on a lunch-end correction only after manager approval", async () => {
    await db.exec('begin');
    try {
      const date=(await db.query<{date:string}>(`select to_char((statement_timestamp() at time zone 'Asia/Taipei')::date,'YYYY-MM-DD') date`)).rows[0].date;
      await mealSchedule(date); await setUser(fixtureIds.employeeUser);
      const correction=await db.query<{id:string}>(`select public.request_punch_correction_action($1,$2,'clock_in',statement_timestamp(),'Asia/Taipei','午休結束忘記打卡申請補正時間',gen_random_uuid(),'lunch_end') id`,[fixtureIds.tenant,date]);
      expect((await db.query<{starts_afternoon_meal:boolean}>(`select starts_afternoon_meal from public.punch_correction_requests where id=$1`,[correction.rows[0].id])).rows[0].starts_afternoon_meal).toBe(true);
      expect((await db.query(`select * from public.meal_break_intervals($1,$2,$3)`,[fixtureIds.tenant,fixtureIds.employee,date])).rows).toHaveLength(0);
      await setUser(fixtureIds.admin);
      await db.query(`select public.decide_punch_correction($1,$2,'approved','核准測試午休結束補卡')`,[fixtureIds.tenant,correction.rows[0].id]);
      expect((await db.query(`select * from public.meal_break_intervals($1,$2,$3)`,[fixtureIds.tenant,fixtureIds.employee,date])).rows).toHaveLength(1);
    } finally { await db.exec('rollback'); }
  });
  it("preserves legacy lunch-end evidence and does not infer a meal from a later schedule", async () => {
    await db.exec('begin');
    try {
      const date='2026-09-15'; await mealSchedule(date);
      await db.exec('alter table public.punch_records disable trigger punch_auto_afternoon_meal');
      await mealEvent(date,'16:00','lunch_end');
      await db.exec('alter table public.punch_records enable trigger punch_auto_afternoon_meal');
      const intervals=await db.query(`select * from public.meal_break_intervals($1,$2,$3)`,[fixtureIds.tenant,fixtureIds.employee,date]);
      expect(intervals.rows).toHaveLength(0);
    } finally { await db.exec('rollback'); }
  });
  it("starts a scheduled lunch-end meal in one authenticated GPS submission, queues the reminder and prevents duplicate starts", async () => {
    await db.exec('begin');
    try {
      const date=(await db.query<{date:string}>(`select to_char((statement_timestamp() at time zone 'Asia/Taipei')::date,'YYYY-MM-DD') date`)).rows[0].date;
      await mealSchedule(date); await setUser(fixtureIds.employeeUser);
      const key=crypto.randomUUID();
      const args=[fixtureIds.tenant,key];
      const sql=`select public.record_gps_punch_action($1,$2,statement_timestamp(),'Asia/Taipei',25.1291,121.7841,15,true,'lunch_end') id`;
      const result=await db.query<{id:string}>(sql,args);
      expect((await db.query<{starts_afternoon_meal:boolean}>(`select starts_afternoon_meal from public.punch_records where id=$1`,[result.rows[0].id])).rows[0].starts_afternoon_meal).toBe(true);
      expect((await db.query<{id:string}>(sql,args)).rows[0].id).toBe(result.rows[0].id);
      expect((await db.query(`select * from public.punch_records where tenant_id=$1 and work_date=$2`,[fixtureIds.tenant,date])).rows).toHaveLength(1);
      const job=await db.query<{kind:string;minutes:number}>(`select kind,extract(epoch from (due_at-p.occurred_at))/60 minutes from public.meal_push_jobs j join public.punch_records p on p.id=j.punch_id where p.id=$1`,[result.rows[0].id]);
      expect(job.rows[0].kind).toBe('meal_ending');
      expect(Number(job.rows[0].minutes)).toBe(27);
      expect((await db.query<{event:string}>(`select public.validate_punch_action($1,$2,$3,'meal_end') event`,[fixtureIds.tenant,fixtureIds.employee,date])).rows[0].event).toBe('clock_in');
      await expect(db.query(`select public.validate_punch_action($1,$2,$3,'meal_afternoon')`,[fixtureIds.tenant,fixtureIds.employee,date])).rejects.toThrow('punch_action_once_per_day');
    } finally { await db.exec('rollback'); }
  });
  it("uses the actual early end of an automatic meal and removes the meal when lunch end is voided", async () => {
    await db.exec('begin');
    try {
      const date='2026-09-15'; await mealSchedule(date);
      const lunch=await mealEvent(date,'16:00','lunch_end'); await mealEvent(date,'16:12','meal_end');
      const intervals=await db.query<{minutes:number}>(`select extract(epoch from (ends_at-starts_at))/60 minutes from public.meal_break_intervals($1,$2,$3)`,[fixtureIds.tenant,fixtureIds.employee,date]);
      expect(Number(intervals.rows[0].minutes)).toBe(12);
      await db.query(`select public.void_punch_records($1,$2::uuid[],'測試取消錯誤午休結束紀錄')`,[fixtureIds.tenant,[lunch.rows[0].id]]);
      expect((await db.query(`select * from public.meal_break_intervals($1,$2,$3)`,[fixtureIds.tenant,fixtureIds.employee,date])).rows).toHaveLength(0);
    } finally { await db.exec('rollback'); }
  });
  it("records explicit later events through the authenticated GPS RPC with no preceding punch", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.employeeUser);
      const result=await db.query<{id:string}>(`select public.record_gps_punch_action($1,gen_random_uuid(),statement_timestamp(),'Asia/Taipei',25.1291,121.7841,15,true,'lunch_end') id`,[fixtureIds.tenant]);
      const row=await db.query<{punch_action:string;event_type:string}>(`select punch_action,event_type from public.punch_records where id=$1`,[result.rows[0].id]);
      expect(row.rows[0]).toEqual({punch_action:'lunch_end',event_type:'clock_in'});
    } finally { await db.exec('rollback'); }
  });
  it("automatically starts the afternoon meal through QR without consuming another code", async () => {
    await db.exec('begin');
    try {
      const date=(await db.query<{date:string}>(`select to_char((statement_timestamp() at time zone 'Asia/Taipei')::date,'YYYY-MM-DD') date`)).rows[0].date;
      await mealSchedule(date);
      const token='b'.repeat(64),key=crypto.randomUUID();
      const device=await db.query<{id:string}>(`insert into public.punch_qr_devices(tenant_id,name,paired_at,current_qr_hash,current_qr_expires_at,created_by)
        values($1,'自動吃飯測試機',statement_timestamp(),encode(sha256(convert_to($2,'UTF8')),'hex'),statement_timestamp()+interval '2 minutes',$3) returning id`,[fixtureIds.tenant,token,fixtureIds.admin]);
      await setUser(fixtureIds.employeeUser);
      const result=await db.query<{id:string}>(`select public.record_qr_punch_action($1,$2,$3,$4,'lunch_end') id`,[fixtureIds.tenant,device.rows[0].id,token,key]);
      const row=await db.query<{starts_afternoon_meal:boolean;source:string}>(`select starts_afternoon_meal,source from public.punch_records where id=$1`,[result.rows[0].id]);
      expect(row.rows[0]).toEqual({starts_afternoon_meal:true,source:'qr'});
      await expect(db.query(`select public.record_qr_punch_action($1,$2,$3,gen_random_uuid(),'clock_out')`,[fixtureIds.tenant,device.rows[0].id,token])).rejects.toThrow('QR token already used');
    } finally { await db.exec('rollback'); }
  });
  it("records an explicit meal with QR verification and consumes the code globally once", async () => {
    await db.exec('begin');
    try {
      const token='a'.repeat(64), key=crypto.randomUUID();
      const device=await db.query<{id:string}>(`insert into public.punch_qr_devices(tenant_id,name,paired_at,current_qr_hash,current_qr_expires_at,created_by)
        values($1,'測試打卡機',statement_timestamp(),encode(sha256(convert_to($2,'UTF8')),'hex'),statement_timestamp()+interval '2 minutes',$3) returning id`,[fixtureIds.tenant,token,fixtureIds.admin]);
      await setUser(fixtureIds.employeeUser);
      const result=await db.query<{id:string}>(`select public.record_qr_punch_action($1,$2,$3,$4,'meal_afternoon') id`,[fixtureIds.tenant,device.rows[0].id,token,key]);
      const row=await db.query<{punch_action:string; source:string}>(`select punch_action,source from public.punch_records where id=$1`,[result.rows[0].id]);
      expect(row.rows[0]).toEqual({punch_action:'meal_afternoon',source:'qr'});
      const retry=await db.query<{id:string}>(`select public.record_qr_punch_action($1,$2,$3,$4,'meal_afternoon') id`,[fixtureIds.tenant,device.rows[0].id,token,key]);
      expect(retry.rows[0].id).toBe(result.rows[0].id);
      await expect(db.query(`select public.record_qr_punch_action($1,$2,$3,gen_random_uuid(),'clock_out')`,[fixtureIds.tenant,device.rows[0].id,token])).rejects.toThrow('QR token already used');
    } finally { await db.exec('rollback'); }
  });
  it("records a meal correction with its purpose and keeps it pending manager approval", async () => {
    await db.exec('begin');
    try {
      await setUser(fixtureIds.employeeUser);
      const result=await db.query<{id:string}>(`select public.request_punch_correction_action($1,(statement_timestamp() at time zone 'Asia/Taipei')::date,'clock_out',statement_timestamp(),'Asia/Taipei','忘記打卡了',gen_random_uuid(),'meal_morning') id`,[fixtureIds.tenant]);
      const row=await db.query<{punch_action:string}>(`select punch_action from public.punch_correction_requests where id=$1`,[result.rows[0].id]);
      expect(row.rows[0].punch_action).toBe('meal_morning');
      const decisions=await db.query(`select * from public.punch_correction_decisions where correction_request_id=$1`,[result.rows[0].id]);
      expect(decisions.rows).toHaveLength(0);
    } finally { await db.exec('rollback'); }
  });
  it("leases due push jobs once and cancels reminders for interrupted meals", async () => {
    await db.exec('begin');
    try {
      const date=(await db.query<{date:string}>(`select to_char((statement_timestamp() at time zone 'Asia/Taipei')::date,'YYYY-MM-DD') date`)).rows[0].date;
      const meal=await db.query<{id:string}>(`insert into public.punch_records(tenant_id,employee_id,work_date,event_type,punch_action,occurred_at,client_occurred_at,timezone,source,latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by)
        values($1,$2,$3,'clock_out','meal_morning',statement_timestamp()-interval '27 minutes',statement_timestamp()-interval '27 minutes','Asia/Taipei','web_gps',25.1291,121.7841,15,statement_timestamp(),gen_random_uuid(),$4) returning id`,[fixtureIds.tenant,fixtureIds.employee,date,fixtureIds.employeeUser]);
      const first=await db.query<{jobs: {id:string}[]}>(`select public.claim_meal_push_jobs_v2() jobs`);
      expect(first.rows[0].jobs).toHaveLength(1);
      const second=await db.query<{jobs: unknown[]}>(`select public.claim_meal_push_jobs_v2() jobs`);
      expect(second.rows[0].jobs).toHaveLength(0);
      await db.query(`insert into public.punch_records(tenant_id,employee_id,work_date,event_type,punch_action,occurred_at,client_occurred_at,timezone,source,latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by)
        values($1,$2,$3,'clock_in','meal_end',statement_timestamp(),statement_timestamp(),'Asia/Taipei','web_gps',25.1291,121.7841,15,statement_timestamp(),gen_random_uuid(),$4)`,[fixtureIds.tenant,fixtureIds.employee,date,fixtureIds.employeeUser]);
      await db.query(`select public.claim_meal_push_jobs_v2()`);
      const job=await db.query<{completed_at:string|null}>(`select completed_at from public.meal_push_jobs where punch_id=$1`,[meal.rows[0].id]);
      expect(job.rows).toHaveLength(2);
      expect(job.rows.every((row) => row.completed_at !== null)).toBe(true);
    } finally { await db.exec('rollback'); }
  });

  it("applies every migration to a real PostgreSQL-compatible engine", async () => {
    const result = await db.query<{ count: number }>("select count(*)::integer count from public.payroll_periods");
    expect(result.rows[0].count).toBe(0);
  });

  it("stops a continuous shift after two punches", async () => {
    await db.exec("begin");
    try {
      await setUser(fixtureIds.admin);
      const version = await db.query<{ id: string }>(`
        insert into public.schedule_versions(tenant_id,period_start,period_end,version,status,created_by)
        select $1,d,d,99,'draft',$2
        from (select (clock_timestamp() at time zone 'Asia/Taipei')::date d) dates
        returning id`, [fixtureIds.tenant, fixtureIds.admin]);
      await db.query(`insert into public.schedule_assignments(tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by)
        select $1,$2,$3,(clock_timestamp() at time zone 'Asia/Taipei')::date,$4,$5`, [
        fixtureIds.tenant, version.rows[0].id, fixtureIds.employee, fixtureIds.holidayShift, fixtureIds.admin,
      ]);
      await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, version.rows[0].id]);
      await db.query(`insert into public.punch_records(
        tenant_id,employee_id,work_date,event_type,occurred_at,client_occurred_at,timezone,source,
        latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by
      ) values
        ($1,$2,(clock_timestamp() at time zone 'Asia/Taipei')::date,'clock_in',clock_timestamp()-interval '3 minutes',clock_timestamp()-interval '3 minutes','Asia/Taipei','web_gps',25.1291,121.7841,15,clock_timestamp()-interval '3 minutes',$3,$4),
        ($1,$2,(clock_timestamp() at time zone 'Asia/Taipei')::date,'clock_out',clock_timestamp()-interval '2 minutes',clock_timestamp()-interval '2 minutes','Asia/Taipei','web_gps',25.1291,121.7841,15,clock_timestamp()-interval '2 minutes',$5,$4)`, [
        fixtureIds.tenant, fixtureIds.employee, crypto.randomUUID(), fixtureIds.employeeUser, crypto.randomUUID(),
      ]);
      await setUser(fixtureIds.employeeUser);
      await expect(db.query(
        "select public.record_gps_punch($1,$2,clock_timestamp(),'Asia/Taipei',25.1291,121.7841,15,true)",
        [fixtureIds.tenant, crypto.randomUUID()],
      )).rejects.toThrow(/scheduled punch sequence complete/);
    } finally {
      await db.exec("rollback");
      await setUser(fixtureIds.admin);
    }
  });

  it("grants only selected supervisor permissions and protects permission management", async () => {
    await setUser(fixtureIds.admin);
    await db.query("select public.set_employee_admin_permissions($1,$2,$3)", [
      fixtureIds.tenant, fixtureIds.employee, ["schedule.manage", "request.manage"],
    ]);
    const access = await db.query<{ result: { account_linked: boolean; permissions: string[] } }>(
      "select public.get_employee_admin_permissions($1,$2) result",
      [fixtureIds.tenant, fixtureIds.employee],
    );
    expect(access.rows[0].result).toMatchObject({
      account_linked: true,
      permissions: ["request.manage", "schedule.manage"],
    });

    await setUser(fixtureIds.employeeUser);
    const workspace = await db.query<{
      can_manage_schedule: boolean;
      can_manage_request: boolean;
      can_manage_employee: boolean;
      can_manage_access: boolean;
    }>("select can_manage_schedule,can_manage_request,can_manage_employee,can_manage_access from public.get_current_workspace_context()");
    expect(workspace.rows[0]).toEqual({
      can_manage_schedule: true,
      can_manage_request: true,
      can_manage_employee: false,
      can_manage_access: false,
    });
    await expect(db.query("select public.set_employee_admin_permissions($1,$2,$3)", [
      fixtureIds.tenant, fixtureIds.employee, ["payroll.manage"],
    ])).rejects.toThrow(/access.manage permission required/);

    await setUser(fixtureIds.admin);
    await db.query("select public.set_employee_admin_permissions($1,$2,$3)", [fixtureIds.tenant, fixtureIds.employee, []]);
    const audit = await db.query<{ count: number }>(
      "select count(*)::integer count from public.audit_logs where entity_id=$1 and action='employee.admin_permissions_changed'",
      [fixtureIds.employee],
    );
    expect(audit.rows[0].count).toBe(2);
  });

  it("keeps unassigned days distinct from explicit days off through publication", async () => {
    await setUser(fixtureIds.admin);
    await db.query(`insert into public.holiday_calendar_entries(tenant_id,holiday_date,name,kind) values
      ($1,'2026-11-04','測試國定假日','national'),
      ($1,'2026-11-05','測試公司休假','company'),
      ($1,'2026-11-07','測試補班日','makeup_workday')`, [fixtureIds.tenant]);
    const draft = await db.query<{ id: string }>(
      "select public.create_schedule_draft($1,'2026-11-02','2026-11-08') id",
      [fixtureIds.tenant],
    );
    const defaults = await db.query<{ work_date: string; code: string }>(`
      select sa.work_date::text,s.code from public.schedule_assignments sa
      join public.shifts s on s.id=sa.shift_id
      where sa.schedule_version_id=$1 order by sa.work_date`, [draft.rows[0].id]);
    expect(defaults.rows).toEqual([
      { work_date: "2026-11-03", code: "WEEKDAY_SPLIT_OCT2026" },
      { work_date: "2026-11-04", code: "HOLIDAY_CONTINUOUS" },
      { work_date: "2026-11-06", code: "WEEKDAY_SPLIT_OCT2026" },
      { work_date: "2026-11-07", code: "WEEKDAY_SPLIT_OCT2026" },
      { work_date: "2026-11-08", code: "HOLIDAY_CONTINUOUS" },
    ]);
    const mondayClosure = await db.query<{ is_store_closed: boolean; shift_id: string | null }>(
      "select is_store_closed,shift_id from public.schedule_assignments where schedule_version_id=$1 and work_date='2026-11-02'",
      [draft.rows[0].id],
    );
    expect(mondayClosure.rows).toEqual([{ is_store_closed: true, shift_id: null }]);

    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant,
      draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: "2026-11-03", shift_id: null }]),
    ]);
    const remaining = await db.query<{ count: number }>(
      "select count(*)::integer count from public.schedule_assignments where schedule_version_id=$1",
      [draft.rows[0].id],
    );
    expect(remaining.rows[0].count).toBe(5);

    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant,
      draft.rows[0].id,
      JSON.stringify([
        { employee_id: fixtureIds.employee, work_date: "2026-11-02", shift_id: null, is_day_off: true },
        { employee_id: fixtureIds.employee, work_date: "2026-11-03", shift_id: null, is_day_off: true },
      ]),
    ]);
    const offRows = await db.query<{ work_date: string; is_day_off: boolean; shift_id: string | null }>(
      "select work_date::text,is_day_off,shift_id from public.schedule_assignments where schedule_version_id=$1 and is_day_off order by work_date",
      [draft.rows[0].id],
    );
    expect(offRows.rows).toEqual([
      { work_date: "2026-11-02", is_day_off: true, shift_id: null },
      { work_date: "2026-11-03", is_day_off: true, shift_id: null },
    ]);

    await expect(db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: "2026-11-06", shift_id: fixtureIds.octoberShift, is_day_off: true }]),
    ])).rejects.toThrow(/day off cannot have a shift/);

    await expect(db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant,
      draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: "2026-11-08", shift_id: fixtureIds.weekdayShift }]),
    ])).rejects.toThrow(/shift does not match date default/);

    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, draft.rows[0].id]);
    const leaveType = await db.query<{ id: string }>(
      "insert into public.leave_types(tenant_id,code,name) values($1,'REST_DAY_TEST','排休驗證假') returning id",
      [fixtureIds.tenant],
    );
    await setUser(fixtureIds.employeeUser);
    const publishedOff = await db.query<{ work_date: string }>(
      "select work_date::text from public.get_my_published_days_off('2026-11-02','2026-11-08')",
    );
    expect(publishedOff.rows.map((row) => row.work_date)).toEqual(["2026-11-02", "2026-11-03"]);
    const publishedShifts = await db.query<{ work_date: string }>(
      "select distinct work_date::text from public.get_my_published_schedule('2026-11-02','2026-11-08') order by work_date",
    );
    expect(publishedShifts.rows.map((row) => row.work_date)).not.toContain("2026-11-03");
    await expect(db.query(
      "select public.create_work_request($1,'leave',$2,'2026-11-03 00:00','2026-11-04 00:00','測試排休請假申請',$3)",
      [fixtureIds.tenant, leaveType.rows[0].id, "10000000-0000-4000-8000-000000000030"],
    )).rejects.toThrow(/leave date requires/);
    await setUser(fixtureIds.admin);
    const run = await db.query<{ id: string }>(
      "select public.calculate_attendance_v1($1,'2026-11-02','2026-11-03') id", [fixtureIds.tenant],
    );
    const attendance = await db.query<{ count: number }>(
      "select count(*)::integer count from public.attendance_days where calculation_run_id=$1", [run.rows[0].id],
    );
    expect(attendance.rows[0].count).toBe(0);
    const nextDraft = await db.query<{ id: string }>(
      "select public.create_schedule_draft($1,'2026-11-02','2026-11-08') id", [fixtureIds.tenant],
    );
    const copiedOff = await db.query<{ count: number }>(
      "select count(*)::integer count from public.schedule_assignments where schedule_version_id=$1 and is_day_off",
      [nextDraft.rows[0].id],
    );
    expect(copiedOff.rows[0].count).toBe(2);
  });

  it("defaults Monday to store closure and permits opening or leaving it unassigned", async () => {
    await setUser(fixtureIds.admin);
    const draft = await db.query<{ id: string }>(
      "select public.create_schedule_draft($1,'2026-11-09','2026-11-15') id", [fixtureIds.tenant],
    );
    const monday = "2026-11-09";
    const readMonday = () => db.query<{ shift_id: string | null; is_store_closed: boolean }>(
      "select shift_id,is_store_closed from public.schedule_assignments where schedule_version_id=$1 and work_date=$2",
      [draft.rows[0].id, monday],
    );
    expect((await readMonday()).rows).toEqual([{ shift_id: null, is_store_closed: true }]);

    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: monday, shift_id: fixtureIds.octoberShift }]),
    ]);
    expect((await readMonday()).rows).toEqual([{ shift_id: fixtureIds.octoberShift, is_store_closed: false }]);

    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: monday, shift_id: null }]),
    ]);
    expect((await readMonday()).rows).toEqual([]);

    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: monday, shift_id: null, is_store_closed: true }]),
    ]);
    expect((await readMonday()).rows).toEqual([{ shift_id: null, is_store_closed: true }]);
    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: "2026-11-10", shift_id: null, is_store_closed: true }]),
    ]);
    const weekdayClosure = await db.query<{ is_store_closed: boolean; shift_id: string | null }>(
      "select is_store_closed,shift_id from public.schedule_assignments where schedule_version_id=$1 and work_date='2026-11-10'",
      [draft.rows[0].id],
    );
    expect(weekdayClosure.rows).toEqual([{ is_store_closed: true, shift_id: null }]);
    await expect(db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, draft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: "2026-11-14", shift_id: null, is_store_closed: true }]),
    ])).rejects.toThrow(/store closure must be a weekday/);

    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, draft.rows[0].id]);
    await setUser(fixtureIds.employeeUser);
    const closed = await db.query<{ work_date: string }>(
      "select work_date::text from public.get_my_published_store_closed('2026-11-09','2026-11-15')",
    );
    expect(closed.rows).toEqual([{ work_date: monday }, { work_date: "2026-11-10" }]);
    const shifts = await db.query<{ work_date: string }>(
      "select distinct work_date::text from public.get_my_published_schedule('2026-11-09','2026-11-15')",
    );
    expect(shifts.rows.map((row) => row.work_date)).not.toContain(monday);

    await setUser(fixtureIds.admin);
    const run = await db.query<{ id: string }>(
      "select public.calculate_attendance_v1($1,'2026-11-09','2026-11-09') id", [fixtureIds.tenant],
    );
    const closureAttendance = await db.query<{ count: number }>(
      "select count(*)::integer count from public.attendance_days where calculation_run_id=$1", [run.rows[0].id],
    );
    expect(closureAttendance.rows[0].count).toBe(0);
    const nextDraft = await db.query<{ id: string }>(
      "select public.create_schedule_draft($1,'2026-11-09','2026-11-15') id", [fixtureIds.tenant],
    );
    const copied = await db.query<{ is_store_closed: boolean }>(
      "select is_store_closed from public.schedule_assignments where schedule_version_id=$1 and work_date=$2",
      [nextDraft.rows[0].id, monday],
    );
    expect(copied.rows).toEqual([{ is_store_closed: true }]);

    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, nextDraft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: monday, shift_id: null }]),
    ]);
    const stillUnassigned = await db.query<{ count: number }>(
      "select count(*)::integer count from public.schedule_assignments where schedule_version_id=$1 and work_date=$2",
      [nextDraft.rows[0].id, monday],
    );
    expect(stillUnassigned.rows[0].count).toBe(0);
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, nextDraft.rows[0].id]);
    const revisedDraft = await db.query<{ id: string }>(
      "select public.create_schedule_draft($1,'2026-11-09','2026-11-15') id", [fixtureIds.tenant],
    );
    const newDefault = await db.query<{ is_store_closed: boolean }>(
      "select is_store_closed from public.schedule_assignments where schedule_version_id=$1 and work_date=$2",
      [revisedDraft.rows[0].id, monday],
    );
    expect(newDefault.rows).toEqual([{ is_store_closed: true }]);
    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, revisedDraft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: monday, shift_id: null }]),
    ]);
    await db.exec(readFileSync(join(migrationsDirectory, "202609230046_backfill_monday_drafts.sql"), "utf8"));
    const backfilled = await db.query<{ is_store_closed: boolean }>(
      "select is_store_closed from public.schedule_assignments where schedule_version_id=$1 and work_date=$2",
      [revisedDraft.rows[0].id, monday],
    );
    expect(backfilled.rows).toEqual([{ is_store_closed: true }]);
    const publishedUnassigned = await db.query<{ count: number }>(
      "select count(*)::integer count from public.schedule_assignments where schedule_version_id=$1 and work_date=$2",
      [nextDraft.rows[0].id, monday],
    );
    expect(publishedUnassigned.rows[0].count).toBe(0);

    await db.query(
      "insert into public.holiday_calendar_entries(tenant_id,holiday_date,name,kind) values($1,'2026-11-16','測試週一國定假日','national')",
      [fixtureIds.tenant],
    );
    const specialDraft = await db.query<{ id: string }>(
      "select public.create_schedule_draft($1,'2026-11-16','2026-11-22') id", [fixtureIds.tenant],
    );
    const specialDefault = await db.query<{ is_store_closed: boolean }>(
      "select is_store_closed from public.schedule_assignments where schedule_version_id=$1 and work_date='2026-11-16'",
      [specialDraft.rows[0].id],
    );
    expect(specialDefault.rows).toEqual([{ is_store_closed: true }]);
    await db.query("select public.save_schedule_assignments($1,$2,$3::jsonb)", [
      fixtureIds.tenant, specialDraft.rows[0].id,
      JSON.stringify([{ employee_id: fixtureIds.employee, work_date: "2026-11-16", shift_id: fixtureIds.octoberShift }]),
    ]);
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, specialDraft.rows[0].id]);
    await setUser(fixtureIds.employeeUser);
    const openedMonday = await db.query<{ work_date: string; shift_code: string }>(
      "select distinct work_date::text,shift_code from public.get_my_published_schedule('2026-11-16','2026-11-16')",
    );
    expect(openedMonday.rows).toEqual([{ work_date: "2026-11-16", shift_code: "WEEKDAY_SPLIT_OCT2026" }]);
  });

  it("keeps an in-progress overnight checkout on the original work date", async () => {
    await setUser(fixtureIds.admin);
    await db.query("insert into auth.users(id,email) values($1,'overnight@example.test')", [fixtureIds.overnightUser]);
    await db.query("insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active')", [fixtureIds.tenant, fixtureIds.overnightUser]);
    await db.query(`insert into public.employees(id,tenant_id,auth_user_id,employee_no,full_name,hire_date,status)
      values($1,$2,$3,'E002','跨日測試員工','2026-12-01','active')`, [fixtureIds.overnightEmployee, fixtureIds.tenant, fixtureIds.overnightUser]);
    await db.query(`insert into public.employee_auth_accounts(employee_id,tenant_id,auth_user_id,username,status)
      values($1,$2,$3,'overnight001','active')`, [fixtureIds.overnightEmployee, fixtureIds.tenant, fixtureIds.overnightUser]);
    await db.query(`insert into public.employment_records(tenant_id,employee_id,employment_type,hire_date,status,effective_from)
      values($1,$2,'part_time','2026-12-01','active','2026-12-01')`, [fixtureIds.tenant, fixtureIds.overnightEmployee]);
    const version = await db.query<{ id: string; work_date: string }>(`
      with dates as (select (clock_timestamp() at time zone 'Asia/Taipei')::date - 1 work_date),
      version as (
        insert into public.schedule_versions(
          tenant_id,period_start,period_end,version,status,created_by
        ) select $1,work_date,work_date,1,'draft',$2 from dates returning id,period_start
      ) select id,period_start::text work_date from version`, [fixtureIds.tenant, fixtureIds.admin]);
    await db.query(`insert into public.schedule_assignments(
      tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by
    ) values($1,$2,$3,$4,$5,$6)`, [
      fixtureIds.tenant, version.rows[0].id, fixtureIds.overnightEmployee,
      version.rows[0].work_date, fixtureIds.overnightShift, fixtureIds.admin,
    ]);
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, version.rows[0].id]);
    await db.query(`insert into public.punch_records(
      tenant_id,employee_id,work_date,event_type,occurred_at,client_occurred_at,timezone,source,
      latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by
    ) values($1,$2,$3,'clock_in',clock_timestamp()-interval '1 minute',clock_timestamp()-interval '1 minute',
      'Asia/Taipei','web_gps',25.1291,121.7841,15,clock_timestamp()-interval '1 minute',$4,$5)`, [
      fixtureIds.tenant, fixtureIds.overnightEmployee, version.rows[0].work_date,
      crypto.randomUUID(), fixtureIds.overnightUser,
    ]);
    await setUser(fixtureIds.overnightUser);
    const checkout = await db.query<{ id: string }>(
      "select public.record_gps_punch($1,$2,clock_timestamp(),'Asia/Taipei',25.1291,121.7841,15,true) id",
      [fixtureIds.tenant, crypto.randomUUID()],
    );
    const punch = await db.query<{ work_date: string; event_type: string }>(
      "select work_date::text,event_type::text from public.punch_records where id=$1", [checkout.rows[0].id],
    );
    expect(punch.rows[0]).toEqual({ work_date: version.rows[0].work_date, event_type: "clock_out" });
  });

  it("uses the rule effective on each work date and treats extra corrections as unmatched evidence", async () => {
    await setUser(fixtureIds.admin);
    const rule = await db.query<{ id: string }>(
      "select public.create_attendance_rule_set($1,60,60,'2026-09-09') id", [fixtureIds.tenant],
    );
    const version = await db.query<{ id: string }>(`insert into public.schedule_versions(
      tenant_id,period_start,period_end,version,status,created_by
    ) values($1,'2026-09-08','2026-09-09',1,'draft',$2) returning id`,
    [fixtureIds.tenant, fixtureIds.admin]);
    for (const date of ["2026-09-08", "2026-09-09"]) {
      await db.query(`insert into public.schedule_assignments(
        tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by
      ) values($1,$2,$3,$4,$5,$6)`, [
        fixtureIds.tenant, version.rows[0].id, fixtureIds.employee, date, fixtureIds.weekdayShift, fixtureIds.admin,
      ]);
      for (const [event, time] of [["clock_in", "10:30"], ["clock_out", "14:00"], ["clock_in", "16:00"], ["clock_out", "21:00"]]) {
        await db.query(`insert into public.punch_records(
          tenant_id,employee_id,work_date,event_type,occurred_at,client_occurred_at,timezone,source,
          latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by
        ) values($1,$2,$3,$4,($3::date+$5::time) at time zone 'Asia/Taipei',
          ($3::date+$5::time) at time zone 'Asia/Taipei','Asia/Taipei','web_gps',25.1291,121.7841,15,
          ($3::date+$5::time) at time zone 'Asia/Taipei',$6,$7)`, [
          fixtureIds.tenant, fixtureIds.employee, date, event, time, crypto.randomUUID(), fixtureIds.employeeUser,
        ]);
      }
    }
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, version.rows[0].id]);
    const correction = await db.query<{ id: string }>(`insert into public.punch_correction_requests(
      tenant_id,employee_id,work_date,proposed_event_type,proposed_occurred_at,timezone,reason,idempotency_key,requested_by
    ) values($1,$2,'2026-09-08','clock_in','2026-09-08 11:00'::timestamp at time zone 'Asia/Taipei',
      'Asia/Taipei','測試已存在完整卡時的額外補卡',$3,$4) returning id`, [
      fixtureIds.tenant, fixtureIds.employee, crypto.randomUUID(), fixtureIds.employeeUser,
    ]);
    await db.query(`insert into public.punch_correction_decisions(
      tenant_id,correction_request_id,decision,review_note,decided_by
    ) values($1,$2,'approved','測試核准額外補卡',$3)`, [fixtureIds.tenant, correction.rows[0].id, fixtureIds.admin]);
    await setUser(fixtureIds.admin);
    const run = await db.query<{ id: string }>("select public.calculate_attendance($1,'2026-09-08','2026-09-09') id", [fixtureIds.tenant]);
    const days = await db.query<{ work_date: string; version: number; late_minutes: number }>(`
      select ad.work_date::text,ars.version,aseg.late_minutes from public.attendance_days ad
      join public.attendance_rule_sets ars on ars.id=ad.rule_set_id
      join public.attendance_segments aseg on aseg.attendance_day_id=ad.id and aseg.segment_order=1
      where ad.calculation_run_id=$1 order by ad.work_date`, [run.rows[0].id]);
    expect(days.rows).toEqual([
      { work_date: "2026-09-08", version: 1, late_minutes: 30 },
      { work_date: "2026-09-09", version: 2, late_minutes: 0 },
    ]);
    expect(rule.rows[0].id).toBeTruthy();
    const firstSegment = await db.query<{ raw: string | null; correction: string | null; unmatched: number }>(`
      select aseg.clock_in_punch_id raw,aseg.clock_in_correction_id correction,
        (select count(*)::integer from public.attendance_exceptions ae
          where ae.attendance_day_id=ad.id and ae.exception_type='unmatched_punch') unmatched
      from public.attendance_days ad join public.attendance_segments aseg
        on aseg.attendance_day_id=ad.id and aseg.segment_order=1
      where ad.calculation_run_id=$1 and ad.work_date='2026-09-08'`, [run.rows[0].id]);
    expect(firstSegment.rows[0].raw).not.toBeNull();
    expect(firstSegment.rows[0].correction).toBeNull();
    expect(firstSegment.rows[0].unmatched).toBe(1);
  });

  it("allows leave on a special date only when a published assignment exists", async () => {
    await setUser(fixtureIds.admin);
    const version = await db.query<{ id: string }>(`insert into public.schedule_versions(
      tenant_id,period_start,period_end,version,status,created_by
    ) values($1,'2026-10-10','2026-10-10',1,'draft',$2) returning id`,
    [fixtureIds.tenant, fixtureIds.admin]);
    await db.query(`insert into public.schedule_assignments(
      tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by
    ) values($1,$2,$3,'2026-10-10',$4,$5)`, [
      fixtureIds.tenant, version.rows[0].id, fixtureIds.employee, fixtureIds.holidayShift, fixtureIds.admin,
    ]);
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, version.rows[0].id]);
    const leaveType = await db.query<{ id: string }>(
      "insert into public.leave_types(tenant_id,code,name) values($1,'SPECIAL_TEST','測試假') returning id",
      [fixtureIds.tenant],
    );
    await setUser(fixtureIds.employeeUser);
    await expect(db.query(`select public.create_work_request(
      $1,'leave',$2,'2026-10-10 10:00','2026-10-10 11:00','已發布週末班表請假測試',$3)`,
      [fixtureIds.tenant, leaveType.rows[0].id, crypto.randomUUID()])).resolves.toBeTruthy();
    await expect(db.query(`select public.create_work_request(
      $1,'leave',$2,'2026-10-17 10:00','2026-10-17 11:00','未發布週末班表請假測試',$3)`,
      [fixtureIds.tenant, leaveType.rows[0].id, crypto.randomUUID()])).rejects.toThrow(/published assignment/);
  });

  it("versions workplace settings and enforces the configured geofence", async () => {
    await setUser(fixtureIds.admin);
    await db.query("select public.save_workplace_settings($1,current_date,$2,$3,$4,$5,$6,$7,$8)", [
      fixtureIds.tenant, "測試門市", "台灣測試地址", 25.129, 121.784, 150, 100, "enforced",
    ]);
    await setUser(fixtureIds.employeeUser);
    const inside = await db.query<{ id: string }>(
      "select public.record_gps_punch($1,$2,clock_timestamp(),$3,$4,$5,$6,true) id",
      [fixtureIds.tenant, crypto.randomUUID(), "Asia/Taipei", 25.1291, 121.7841, 15],
    );
    const evidence = await db.query<{ location_verification: string; workplace_setting_version_id: string | null }>(
      "select location_verification,workplace_setting_version_id from public.punch_records where id=$1",
      [inside.rows[0].id],
    );
    expect(evidence.rows[0]).toMatchObject({ location_verification: "inside_geofence" });
    expect(evidence.rows[0].workplace_setting_version_id).not.toBeNull();

    await expect(db.query(
      `insert into public.punch_records(tenant_id,employee_id,work_date,event_type,client_occurred_at,timezone,source,latitude,longitude,accuracy_m,location_consent_at,idempotency_key,created_by)
       values($1,$2,current_date,'clock_out',clock_timestamp(),'Asia/Taipei','web_gps',24,120,10,clock_timestamp(),$3,$4)`,
      [fixtureIds.tenant, fixtureIds.employee, crypto.randomUUID(), fixtureIds.employeeUser],
    )).rejects.toThrow(/geofence rejected/);
  });

  it("runs payroll lifecycle, preserves adjustments, and exposes only locked self data", async () => {
    await setUser(fixtureIds.admin);
    await db.query("select public.save_payroll_settings($1,$2,25,5,1,'monthly',$3)", [fixtureIds.tenant, "2026-01-01", "測試規則"]);
    await db.query(`select public.save_payroll_statutory_settings(
      $1,$2,115000,200000,10000,200000,51700,300000,60000,240,
      120,1333333,120,1666667,0,2000000,$3)`, [fixtureIds.tenant, "2026-01-01", "測試用法定費率與平日加班級距"]);
    await db.query("select public.save_employee_compensation($1,$2,$3,'monthly',3600000,$4)", [fixtureIds.tenant, fixtureIds.employee, "2026-01-01", "月薪 36,000"]);
    await db.query(`select public.save_employee_statutory_profile(
      $1,$2,$3,3600000,3600000,3600000,0,3600000,0,0,$4)`,
      [fixtureIds.tenant, fixtureIds.employee, "2026-01-01", "測試員工投保級距"]);
    await db.query("insert into public.leave_types(tenant_id,code,name) values($1,'PERSONAL','事假')", [fixtureIds.tenant]);
    const leaveType = await db.query<{ id: string }>("select id from public.leave_types where tenant_id=$1 and code='PERSONAL'", [fixtureIds.tenant]);
    await db.query("select public.save_leave_pay_rule($1,$2,$3,0,$4)", [fixtureIds.tenant, leaveType.rows[0].id, "2026-01-01", "事假測試設定為不給薪"]);
    // Historical payroll fixtures keep their period as the live request window moves.
    const requests = await db.query<{ id: string }>(`insert into public.work_requests(
      tenant_id,employee_id,request_type,leave_type_id,starts_at,ends_at,timezone,requested_minutes,reason,idempotency_key,requested_by
    ) values
      ($1,$2,'leave',$3,'2026-09-08 10:00+08','2026-09-08 12:00+08','Asia/Taipei',120,'薪資連動測試請假',gen_random_uuid(),$4),
      ($1,$2,'overtime',null,'2026-09-09 21:00+08','2026-09-09 23:00+08','Asia/Taipei',120,'薪資連動測試加班',gen_random_uuid(),$4)
    returning id`, [fixtureIds.tenant, fixtureIds.employee, leaveType.rows[0].id, fixtureIds.employeeUser]);
    for (const request of requests.rows) {
      await db.query("select public.decide_work_request($1,$2,'approved','薪資整合測試核准')", [fixtureIds.tenant, request.id]);
    }
    const period = await db.query<{ id: string }>("select public.create_payroll_period($1,$2,null) id", [fixtureIds.tenant, "2026-09-01"]);
    const periodId = period.rows[0].id;
    await db.query("select public.calculate_payroll_draft($1,$2)", [fixtureIds.tenant, periodId]);
    const entry = await db.query<{ id: string }>("select id from public.payroll_entries where payroll_period_id=$1", [periodId]);
    const adjustmentKey = crypto.randomUUID();
    await db.query("select public.add_payroll_adjustment_once($1,$2,'earning','測試津貼',10000,$3,$4)", [fixtureIds.tenant, entry.rows[0].id, "保留人工調整", adjustmentKey]);
    await db.query("select public.calculate_payroll_draft($1,$2)", [fixtureIds.tenant, periodId]);
    const totals = await db.query<{ gross_cents: number; deduction_cents: number; manual_items: number }>(
      `select pe.gross_cents,pe.deduction_cents,(select count(*)::integer from public.payroll_items pi where pi.payroll_entry_id=pe.id and pi.source='manual') manual_items
       from public.payroll_entries pe where pe.id=$1`, [entry.rows[0].id],
    );
    expect(totals.rows[0]).toEqual({ gross_cents: 3_650_000, deduction_cents: 175_800, manual_items: 1 });
    const linkedItems = await db.query<{ code: string; amount_cents: number }>(
      "select code,amount_cents from public.payroll_items where payroll_entry_id=$1 and code in ('OVERTIME','UNPAID_LEAVE','LABOR_INSURANCE','EMPLOYMENT_INSURANCE','HEALTH_INSURANCE') order by code",
      [entry.rows[0].id],
    );
    expect(linkedItems.rows).toEqual([
      { code: "EMPLOYMENT_INSURANCE", amount_cents: 7_200 },
      { code: "HEALTH_INSURANCE", amount_cents: 55_800 },
      { code: "LABOR_INSURANCE", amount_cents: 82_800 },
      { code: "OVERTIME", amount_cents: 40_000 },
      { code: "UNPAID_LEAVE", amount_cents: 30_000 },
    ]);
    await db.query("select public.review_payroll_period($1,$2,$3)", [fixtureIds.tenant, periodId, "已逐筆核對薪資設定與人工調整"]);
    await signAllPayrollEntries(periodId);
    await expect(db.query("select public.add_payroll_adjustment($1,$2,'earning','鎖定後修改',1,'')", [fixtureIds.tenant, entry.rows[0].id])).rejects.toThrow();

    await db.exec("set role authenticated");
    await setUser(fixtureIds.employeeUser);
    const employeeRows = await db.query<{ count: number }>("select count(*)::integer count from public.payroll_entries");
    expect(employeeRows.rows[0].count).toBe(1);
    const employeeNotifications = await db.query<{ title: string }>("select title from public.notifications where recipient_user_id=$1", [fixtureIds.employeeUser]);
    expect(employeeNotifications.rows.map((row) => row.title)).toEqual(expect.arrayContaining(["申請已核准", "薪資已簽收，薪資單已發布"]));
    await setUser(fixtureIds.outsider);
    const outsiderRows = await db.query<{ count: number }>("select count(*)::integer count from public.payroll_entries");
    expect(outsiderRows.rows[0].count).toBe(0);
    await db.exec("reset role");
  });

  it("requires per-employee receipt signatures, publishes only signed self data and preserves voided versions on reopening", async () => {
    await db.exec("begin");
    const otherUser = "20000000-0000-4000-8000-000000000001";
    const otherEmployee = "20000000-0000-4000-8000-000000000002";
    async function rejected(action: () => Promise<unknown>, pattern: RegExp) {
      await db.exec("savepoint receipt_rejection");
      await expect(action()).rejects.toThrow(pattern);
      await db.exec("rollback to savepoint receipt_rejection; release savepoint receipt_rejection");
    }
    try {
      await setUser(fixtureIds.admin);
      await db.query("insert into auth.users(id,email) values($1,'receipt-worker@example.test')",[otherUser]);
      await db.query("insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active')",[fixtureIds.tenant,otherUser]);
      await db.query(`insert into public.employees(id,tenant_id,auth_user_id,employee_no,full_name,hire_date,status)
        values($1,$2,$3,'RECEIPT-02','簽收測試員工乙','2026-01-01','active')`,[otherEmployee,fixtureIds.tenant,otherUser]);
      await db.query("select public.save_employee_compensation($1,$2,'2026-01-01','monthly',3800000,'簽收測試薪資')",[fixtureIds.tenant,otherEmployee]);
      await db.query("select public.save_employee_statutory_profile($1,$2,'2026-01-01',3800000,3800000,3800000,0,3800000,0,0,'簽收測試投保')",[fixtureIds.tenant,otherEmployee]);
      const workers = (await db.query<{id:string}>("select id from public.employees where tenant_id=$1 and status='active'",[fixtureIds.tenant])).rows;
      for (const worker of workers) {
        await db.query("select public.save_employee_compensation($1,$2,'2027-01-01','monthly',3800000,'領薪簽收測試薪資設定')",[fixtureIds.tenant,worker.id]);
        await db.query("select public.save_employee_statutory_profile($1,$2,'2027-01-01',3800000,3800000,3800000,0,3800000,0,0,'領薪簽收測試投保設定')",[fixtureIds.tenant,worker.id]);
      }
      const period = (await db.query<{id:string}>("select public.create_payroll_period($1,'2027-02-01',null) id",[fixtureIds.tenant])).rows[0].id;
      await db.query("select public.calculate_payroll_draft($1,$2)",[fixtureIds.tenant,period]);
      const entries = (await db.query<{id:string;employee_id:string}>("select id,employee_id from public.payroll_entries where payroll_period_id=$1",[period])).rows;
      expect(entries.length).toBeGreaterThanOrEqual(2);
      const a = entries.find(entry=>entry.employee_id===fixtureIds.employee)!.id;
      const b = entries.find(entry=>entry.employee_id===otherEmployee)!.id;
      await rejected(()=>db.query("select public.get_payroll_signing_entry($1,$2)",[fixtureIds.tenant,a]),/reviewed payroll/);
      await db.query("select public.review_payroll_period($1,$2,'主管已逐筆核對並準備現場領薪簽收')",[fixtureIds.tenant,period]);
      await rejected(()=>db.query("select public.set_payroll_period_status($1,$2,'locked')",[fixtureIds.tenant,period]),/receipts required/);
      const load = async(id:string)=>(await db.query<{data:{snapshot_hash:string;snapshot:{net_cents:number;items:{source:string}[]}}}>("select public.get_payroll_signing_entry($1,$2) data",[fixtureIds.tenant,id])).rows[0].data;
      const initial = await load(a), other = await load(b), key = crypto.randomUUID();
      expect(initial.snapshot.items.length).toBeGreaterThan(0);
      expect(initial.snapshot.items.every(item => typeof item.source === "string")).toBe(true);
      const sign = (id:string,hash:string,retryKey=crypto.randomUUID(),signature=testSignature,ack=true)=>db.query<{data:{receipt:{id:string;snapshot:{net_cents:number}};period_status:string}}>(
        "select public.sign_payroll_receipt($1,$2,$3,$4::jsonb,$5,$6) data",[fixtureIds.tenant,id,hash,JSON.stringify(signature),ack,retryKey]);
      await rejected(()=>sign(a,initial.snapshot_hash,crypto.randomUUID(),[]),/signature.*required/);
      await rejected(()=>sign(a,initial.snapshot_hash,crypto.randomUUID(),testSignature,false),/acknowledgement required/);
      await rejected(()=>sign(a,"0".repeat(32)),/snapshot changed/);
      await setUser(fixtureIds.employeeUser);
      await rejected(()=>sign(a,initial.snapshot_hash),/permission required/);
      await rejected(()=>load(b),/permission required/);
      await setUser(fixtureIds.admin);
      const first = (await sign(a,initial.snapshot_hash,key)).rows[0].data;
      expect(first.period_status).toBe("reviewed");
      expect(first.receipt.snapshot.net_cents).toBe(initial.snapshot.net_cents);
      expect((await sign(a,initial.snapshot_hash,key)).rows[0].data.receipt.id).toBe(first.receipt.id);
      expect((await sign(a,initial.snapshot_hash)).rows[0].data.receipt.id).toBe(first.receipt.id);
      await rejected(()=>sign(b,other.snapshot_hash,key),/retry key conflict/);
      expect((await db.query<{count:number}>("select count(*)::integer count from public.payroll_receipts where payroll_period_id=$1",[period])).rows[0].count).toBe(1);
      await db.exec("set role authenticated");
      await setUser(fixtureIds.employeeUser);
      expect((await db.query("select id from public.payroll_entries where payroll_period_id=$1",[period])).rows).toEqual([{id:a}]);
      expect((await db.query("select id from public.payroll_receipts where payroll_period_id=$1",[period])).rows).toEqual([{id:first.receipt.id}]);
      await rejected(()=>db.query("update public.payroll_receipts set signature='[]'::jsonb where id=$1",[first.receipt.id]),/permission denied/);
      await setUser(otherUser);
      expect((await db.query("select id from public.payroll_entries where payroll_period_id=$1",[period])).rows).toHaveLength(0);
      expect((await db.query("select id from public.payroll_receipts where payroll_period_id=$1",[period])).rows).toHaveLength(0);
      await setUser(fixtureIds.outsider);
      expect((await db.query("select id from public.payroll_receipts where payroll_period_id=$1",[period])).rows).toHaveLength(0);
      await db.exec("reset role");
      await setUser(fixtureIds.admin);
      await rejected(()=>db.query("update public.payroll_entries set net_cents=net_cents where id=$1",[a]),/only draft/);
      await db.query("select public.set_payroll_period_status($1,$2,'draft')",[fixtureIds.tenant,period]);
      expect((await db.query("select receipt_id from public.payroll_receipt_voids where receipt_id=$1",[first.receipt.id])).rows).toHaveLength(1);
      await rejected(()=>db.query("delete from public.payroll_receipts where id=$1",[first.receipt.id]),/append-only/);
      await rejected(()=>db.query("delete from public.payroll_receipt_voids where receipt_id=$1",[first.receipt.id]),/append-only/);
      await db.query("select public.add_payroll_adjustment_once($1,$2,'earning','重新核對津貼',10000,'更正後重新簽收',gen_random_uuid())",[fixtureIds.tenant,a]);
      await db.query("select public.review_payroll_period($1,$2,'已重新核對更正後的薪資與領款金額')",[fixtureIds.tenant,period]);
      const updated = await load(a);
      expect(updated.snapshot_hash).not.toBe(initial.snapshot_hash);
      expect(updated.snapshot.net_cents).toBe(initial.snapshot.net_cents+10000);
      await rejected(()=>sign(a,initial.snapshot_hash),/snapshot changed/);
      await rejected(()=>sign(a,initial.snapshot_hash,key),/retry key conflict/);
      await signAllPayrollEntries(period);
      expect((await db.query<{status:string}>("select status from public.payroll_periods where id=$1",[period])).rows[0].status).toBe("locked");
      expect((await db.query("select id from public.payroll_receipts where payroll_period_id=$1",[period])).rows).toHaveLength(entries.length+1);
      expect((await db.query<{net:number}>("select (snapshot->>'net_cents')::integer net from public.payroll_receipts where id=$1",[first.receipt.id])).rows[0].net).toBe(initial.snapshot.net_cents);
      await rejected(()=>db.query("select public.set_payroll_period_status($1,$2,'draft')",[fixtureIds.tenant,period]),/invalid payroll status transition/);
      await db.exec("set role authenticated");
      await setUser(otherUser);
      expect((await db.query("select id from public.payroll_entries where payroll_period_id=$1",[period])).rows).toEqual([{id:b}]);
      await setUser(fixtureIds.employeeUser);
      expect((await db.query("select id from public.payroll_receipts where payroll_period_id=$1",[period])).rows).toHaveLength(2);
      expect((await db.query("select receipt_id from public.payroll_receipt_voids where receipt_id=$1",[first.receipt.id])).rows).toHaveLength(1);
    } finally { await db.exec("rollback"); await db.exec("reset role"); await setUser(fixtureIds.admin); }
  });

  it("excludes a non-paid owner from review and signing without changing other pay, and keeps that choice in future drafts", async () => {
    await db.exec("begin");
    const bossUser="50000000-0000-4000-8000-000000000001",boss="50000000-0000-4000-8000-000000000002";
    async function rejected(action:()=>Promise<unknown>,pattern:RegExp) {
      await db.exec("savepoint participation_reject"); await expect(action()).rejects.toThrow(pattern);
      await db.exec("rollback to savepoint participation_reject; release savepoint participation_reject");
    }
    try {
      await setUser(fixtureIds.admin);
      const workers=(await db.query<{id:string}>("select id from public.employees where tenant_id=$1 and status='active'",[fixtureIds.tenant])).rows;
      for(const worker of workers) {
        await db.query("select public.save_employee_compensation($1,$2,'2027-01-01','monthly',3800000,'計薪名單測試薪資')",[fixtureIds.tenant,worker.id]);
        await db.query("select public.save_employee_statutory_profile($1,$2,'2027-01-01',3800000,3800000,3800000,0,3800000,0,0,'計薪名單測試投保')",[fixtureIds.tenant,worker.id]);
      }
      await db.query("insert into auth.users(id,email) values($1,'non-paid-owner@example.test')",[bossUser]);
      await db.query("insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active')",[fixtureIds.tenant,bossUser]);
      await db.query("insert into public.membership_roles(tenant_id,membership_id,role_id) select tenant_id,id,$3 from public.tenant_memberships where tenant_id=$1 and user_id=$2",[fixtureIds.tenant,bossUser,fixtureIds.role]);
      await db.query("insert into public.employees(id,tenant_id,auth_user_id,employee_no,full_name,hire_date,status) values($1,$2,$3,'NO-PAY','不計薪老闆娘','2026-01-01','active')",[boss,fixtureIds.tenant,bossUser]);
      const period=(await db.query<{id:string}>("select public.create_payroll_period($1,'2027-07-01',null) id",[fixtureIds.tenant])).rows[0].id;
      await db.query("select public.calculate_payroll_draft($1,$2)",[fixtureIds.tenant,period]);
      const bossEntry=(await db.query<{id:string}>("select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2",[period,boss])).rows[0].id;
      const paidEntry=(await db.query<{id:string}>("select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2",[period,fixtureIds.employee])).rows[0].id;
      await db.query("select public.add_payroll_adjustment_once($1,$2,'earning','保留原人工調整',10000,'設定名單不得影響',gen_random_uuid())",[fixtureIds.tenant,paidEntry]);
      const before=(await db.query("select id,gross_cents,deduction_cents,net_cents from public.payroll_entries where payroll_period_id=$1 and employee_id<>$2 order by id",[period,boss])).rows;
      const setIncluded=(id:string,included:boolean)=>db.query("select public.set_employee_payroll_participation($1,$2,$3,'老闆娘，不需要計薪')",[fixtureIds.tenant,id,included]);
      await setUser(fixtureIds.outsider);
      await rejected(()=>setIncluded(boss,false),/permission required/);
      await setUser(fixtureIds.admin);
      await rejected(()=>setIncluded(fixtureIds.employee,false),/nonzero or manual/);
      await setIncluded(boss,false);
      expect((await db.query("select id,gross_cents,deduction_cents,net_cents from public.payroll_entries where payroll_period_id=$1 and employee_id<>$2 order by id",[period,boss])).rows).toEqual(before);
      expect((await db.query<{payroll_excluded:boolean}>("select payroll_excluded from public.payroll_entries where id=$1",[bossEntry])).rows[0].payroll_excluded).toBe(true);
      await rejected(()=>db.query("select public.add_payroll_adjustment($1,$2,'earning','不可替不計薪人員加項',100,'')",[fixtureIds.tenant,bossEntry]),/excluded payroll/);
      await setUser(bossUser);
      expect((await db.query<{allowed:boolean}>("select public.current_user_has_permission($1,'payroll.manage') allowed",[fixtureIds.tenant])).rows[0].allowed).toBe(true);
      expect((await db.query<{status:string;auth_user_id:string}>("select status,auth_user_id from public.employees where id=$1",[boss])).rows[0]).toEqual({status:"active",auth_user_id:bossUser});
      await setUser(fixtureIds.admin);
      await setIncluded(boss,true);
      expect((await db.query<{payroll_excluded:boolean}>("select payroll_excluded from public.payroll_entries where id=$1",[bossEntry])).rows[0].payroll_excluded).toBe(false);
      await rejected(()=>db.query("select public.review_payroll_period($1,$2,'不應忽略恢復計薪者缺少的資料')",[fixtureIds.tenant,period]),/unresolved blockers/);
      await setIncluded(boss,false);
      const calculated=await db.query<{count:number}>("select public.calculate_payroll_draft($1,$2) count",[fixtureIds.tenant,period]);
      expect(calculated.rows[0].count).toBe(before.length);
      expect((await db.query("select id,gross_cents,deduction_cents,net_cents from public.payroll_entries where payroll_period_id=$1 and employee_id<>$2 order by id",[period,boss])).rows).toEqual(before);
      await db.query("select public.review_payroll_period($1,$2,'已確認老闆娘不計薪並完成其他人核對')",[fixtureIds.tenant,period]);
      await rejected(()=>db.query("select public.get_payroll_signing_entry($1,$2)",[fixtureIds.tenant,bossEntry]),/reviewed payroll/);
      await signAllPayrollEntries(period);
      expect((await db.query<{status:string}>("select status from public.payroll_periods where id=$1",[period])).rows[0].status).toBe("locked");
      expect((await db.query("select id from public.payroll_receipts where payroll_entry_id=$1",[bossEntry])).rows).toHaveLength(0);
      const future=(await db.query<{id:string}>("select public.create_payroll_period($1,'2027-08-01',null) id",[fixtureIds.tenant])).rows[0].id;
      await db.query("select public.calculate_payroll_draft($1,$2)",[fixtureIds.tenant,future]);
      expect((await db.query("select id from public.payroll_entries where payroll_period_id=$1 and employee_id=$2",[future,boss])).rows).toHaveLength(0);
    } finally { await db.exec("rollback"); await db.exec("reset role"); await setUser(fixtureIds.admin); }
  });

  it("automatically calculates hourly attendance and still blocks incomplete snapshots at review", async () => {
    await setUser(fixtureIds.admin);
    await db.query("select public.save_employee_compensation($1,$2,'2026-01-01','hourly',20000,'時薪測試')", [
      fixtureIds.tenant, fixtureIds.overnightEmployee,
    ]);
    await db.query(`select public.save_employee_statutory_profile(
      $1,$2,'2026-01-01',3000000,3000000,3000000,0,3000000,0,0,'時薪投保測試')`, [
      fixtureIds.tenant, fixtureIds.overnightEmployee,
    ]);
    const version = await db.query<{ id: string }>(`insert into public.schedule_versions(
      tenant_id,period_start,period_end,version,status,created_by
    ) values($1,'2026-12-08','2026-12-08',1,'draft',$2) returning id`,
    [fixtureIds.tenant, fixtureIds.admin]);
    await db.query(`insert into public.schedule_assignments(
      tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by
    ) values($1,$2,$3,'2026-12-08',$4,$5)`, [
      fixtureIds.tenant, version.rows[0].id, fixtureIds.overnightEmployee, fixtureIds.weekdayShift, fixtureIds.admin,
    ]);
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, version.rows[0].id]);
    const period = await db.query<{ id: string }>(
      "select public.create_payroll_period($1,'2026-12-01',null) id", [fixtureIds.tenant],
    );
    await db.query("select public.calculate_payroll_draft($1,$2)", [fixtureIds.tenant, period.rows[0].id]);
    const hourlyEntry=(await db.query<{id:string;source_snapshot:{attendance:{days:Array<{work_date:string}>}}}>(`select id,source_snapshot from public.payroll_entries where payroll_period_id=$1 and employee_id=$2`,[period.rows[0].id,fixtureIds.overnightEmployee])).rows[0];
    expect(hourlyEntry.source_snapshot.attendance.days.some(day=>day.work_date==='2026-12-08')).toBe(true);
    // Simulate incomplete imported evidence to retain the review integrity guard.
    await db.query(`update public.payroll_entries set source_snapshot=jsonb_set(source_snapshot,'{attendance,days}','[]'::jsonb) where id=$1`,[hourlyEntry.id]);
    await expect(db.query("select public.review_payroll_period($1,$2,'已檢查時薪員工本期資料完整性')", [
      fixtureIds.tenant, period.rows[0].id,
    ])).rejects.toThrow(/missing attendance calculations/);
  });

  it("grants statutory annual leave by anniversary and deducts approved requests", async () => {
    await setUser(fixtureIds.admin);
    await db.query(
      "insert into public.leave_types(tenant_id,code,name) values($1,'ANNUAL','特別休假') on conflict(tenant_id,code) do nothing",
      [fixtureIds.tenant],
    );
    const policy = await db.query<{ id: string }>(
      "select public.save_annual_leave_policy($1,$2,480,$3) id",
      [fixtureIds.tenant, "2026-01-01", "勞動基準法第 38 條週年制測試"],
    );
    await expect(db.query(
      "update public.annual_leave_policy_versions set standard_day_minutes=420 where id=$1",
      [policy.rows[0].id],
    )).rejects.toThrow(/immutable/);

    await setUser(fixtureIds.employeeUser);
    const initial = await db.query<{ balance: { configured: boolean; available_minutes: number; standard_day_minutes: number } }>(
      "select public.get_my_annual_leave_balance($1) balance",
      ["2026-09-21"],
    );
    expect(initial.rows[0].balance).toMatchObject({ configured: true, available_minutes: 1_440, standard_day_minutes: 480 });

    const request = await db.query<{ id: string }>(`select public.create_work_request(
      $1,'leave',(select id from public.leave_types where tenant_id=$1 and code='ANNUAL'),
      '2026-09-22 10:00','2026-09-22 12:00','法定特休扣抵測試',$2) id`,
      [fixtureIds.tenant, crypto.randomUUID()]);
    await setUser(fixtureIds.admin);
    await db.query("select public.decide_work_request($1,$2,'approved','核准特休測試')", [fixtureIds.tenant, request.rows[0].id]);
    const afterApproval = await db.query<{ balance: { available_minutes: number; used_minutes: number } }>(
      "select public.get_annual_leave_balance($1,$2,$3) balance",
      [fixtureIds.tenant, fixtureIds.employee, "2026-09-22"],
    );
    expect(afterApproval.rows[0].balance).toMatchObject({ available_minutes: 1_320, used_minutes: 120 });

    await setUser(fixtureIds.employeeUser);
    const excessive = await db.query<{ id: string }>(`select public.create_work_request(
      $1,'leave',(select id from public.leave_types where tenant_id=$1 and code='ANNUAL'),
      '2026-09-24 00:00','2026-09-24 23:59','超過法定特休餘額測試',$2) id`,
      [fixtureIds.tenant, crypto.randomUUID()]);
    await setUser(fixtureIds.admin);
    await expect(db.query(
      "select public.decide_work_request($1,$2,'approved','應阻擋超額核准')",
      [fixtureIds.tenant, excessive.rows[0].id],
    )).rejects.toThrow(/insufficient annual leave balance/);

    const anniversary = await db.query<{ balance: { available_minutes: number; used_minutes: number; grants: Array<{ service_milestone_months: number; settlement_status: string }> } }>(
      "select public.get_annual_leave_balance($1,$2,$3) balance",
      [fixtureIds.tenant, fixtureIds.employee, "2027-01-01"],
    );
    expect(anniversary.rows[0].balance).toMatchObject({ available_minutes: 3_360, used_minutes: 0 });
    expect(anniversary.rows[0].balance.grants).toEqual(expect.arrayContaining([
      expect.objectContaining({ service_milestone_months: 6, settlement_status: "pending" }),
      expect.objectContaining({ service_milestone_months: 12, settlement_status: "not_due" }),
    ]));
  });

  it("lets personnel inspect annual leave balances and approved deductions without approval permission", async () => {
    await db.exec("begin");
    try {
      await setUser(fixtureIds.admin);
      const personnelUser = crypto.randomUUID();
      const personnelRole = crypto.randomUUID();
      await db.query("insert into auth.users(id,email) values($1,$2)", [personnelUser, `${personnelUser}@example.test`]);
      await db.query("insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active')", [fixtureIds.tenant, personnelUser]);
      await db.query("insert into public.roles(id,tenant_id,code,name,is_system) values($1,$2,$3,'人事測試',false)",
        [personnelRole, fixtureIds.tenant, `personnel_${personnelUser.slice(0, 8)}`]);
      await db.query(`insert into public.role_permissions(tenant_id,role_id,permission_id)
        select $1,$2,id from public.permissions where code='employee.manage'`, [fixtureIds.tenant, personnelRole]);
      await db.query(`insert into public.membership_roles(tenant_id,membership_id,role_id)
        select tenant_id,id,$2 from public.tenant_memberships where tenant_id=$1 and user_id=$3`,
      [fixtureIds.tenant, personnelRole, personnelUser]);
      await setUser(personnelUser);
      await db.exec("set role authenticated");
      const balance = await db.query<{ balance: { available_minutes: number; used_minutes: number } }>(
        "select public.get_annual_leave_balance($1,$2,$3) balance",
        [fixtureIds.tenant, fixtureIds.employee, "2026-09-22"]);
      expect(balance.rows[0].balance).toMatchObject({ available_minutes: 1_320, used_minutes: 120 });
      const usages = await db.query<{ work_request_id: string }>(
        "select work_request_id from public.annual_leave_usages where tenant_id=$1 and employee_id=$2",
        [fixtureIds.tenant, fixtureIds.employee]);
      expect(usages.rows).toHaveLength(1);
      const request = await db.query<{ reason: string; decision: string }>(`
        select wr.reason,d.decision from public.work_requests wr
        join public.work_request_decisions d on d.work_request_id=wr.id
        where wr.id=$1`, [usages.rows[0].work_request_id]);
      expect(request.rows[0]).toMatchObject({ reason: "法定特休扣抵測試", decision: "approved" });
      const permissions = await db.query<{ can_approve: boolean }>(
        "select public.current_user_has_permission($1,'request.manage') can_approve", [fixtureIds.tenant]);
      expect(permissions.rows[0].can_approve).toBe(false);
    } finally {
      await db.exec("reset role");
      await db.exec("rollback");
      await setUser(fixtureIds.admin);
    }
  });

  it("excludes leave grants from a corrected hire date and retains their audit history", async () => {
    await db.exec("begin");
    try {
      await setUser(fixtureIds.admin);
      const employeeId = crypto.randomUUID();
      await db.query(`insert into public.employees(id,tenant_id,employee_no,full_name,hire_date,status)
        values($1,$2,'E-HIRE-FIX','到職日修正測試','2026-03-03','active')`,
      [employeeId, fixtureIds.tenant]);
      const balance = (asOf: string) => db.query<{
        balance: { available_minutes: number; grants: Array<{ id: string; granted_days: number; period_start: string }> }
      }>("select public.get_annual_leave_balance($1,$2,$3) balance", [fixtureIds.tenant, employeeId, asOf]);
      const initial = await balance("2026-09-23");
      expect(initial.rows[0].balance.available_minutes).toBe(1_440);
      expect(initial.rows[0].balance.grants).toHaveLength(1);

      await db.query("update public.employees set hire_date='2021-03-03' where id=$1", [employeeId]);
      const corrected = await balance("2026-09-23");
      expect(corrected.rows[0].balance.available_minutes).toBe(7_200);
      expect(corrected.rows[0].balance.grants).toMatchObject([
        { granted_days: 15, period_start: "2026-03-03" },
      ]);
      const retained = await db.query<{ count: number }>(
        "select count(*)::integer count from public.annual_leave_grants where employee_id=$1", [employeeId]);
      expect(retained.rows[0].count).toBe(2);
      await db.exec("savepoint old_grant_adjustment");
      await expect(db.query("select public.add_annual_leave_adjustment($1,$2,60,$3)", [
        fixtureIds.tenant, initial.rows[0].balance.grants[0].id, "舊到職日批次不可調整",
      ])).rejects.toThrow(/superseded by hire date/);
      await db.exec("rollback to savepoint old_grant_adjustment");

      await db.query("update public.employees set hire_date='2021-03-04' where id=$1", [employeeId]);
      const correctedAgain = await balance("2026-09-23");
      expect(correctedAgain.rows[0].balance.available_minutes).toBe(7_200);
      expect(correctedAgain.rows[0].balance.grants).toMatchObject([
        { granted_days: 15, period_start: "2026-03-04" },
      ]);
      await db.query("select public.add_annual_leave_adjustment($1,$2,60,$3)", [
        fixtureIds.tenant, correctedAgain.rows[0].balance.grants[0].id, "測試人工調整保護",
      ]);
      await db.exec("savepoint guarded_hire_date");
      await expect(db.query("update public.employees set hire_date='2021-03-05' where id=$1", [employeeId]))
        .rejects.toThrow(/requires annual leave reconciliation/);
      await db.exec("rollback to savepoint guarded_hire_date");
    } finally {
      await db.exec("rollback");
      await setUser(fixtureIds.admin);
    }
  });

  it("charges full-day leave as one standard workday while keeping timed leave hourly", async () => {
    await setUser(fixtureIds.employeeUser);
    const leaveType = await db.query<{ id: string }>(
      "select id from public.leave_types where tenant_id=$1 and code='ANNUAL'", [fixtureIds.tenant],
    );
    const fullDay = await db.query<{ id: string }>(`select public.create_work_request(
      $1,'leave',$2,'2026-09-25 00:00','2026-09-26 00:00','整日特休扣抵測試',$3) id`,
      [fixtureIds.tenant, leaveType.rows[0].id, crypto.randomUUID()]);
    const timed = await db.query<{ id: string }>(`select public.create_work_request(
      $1,'leave',$2,'2026-09-29 10:00','2026-09-29 12:00','指定時段特休測試',$3) id`,
      [fixtureIds.tenant, leaveType.rows[0].id, crypto.randomUUID()]);
    const amounts = await db.query<{ id: string; requested_minutes: number }>(
      "select id,requested_minutes from public.work_requests where id in ($1,$2)",
      [fullDay.rows[0].id, timed.rows[0].id],
    );
    expect(new Map(amounts.rows.map((row) => [row.id, row.requested_minutes]))).toEqual(new Map([
      [fullDay.rows[0].id, 480], [timed.rows[0].id, 120],
    ]));
    await setUser(fixtureIds.admin);
    await db.query("select public.decide_work_request($1,$2,'approved','核准整日特休')", [fixtureIds.tenant, fullDay.rows[0].id]);
    const usage = await db.query<{ used_minutes: number }>(
      "select used_minutes from public.annual_leave_usages where work_request_id=$1", [fullDay.rows[0].id],
    );
    expect(usage.rows.reduce((total, row) => total + row.used_minutes, 0)).toBe(480);
  });

  it("covers every segment of an overnight shift with full-day leave", async () => {
    await setUser(fixtureIds.admin);
    const version = await db.query<{ id: string }>(`insert into public.schedule_versions(
      tenant_id,period_start,period_end,version,status,created_by
    ) values($1,'2026-12-15','2026-12-15',1,'draft',$2) returning id`,
    [fixtureIds.tenant, fixtureIds.admin]);
    await db.query(`insert into public.schedule_assignments(
      tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by
    ) values($1,$2,$3,'2026-12-15',$4,$5)`, [
      fixtureIds.tenant, version.rows[0].id, fixtureIds.overnightEmployee, fixtureIds.overnightShift, fixtureIds.admin,
    ]);
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, version.rows[0].id]);
    const leaveType = await db.query<{ id: string }>(
      "select id from public.leave_types where tenant_id=$1 and code='PERSONAL'", [fixtureIds.tenant],
    );
    await setUser(fixtureIds.overnightUser);
    const request = await db.query<{ id: string }>(`select public.create_work_request(
      $1,'leave',$2,'2026-12-15 00:00','2026-12-16 00:00','跨午夜班整日請假測試',$3) id`,
      [fixtureIds.tenant, leaveType.rows[0].id, crypto.randomUUID()]);
    await setUser(fixtureIds.admin);
    await db.query("select public.decide_work_request($1,$2,'approved','核准整日請假')", [fixtureIds.tenant, request.rows[0].id]);
    const run = await db.query<{ id: string }>(
      "select public.calculate_attendance($1,'2026-12-15','2026-12-15') id", [fixtureIds.tenant],
    );
    const day = await db.query<{ status: string; scheduled_minutes: number; approved_leave_minutes: number }>(
      "select status,scheduled_minutes,approved_leave_minutes from public.attendance_days where calculation_run_id=$1 and employee_id=$2 and work_date='2026-12-15'",
      [run.rows[0].id, fixtureIds.overnightEmployee],
    );
    expect(day.rows[0]).toMatchObject({ status: "leave", scheduled_minutes: 1440, approved_leave_minutes: 1440 });
  });

  it("lets only admins delete selected punches while preserving evidence and recalculating attendance", async () => {
    await setUser(fixtureIds.admin);
    const version = await db.query<{ id: string }>(`insert into public.schedule_versions(
      tenant_id,period_start,period_end,version,status,created_by
    ) values($1,'2026-12-22','2026-12-22',1,'draft',$2) returning id`,
    [fixtureIds.tenant, fixtureIds.admin]);
    await db.query(`insert into public.schedule_assignments(
      tenant_id,schedule_version_id,employee_id,work_date,shift_id,created_by
    ) values($1,$2,$3,'2026-12-22',$4,$5)`, [
      fixtureIds.tenant, version.rows[0].id, fixtureIds.employee, fixtureIds.weekdayShift, fixtureIds.admin,
    ]);
    await db.query("select public.publish_schedule($1,$2)", [fixtureIds.tenant, version.rows[0].id]);
    const punches = await db.query<{ id: string }>(`insert into public.punch_records(
      tenant_id,employee_id,work_date,event_type,occurred_at,client_occurred_at,timezone,source,
      idempotency_key,created_by
    ) values
      ($1,$2,'2026-12-22','clock_in','2026-12-22 10:00+08','2026-12-22 10:00+08','Asia/Taipei','qr',$3,$4),
      ($1,$2,'2026-12-22','clock_out','2026-12-22 14:00+08','2026-12-22 14:00+08','Asia/Taipei','qr',$5,$4)
    returning id`, [fixtureIds.tenant, fixtureIds.employee, crypto.randomUUID(), fixtureIds.employeeUser, crypto.randomUUID()]);
    const ids = punches.rows.map((row) => row.id);
    const firstRun = await db.query<{ id: string }>(
      "select public.calculate_attendance($1,'2026-12-22','2026-12-22') id", [fixtureIds.tenant]);
    const oldSegments = await db.query<{ count: number }>(`select count(*)::integer count
      from public.attendance_segments where attendance_day_id in
      (select id from public.attendance_days where calculation_run_id=$1)
      and (clock_in_punch_id=any($2::uuid[]) or clock_out_punch_id=any($2::uuid[]))`, [firstRun.rows[0].id, ids]);
    expect(oldSegments.rows[0].count).toBeGreaterThan(0);

    await setUser(fixtureIds.employeeUser);
    await expect(db.query("select public.void_punch_records($1,$2::uuid[],$3)", [fixtureIds.tenant, ids, "測試錯誤打卡刪除"])).rejects.toThrow(/attendance.punch_delete permission required/);
    await setUser(fixtureIds.admin);
    await expect(db.query("select public.void_punch_records($1,$2::uuid[],$3)", [fixtureIds.tenant, [ids[0], ids[0]], "測試重複選取"])).rejects.toThrow(/distinct punch records/);
    const deleted = await db.query<{ count: number }>("select public.void_punch_records($1,$2::uuid[],$3) count", [fixtureIds.tenant, ids, "測試錯誤打卡刪除"]);
    expect(deleted.rows[0].count).toBe(2);
    const retained = await db.query<{ count: number; deleted: number; actor: string }>(`select
      count(*)::integer count, count(*) filter(where voided_at is not null)::integer deleted,
      min(voided_by::text) actor from public.punch_records where id=any($1::uuid[])`, [ids]);
    expect(retained.rows[0]).toEqual({ count: 2, deleted: 2, actor: fixtureIds.admin });
    const active = await db.query<{ count: number }>(
      "select count(*)::integer count from public.active_punch_records where id=any($1::uuid[])", [ids]);
    expect(active.rows[0].count).toBe(0);
    await expect(db.query("delete from public.punch_records where id=$1", [ids[0]])).rejects.toThrow(/append-only/);
    const stale = await db.query<{ work_date: string }>(
      "select work_date::text from public.get_stale_voided_punch_dates($1)", [fixtureIds.tenant]);
    expect(stale.rows.some((row) => row.work_date === "2026-12-22")).toBe(true);
    const nextRun = await db.query<{ id: string }>(
      "select public.calculate_attendance($1,'2026-12-22','2026-12-22') id", [fixtureIds.tenant]);
    const nextSegments = await db.query<{ count: number }>(`select count(*)::integer count
      from public.attendance_segments where attendance_day_id in
      (select id from public.attendance_days where calculation_run_id=$1)
      and (clock_in_punch_id is not null or clock_out_punch_id is not null)`, [nextRun.rows[0].id]);
    expect(nextSegments.rows[0].count).toBe(0);
    const audit = await db.query<{ count: number }>(`select count(*)::integer count
      from public.audit_logs where tenant_id=$1 and action='punch.records_voided' and after_data->>'count'='2'`, [fixtureIds.tenant]);
    expect(audit.rows[0].count).toBe(1);
    const cleared = await db.query<{ work_date: string }>(
      "select work_date::text from public.get_stale_voided_punch_dates($1)", [fixtureIds.tenant]);
    expect(cleared.rows.some((row) => row.work_date === "2026-12-22")).toBe(false);
  });

  it("restricts audit history and rate-limits abnormal punch bursts", async () => {
    await setUser(fixtureIds.admin);
    await db.query("select public.record_self_password_change($1)", [fixtureIds.tenant]);
    const audit = await db.query<{ action: string }>("select action from public.get_audit_log_page($1,100,null)", [fixtureIds.tenant]);
    expect(audit.rows.some((row) => row.action === "payroll.status_changed")).toBe(true);
    expect(audit.rows.some((row) => row.action === "auth.password_changed")).toBe(true);
    await setUser(fixtureIds.employeeUser);
    await expect(db.query("select public.record_self_password_change($1)", [fixtureIds.tenant])).rejects.toThrow(/administrator membership required/);
    await expect(db.query("select * from public.get_audit_log_page($1,100,null)", [fixtureIds.tenant])).rejects.toThrow(/security.audit permission required/);

    const recentPunches = await db.query<{ count: number }>(
      "select count(*)::integer count from public.punch_records where tenant_id=$1 and employee_id=$2 and created_at>clock_timestamp()-interval '10 minutes'",
      [fixtureIds.tenant, fixtureIds.employee],
    );
    for (let index = recentPunches.rows[0].count; index < 20; index += 1) {
      await db.query(
        `insert into public.punch_records(tenant_id,employee_id,work_date,event_type,client_occurred_at,timezone,source,idempotency_key,created_by)
         values($1,$2,current_date,'clock_in',clock_timestamp(),'Asia/Taipei','qr',$3,$4)`,
        [fixtureIds.tenant, fixtureIds.employee, crypto.randomUUID(), fixtureIds.employeeUser],
      );
    }
    await expect(db.query(
      `insert into public.punch_records(tenant_id,employee_id,work_date,event_type,client_occurred_at,timezone,source,idempotency_key,created_by)
       values($1,$2,current_date,'clock_in',clock_timestamp(),'Asia/Taipei','qr',$3,$4)`,
      [fixtureIds.tenant, fixtureIds.employee, crypto.randomUUID(), fixtureIds.employeeUser],
    )).rejects.toThrow(/punch rate limit exceeded/);
  });

  it("archives employees and only permanently deletes records without retained history", async () => {
    const cleanUser = "10000000-0000-4000-8000-000000000008";
    const cleanEmployee = "10000000-0000-4000-8000-000000000009";
    await db.query("insert into auth.users(id,email) values($1,$2)", [cleanUser, "clean-employee@example.test"]);
    await db.query("insert into public.tenant_memberships(tenant_id,user_id,status) values($1,$2,'active')", [fixtureIds.tenant, cleanUser]);
    await db.query(`insert into public.employees(id,tenant_id,auth_user_id,employee_no,full_name,hire_date,status)
      values($1,$2,$3,'E-CLEAN','誤建員工','2026-09-01','active')`, [cleanEmployee, fixtureIds.tenant, cleanUser]);
    await db.query("insert into public.employee_profiles(employee_id,tenant_id) values($1,$2)", [cleanEmployee, fixtureIds.tenant]);
    await db.query("insert into public.employee_contacts(employee_id,tenant_id) values($1,$2)", [cleanEmployee, fixtureIds.tenant]);
    await db.query(`insert into public.employment_records(tenant_id,employee_id,employment_type,hire_date,status,effective_from)
      values($1,$2,'full_time','2026-09-01','active','2026-09-01')`, [fixtureIds.tenant, cleanEmployee]);
    await db.query(`insert into public.employee_auth_accounts(employee_id,tenant_id,auth_user_id,username)
      values($1,$2,$3,'clean_employee')`, [cleanEmployee, fixtureIds.tenant, cleanUser]);

    await setUser(fixtureIds.admin);
    await db.query("select public.archive_employee($1,$2,$3)", [fixtureIds.tenant, cleanEmployee, "整合測試誤建員工封存"]);
    const archived = await db.query<{ status: string; archived: boolean; account_status: string; membership_status: string }>(`
      select e.status,e.archived_at is not null archived,eaa.status account_status,tm.status membership_status
      from public.employees e join public.employee_auth_accounts eaa on eaa.employee_id=e.id
      join public.tenant_memberships tm on tm.tenant_id=e.tenant_id and tm.user_id=e.auth_user_id
      where e.id=$1`, [cleanEmployee]);
    expect(archived.rows[0]).toEqual({ status: "terminated", archived: true, account_status: "suspended", membership_status: "suspended" });
    const eligible = await db.query<{ result: { eligible: boolean; blockers: string[] } }>(
      "select public.get_employee_deletion_eligibility($1,$2) result", [fixtureIds.tenant, cleanEmployee],
    );
    expect(eligible.rows[0].result).toMatchObject({ eligible: true, blockers: [] });
    await db.query("select public.delete_unreferenced_employee($1,$2)", [fixtureIds.tenant, cleanEmployee]);
    const deleted = await db.query<{ count: number }>("select count(*)::integer count from public.employees where id=$1", [cleanEmployee]);
    expect(deleted.rows[0].count).toBe(0);
    const revoked = await db.query<{ status: string }>("select status from public.tenant_memberships where tenant_id=$1 and user_id=$2", [fixtureIds.tenant, cleanUser]);
    expect(revoked.rows[0].status).toBe("revoked");

    const retained = await db.query<{ result: { eligible: boolean; blockers: string[] } }>(
      "select public.get_employee_deletion_eligibility($1,$2) result", [fixtureIds.tenant, fixtureIds.employee],
    );
    expect(retained.rows[0].result.eligible).toBe(false);
    expect(retained.rows[0].result.blockers).toEqual(expect.arrayContaining(["打卡紀錄", "薪資紀錄", "特休台帳"]));
  });
});
