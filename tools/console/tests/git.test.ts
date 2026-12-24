import { describe, expect, it } from "vitest";
import { toCommitMessage } from "../server/git.ts";

describe("the message of a commit", () => {
  it.each([
    ["Add greeting", "feat(c-007): add greeting"],
    ["API docs for iOS.", "feat(c-007): api docs for iOS"],
    ["URLs are wrong...", "feat(c-007): urls are wrong"],
    ["GitHub login", "feat(c-007): gitHub login"],
    ["Übersicht", "feat(c-007): übersicht"],
    ["42 rows", "feat(c-007): 42 rows"],
  ])("%s", (title, message) => expect(toCommitMessage("C-007", title)).toBe(message));

  it("has at most 72 characters, and ends with a whole word where that is possible", () => {
    const title = "Send an email to every customer whose order was shipped";
    expect(toCommitMessage("C-007", `${title} yes`)).toHaveLength(72);
    expect(toCommitMessage("C-007", `${title} yesterday`)).toBe(
      "feat(c-007): send an email to every customer whose order was shipped",
    );
    expect(toCommitMessage("C-007", "x".repeat(200))).toBe(`feat(c-007): ${"x".repeat(59)}`);
  });
});
