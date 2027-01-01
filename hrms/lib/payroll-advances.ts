import type { Database } from "@/lib/database";

export type PayrollAdvance = Database["public"]["Tables"]["payroll_advances"]["Row"];

export const advanceMonthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
export const advancePaymentLabels = { cash: "現金", transfer: "轉帳" } as const;

export function advancePaymentLabel(method: string) {
  return method === "transfer" ? advancePaymentLabels.transfer : advancePaymentLabels.cash;
}

export function advanceStatus(advance: Pick<PayrollAdvance, "cancelled_at" | "paid_at" | "signed_at" | "reconcile_at" | "prepayment_signature_required">) {
  if (advance.cancelled_at) return advance.paid_at ? "付款登記已更正" : "已取消";
  if (!advance.paid_at) return advance.signed_at ? "已簽名・待付款" : "待簽名";
  if (advance.prepayment_signature_required) return "已付款";
  if (advance.signed_at) return "已簽收";
  return advance.reconcile_at ? "已對帳・待補簽" : "已付款・待補簽";
}

export function taipeiCalendarDate(value: string | Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(value));
}

export function defaultAdvanceMonth(today: string, closingDay: number) {
  if (Number(today.slice(8, 10)) <= closingDay) return today.slice(0, 7);
  const [year, month] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}
