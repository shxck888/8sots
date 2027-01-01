"use client";

import { useRef, type PointerEvent } from "react";
import type { PayrollSignature } from "@/lib/payroll-receipts";

export function SignaturePad({ value, onChange, disabled }: {
  value: PayrollSignature; onChange: (signature: PayrollSignature) => void; disabled: boolean;
}) {
  const strokes = useRef(value);
  const drawing = useRef<number | null>(null);
  strokes.current = value;
  function point(event: PointerEvent<SVGSVGElement>): [number, number] | null {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (![event.clientX, event.clientY, bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isFinite)
      || bounds.width <= 0 || bounds.height <= 0) return null;
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    // Captured events can arrive outside the pad or with missing coordinates.
    // Do not clamp those samples to a corner and draw a line there.
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return [Number(x.toFixed(4)), Number(y.toFixed(4))];
  }
  function emit(next: PayrollSignature) { strokes.current = next; onChange(next); }
  function move(event: PointerEvent<SVGSVGElement>) {
    if (disabled || drawing.current !== event.pointerId) return;
    event.preventDefault();
    const p = point(event);
    if (!p) return;
    const next = strokes.current.map(stroke => [...stroke]);
    const stroke = next[next.length - 1];
    if (!stroke || next.reduce((count, item) => count + item.length, 0) >= 5000) return;
    const previous = stroke[stroke.length - 1];
    if (Math.hypot(p[0] - previous[0], p[1] - previous[1]) > 0.0005) { stroke.push(p); emit(next); }
  }
  function end(event: PointerEvent<SVGSVGElement>) {
    if (drawing.current !== event.pointerId) return;
    // Up/cancel/capture-loss events end the stroke. They are not drawing
    // samples: touch browsers can report (0, 0) when contact is interrupted.
    drawing.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (strokes.current[strokes.current.length - 1]?.length < 2) emit(strokes.current.slice(0, -1));
  }
  return <div className={`payroll-signature-pad${disabled ? " disabled" : ""}`}>
    <svg viewBox="0 0 1000 300" role="img" aria-label="員工簽名面板，請用手指或觸控筆簽名" aria-disabled={disabled}
      onPointerDown={event => {
        if (disabled || drawing.current !== null || event.button !== 0 || strokes.current.length >= 100) return;
        const p = point(event);
        if (!p) return;
        event.preventDefault(); drawing.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        emit([...strokes.current, [p]]);
      }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      {!value.length ? <text x="500" y="155" textAnchor="middle" fill="#89998e" fontSize="32">請在此簽名</text> : null}
      {value.map((stroke, index) => <polyline key={index} points={stroke.map(([x, y]) => `${x * 1000},${y * 300}`).join(" ")}
        fill="none" stroke="#173e33" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>)}
    </svg>
  </div>;
}
