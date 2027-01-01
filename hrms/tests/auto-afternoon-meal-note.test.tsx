import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AutoAfternoonMealNote } from "../app/attendance/auto-afternoon-meal-note";

describe("automatic afternoon meal record", () => {
  it("shows the planned 30-minute interval in Taipei time from the actual lunch-end punch", () => {
    const html = renderToStaticMarkup(<AutoAfternoonMealNote occurredAt="2026-10-02T08:37:00.000Z" />);
    expect(html).toContain("自動開始下午吃飯");
    expect(html).toContain("預計 30 分鐘（16:37–17:07）");
  });
});
