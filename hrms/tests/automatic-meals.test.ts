import { describe, expect, it } from "vitest";
import { attendanceTimeline, liveAutomaticMeals } from "../lib/automatic-meals";
import type { FlowRecord } from "../lib/punch-flow";

const lunch: FlowRecord = { id: "lunch", work_date: "2026-10-20", occurred_at: "2026-10-20T08:18:50Z", event_type: "clock_in", punch_action: "lunch_end", starts_afternoon_meal: true };
describe("automatic meal records", () => {
  it("adds a distinct system entry after lunch end at the same timestamp", () => {
    const meals=liveAutomaticMeals([lunch]);
    expect(meals[0].resumes_at).toBe("2026-10-20T08:48:50.000Z");
    const timeline=attendanceTimeline([lunch],meals);
    expect(timeline.map(item=>item.kind)).toEqual(["punch","automatic"]);
    expect(timeline[1].record.id).not.toBe(lunch.id);
  });
  it("uses an early meal end instead of inventing another 30 minute break", () => {
    const end={...lunch,id:"end",occurred_at:"2026-10-20T08:31:10Z",punch_action:"meal_end",starts_afternoon_meal:false};
    expect(liveAutomaticMeals([lunch,end])[0].resumes_at).toBe("2026-10-20T08:31:10.000Z");
    expect(attendanceTimeline([lunch,end],liveAutomaticMeals([lunch,end]))).toHaveLength(3);
  });
  it("does not invent automatic meals for unstamped legacy or continuous-shift records", () => {
    expect(liveAutomaticMeals([{...lunch,starts_afternoon_meal:false}])).toEqual([]);
  });
});
