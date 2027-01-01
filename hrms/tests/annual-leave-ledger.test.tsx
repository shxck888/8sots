import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnnualLeaveLedger } from "../app/requests/annual-leave-ledger";

describe("annual leave ledger", () => {
  afterEach(() => vi.useRealTimers());

  it("shows the anniversary cutoff and approved usage behind the remaining balance", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-27T04:00:00Z"));
    const html = renderToStaticMarkup(<AnnualLeaveLedger balance={{
      configured: true, standardDayMinutes: 480, availableMinutes: 1_380,
      pendingMinutes: 60, usedMinutes: 120,
      grants: [{ id: "grant", grantedDays: 3, grantedMinutes: 1_440,
        usedMinutes: 120, adjustmentMinutes: 60, periodStart: "2026-07-01",
        periodEndExclusive: "2027-01-01", serviceMilestoneMonths: 6,
        settlementStatus: "not_due" }],
    }} ledger={{
      usages: [{ id: "usage", grantId: "grant", usedMinutes: 120,
        approvedAt: "2026-09-21T02:00:00Z", startsAt: "2026-09-22T02:00:00Z",
        endsAt: "2026-09-22T04:00:00Z", timezone: "Asia/Taipei",
        reason: "家中有事申請特休", reviewNote: "同意" }],
      adjustments: [{ id: "adjustment", grantId: "grant", minutes: 60,
        reason: "補正特休時數", createdAt: "2026-09-20T02:00:00Z" }],
    }} />);
    expect(html).toContain("2026-12-31");
    expect(html).toContain("剩餘 2 天 7 小時");
    expect(html).toContain("已核准扣抵 −2 小時");
    expect(html).toContain("家中有事申請特休");
    expect(html).toContain("補正特休時數");
  });
});
