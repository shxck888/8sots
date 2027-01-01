import type { PayrollSignature } from "@/lib/payroll-receipts";

export function SignaturePreview({ signature }: { signature: PayrollSignature }) {
  return <svg className="payroll-signature-preview" viewBox="0 0 1000 300" role="img" aria-label="員工領薪簽名">
    {signature.map((stroke, index) => <polyline key={index} points={stroke.map(([x, y]) => `${x * 1000},${y * 300}`).join(" ")}
      fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>)}
  </svg>;
}
