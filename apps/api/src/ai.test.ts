import { describe, expect, it } from "vitest";
import { makeCommentary, moderateChat } from "./ai";

describe("AI service fallbacks", () => {
  it("moderates abusive content and permits ordinary fan chat", async () => {
    expect(await moderateChat("Great shot, what a match!" )).toBe(true);
    expect(await moderateChat("go die" )).toBe(false);
  });
  it("creates delivery-only commentary", async () => {
    const line = await makeCommentary({ seq: 1, innings: 1, over: 0, ballInOver: 0, runs: 4, batterRuns: 4, extras: 0, extraType: null, wicket: false, legal: true, batter: "A. Sharma", bowler: "J. Bumrah" });
    expect(line).toContain("A. Sharma"); expect(line).toContain("4");
  });
});
