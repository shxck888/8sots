/** Keep calculated items in their existing order, then manual deductions and earnings. */
export function sortPayrollItems<T extends { source?: string; kind: "earning" | "deduction" }>(items: readonly T[]): T[] {
  const rank = (item: T) => item.source !== "manual" ? 0 : item.kind === "deduction" ? 1 : 2;
  return [...items].sort((a, b) => rank(a) - rank(b));
}
