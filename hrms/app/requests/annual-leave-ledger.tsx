import { formatTaipeiDateTime } from "@/lib/schedule-display";
import type { AnnualLeaveLedger as Ledger } from "@/lib/annual-leave-ledger";
import { annualLeavePeriodEnd, formatAnnualLeaveMinutes, fullDayLeaveDate, type AnnualLeaveBalance } from "@/lib/work-request-contract";

export function AnnualLeaveLedger({ balance, ledger }: { balance: AnnualLeaveBalance; ledger: Ledger }) {
  if (!balance.configured) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
  return <section aria-label="法定特休明細" className="annual-ledger">
    <header><h2>法定特休明細</h2><p>依到職週年取得；只有已核准申請會扣抵，待審申請不扣除。</p></header>
    {balance.grants.length ? balance.grants.map((grant) => {
      const grantUsages = ledger.usages.filter((usage) => usage.grantId === grant.id);
      const grantAdjustments = ledger.adjustments.filter((adjustment) => adjustment.grantId === grant.id);
      const remaining = grant.grantedMinutes + grant.adjustmentMinutes - grant.usedMinutes;
      const expired = grant.periodEndExclusive <= today;
      return <article className="annual-ledger-period" key={grant.id}>
        <div className="annual-ledger-period-header">
          <div><strong>{grant.periodStart} 至 {annualLeavePeriodEnd(grant.periodEndExclusive)}</strong><small>到職週年日前一日截止 · 法定 {grant.grantedDays} 天{grant.settlementStatus === "pending" ? " · 到期餘額待結清" : ""}</small></div>
          <span>{expired ? "到期未休" : "剩餘"} {formatAnnualLeaveMinutes(remaining, balance.standardDayMinutes)}</span>
        </div>
        <div className="annual-ledger-calculation">
          <span>法定取得 {formatAnnualLeaveMinutes(grant.grantedMinutes, balance.standardDayMinutes)}</span>
          <span>調整 {grant.adjustmentMinutes < 0 ? "−" : "+"}{formatAnnualLeaveMinutes(Math.abs(grant.adjustmentMinutes), balance.standardDayMinutes)}</span>
          <span>已核准扣抵 −{formatAnnualLeaveMinutes(grant.usedMinutes, balance.standardDayMinutes)}</span>
        </div>
        {grantUsages.length || grantAdjustments.length ? <ol className="annual-ledger-events">
          {[
            ...grantUsages.map((usage) => ({ type: "usage" as const, at: usage.approvedAt, usage })),
            ...grantAdjustments.map((adjustment) => ({ type: "adjustment" as const, at: adjustment.createdAt, adjustment })),
          ].sort((left, right) => right.at.localeCompare(left.at)).map((event) => event.type === "usage" ? <li key={`usage-${event.usage.id}`}>
            <div><strong>特休核准扣抵 · −{formatAnnualLeaveMinutes(event.usage.usedMinutes, balance.standardDayMinutes)}</strong><small>核准於 {formatTaipeiDateTime(event.usage.approvedAt)}</small></div>
            <p>{fullDayLeaveDate(event.usage.startsAt, event.usage.endsAt, event.usage.timezone) ?? `${formatTaipeiDateTime(event.usage.startsAt)} 至 ${formatTaipeiDateTime(event.usage.endsAt)}`} · {event.usage.reason}{event.usage.reviewNote ? ` · 審核備註：${event.usage.reviewNote}` : ""}</p>
          </li> : <li key={`adjustment-${event.adjustment.id}`}>
            <div><strong>人工調整 · {event.adjustment.minutes < 0 ? "−" : "+"}{formatAnnualLeaveMinutes(Math.abs(event.adjustment.minutes), balance.standardDayMinutes)}</strong><small>記錄於 {formatTaipeiDateTime(event.adjustment.createdAt)}</small></div>
            <p>{event.adjustment.reason}</p>
          </li>)}
        </ol> : <p className="annual-ledger-empty">本批次尚無核准扣抵或調整紀錄。</p>}
      </article>;
    }) : <p className="annual-ledger-empty">尚未取得法定特休批次。</p>}
  </section>;
}
