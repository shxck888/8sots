import { describe, expect, it } from "vitest";
import { disasterInputSchema, disasterUnavailableReason, disasterAnnualLeaveUnavailableReason, disasterStoreLeaveUnavailableReason, type DisasterEmployee } from "../lib/natural-disaster";

const employee: DisasterEmployee = { employeeId: "20000000-0000-4000-8000-000000000001", employeeNo: "HS001", name: "測試員工", status: "unchanged", canManageAnnualLeave: true, annualLeaveConfigured: true, annualLeaveAvailableMinutes: 1440, annualLeaveDayMinutes: 480, annualLeaveUsedMinutes: 0, annualLeaveManaged: false, monthlySalaryCents: 4900000, payBasis: "monthly", scheduledMinutes: 540, expectedToWork: true, hasAttendance: false, hasLeave: false, nationalHoliday: false, dailyAmountCents: 163333 };
describe("natural disaster settings", () => {
  it("allows a single explicit state per employee with a date and documented reason", () => {
    const payload={workDate:"2026-10-23",name:"颱風停班",note:"當日未出勤工資依約不計發",employees:[{employeeId:employee.employeeId,status:"stopped_unpaid"}]};
    expect(disasterInputSchema.safeParse(payload).success).toBe(true);
    expect(disasterInputSchema.safeParse({...payload,employees:[...payload.employees,...payload.employees]}).success).toBe(false);
    expect(disasterInputSchema.safeParse({...payload,workDate:"2026-02-30"}).success).toBe(false);
    expect(disasterInputSchema.safeParse({...payload,note:""}).success).toBe(false);
  });
  it("records store annual leave separately from statutory annual leave", () => {
    const payload = {workDate:"2026-10-23",name:"颱風停班",note:"店內年假處理紀錄",employees:[{employeeId:employee.employeeId,status:"store_annual_leave"}]};
    const result = disasterInputSchema.safeParse(payload);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.employees[0].status).toBe("store_annual_leave");
    expect(disasterStoreLeaveUnavailableReason({...employee,annualLeaveConfigured:false,annualLeaveAvailableMinutes:0})).toBeNull();
    expect(disasterStoreLeaveUnavailableReason({...employee,hasAttendance:true})).not.toBeNull();
    expect(disasterStoreLeaveUnavailableReason({...employee,canManageAnnualLeave:false})).toContain("權限");
  });
  it("requires employee confirmation and sufficient annual leave, while preserving an existing allocation", () => {
    const payload = {workDate:"2026-10-23",name:"颱風停班",note:"員工自願申請特休",employees:[{employeeId:employee.employeeId,status:"annual_leave"}]};
    expect(disasterInputSchema.safeParse(payload).success).toBe(false);
    expect(disasterInputSchema.safeParse({...payload,employees:[{...payload.employees[0],annualLeaveConfirmed:true}]}).success).toBe(true);
    expect(disasterAnnualLeaveUnavailableReason(employee)).toBeNull();
    expect(disasterAnnualLeaveUnavailableReason({...employee,annualLeaveAvailableMinutes:479})).toContain("不足");
    expect(disasterAnnualLeaveUnavailableReason({...employee,annualLeaveAvailableMinutes:0,annualLeaveManaged:true,annualLeaveUsedMinutes:480})).toBeNull();
    expect(disasterAnnualLeaveUnavailableReason({...employee,hasAttendance:true})).not.toBeNull();
    expect(disasterAnnualLeaveUnavailableReason({...employee,canManageAnnualLeave:false})).toContain("權限");
  });
  it("excludes attendance, approved leave, rest days, national holidays and missing salaries from bulk stoppage", () => {
    expect(disasterUnavailableReason(employee)).toBeNull();
    for(const values of [{hasAttendance:true},{hasLeave:true},{expectedToWork:false},{nationalHoliday:true},{payBasis:null}]) expect(disasterUnavailableReason({...employee,...values})).not.toBeNull();
  });
});
