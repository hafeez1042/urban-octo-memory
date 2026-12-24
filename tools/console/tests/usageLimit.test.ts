import { describe, expect, it } from "vitest";
import { limitEndsAt } from "../server/usageLimit.ts";

const NOON = new Date(2026, 5, 10, 12, 0, 0);
const at = (day: number, hour: number, minute: number) => new Date(2026, 5, day, hour, minute, 0);

describe("limitEndsAt", () => {
  it.each([
    ["Claude AI usage limit reached|1781100000", new Date(1_781_100_000_000 + 60_000)],
    ["You've hit your limit · resets 3pm (Europe/Berlin)", at(10, 15, 1)],
    ["5-hour limit reached ∙ resets 9:30pm", at(10, 21, 31)],
    ["Session limit reached. Resets at 15:30", at(10, 15, 31)],
    ["You've hit your limit · resets 9am", at(11, 9, 1)],
    ["You've hit your limit · resets 12am", at(11, 0, 1)],
    ["Weekly limit reached ∙ resets Jun 14, 3pm", at(10, 12, 30)],
    ["You've hit your Opus limit · resets Jun 14, 3pm (UTC)", at(10, 12, 30)],
    ["You're out of extra usage · resets 5pm (UTC)", at(10, 17, 1)],
    ["API Error: 429 rate_limit_error", at(10, 12, 30)],
    ["API Error: 529 Overloaded", at(10, 12, 3)],
  ])("%s", (message, expected) => {
    expect(limitEndsAt(message, NOON)).toEqual(expected);
  });

  it.each(["Something broke", "Add a limit to the list", "The page resets 3 fields", ""])(
    "is not about usage: %s",
    (message) => expect(limitEndsAt(message, NOON)).toBeNull(),
  );
});
