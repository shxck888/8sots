import { MEAL_DURATION_MS } from "@/lib/punch-flow";

const taipeiTime = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function AutoAfternoonMealNote({ occurredAt }: { occurredAt: string }) {
  const start = new Date(occurredAt);
  const plannedEnd = new Date(start.getTime() + MEAL_DURATION_MS);
  return <small className="auto-afternoon-meal-note">自動開始下午吃飯 · 預計 30 分鐘（{taipeiTime.format(start)}–{taipeiTime.format(plannedEnd)}）</small>;
}
