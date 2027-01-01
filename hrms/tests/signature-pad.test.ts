import { describe, expect, it, vi } from "vitest";
import type { PointerEvent, ReactElement } from "react";
import type { PayrollSignature } from "../lib/payroll-receipts";

// Exercise the real event handlers without requiring a browser to provide hooks.
vi.mock("react", async importOriginal => ({ ...await importOriginal<typeof import("react")>(), useRef: (value: unknown) => ({ current: value }) }));
import { SignaturePad } from "../app/admin/payroll/signature-pad";

function pad(initial: PayrollSignature = [], disabled = false) {
  let signature = initial;
  const onChange = vi.fn((value: PayrollSignature) => { signature = value; });
  const element = SignaturePad({ value: initial, onChange, disabled });
  const svg = element.props.children as ReactElement<Record<string, (event: PointerEvent<SVGSVGElement>) => void>>;
  let bounds = { left: 100, top: 400, width: 1000, height: 300 };
  const captured = new Set<number>();
  const target = { getBoundingClientRect: () => bounds,
    setPointerCapture: (id: number) => captured.add(id), hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id) };
  function fire(name: string, x = 0, y = 0, pointerId = 1, button = 0) {
    svg.props[name]({ currentTarget: target, pointerId, clientX: x, clientY: y, button, preventDefault: vi.fn() } as unknown as PointerEvent<SVGSVGElement>);
  }
  return { fire, onChange, signature: () => signature, bounds: (next: typeof bounds) => { bounds = next; } };
}

describe("signature pad pointer lifecycle", () => {
  it.each(["onPointerUp", "onPointerCancel", "onLostPointerCapture"])("%s with zero coordinates ends a stroke without a line to the corner", terminal => {
    const panel = pad();
    panel.fire("onPointerDown", 600, 550);
    panel.fire("onPointerMove", 800, 610);
    panel.fire(terminal);
    expect(panel.signature()).toEqual([[[0.5, 0.5], [0.7, 0.7]]]);
    panel.fire("onPointerMove", 300, 430);
    expect(panel.signature()).toEqual([[[0.5, 0.5], [0.7, 0.7]]]);
    // The next touch starts a separate stroke at its actual location.
    panel.fire("onPointerDown", 300, 430, 2);
    panel.fire("onPointerMove", 400, 460, 2);
    panel.fire("onPointerUp", 0, 0, 2);
    expect(panel.signature()).toEqual([[[0.5, 0.5], [0.7, 0.7]], [[0.2, 0.1], [0.3, 0.2]]]);
  });

  it.each(["onPointerUp", "onPointerCancel", "onLostPointerCapture"])("a tap followed by %s never becomes a diagonal signature", terminal => {
    const panel = pad([[[0.1, 0.1], [0.2, 0.2]]]);
    panel.fire("onPointerDown", 600, 550);
    panel.fire(terminal);
    expect(panel.signature()).toEqual([[[0.1, 0.1], [0.2, 0.2]]]);
  });

  it("ignores invalid/outside samples instead of clamping them to the pad edges", () => {
    const panel = pad();
    panel.fire("onPointerDown", 600, 550);
    for (const [x, y] of [[0, 0], [NaN, 500], [700, Infinity], [1200, 550], [600, 800]]) panel.fire("onPointerMove", x, y);
    expect(panel.signature()).toEqual([[[0.5, 0.5]]]);
    panel.fire("onPointerMove", 700, 580);
    panel.fire("onPointerUp");
    expect(panel.signature()).toEqual([[[0.5, 0.5], [0.6, 0.6]]]);
  });

  it("keeps another finger's events from ending or extending the active stroke", () => {
    const panel = pad();
    panel.fire("onPointerDown", 600, 550);
    panel.fire("onPointerDown", 800, 600, 2);
    panel.fire("onPointerMove", 800, 600, 2);
    panel.fire("onLostPointerCapture", 0, 0, 2);
    panel.fire("onPointerCancel", 0, 0, 2);
    panel.fire("onPointerMove", 700, 580);
    panel.fire("onPointerUp");
    expect(panel.signature()).toEqual([[[0.5, 0.5], [0.6, 0.6]]]);
  });

  it("does not start strokes outside the pad, on zero-size layouts, when disabled or from right-clicks", () => {
    const panel = pad();
    panel.fire("onPointerDown", 0, 0);
    panel.fire("onPointerDown", 600, 550, 1, 2);
    panel.bounds({ left: 100, top: 400, width: 0, height: 300 });
    panel.fire("onPointerDown", 100, 550);
    expect(panel.onChange).not.toHaveBeenCalled();
    const disabled = pad([], true);
    disabled.fire("onPointerDown", 600, 550);
    expect(disabled.onChange).not.toHaveBeenCalled();
  });
});
