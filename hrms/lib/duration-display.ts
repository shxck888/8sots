export function formatHoursMinutes(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.max(0, Math.trunc(minutes)) : 0;
  return `${Math.floor(total / 60)} 小時 ${total % 60} 分`;
}
