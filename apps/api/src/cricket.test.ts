import { describe, expect, it } from "vitest";
import { advancePair, applyDelivery, bucketFor, emptyInnings, initialPair, nextDelivery, oversText, predictionPoints, runRate } from "./cricket";

describe("cricket scoring", () => {
  it("rotates strike on odd runs and at the end of an over", () => {
    const pair = initialPair();
    expect(advancePair(pair, { batterRuns: 1, wicket: false, legal: true, ballInOver: 0 }).striker).toBe(1);
    expect(advancePair(pair, { batterRuns: 1, wicket: false, legal: true, ballInOver: 5 }).striker).toBe(0);
    expect(advancePair(pair, { batterRuns: 0, wicket: false, legal: false, ballInOver: 5 })).toEqual(pair);
    expect(advancePair(pair, { batterRuns: 0, wicket: true, legal: true, ballInOver: 0 })).toEqual({ striker: 2, nonStriker: 1, nextBatter: 3 });
  });
  it("keeps the same bowler during an over and changes teams each innings", () => {
    const state = emptyInnings();
    const first = nextDelivery(1, state, () => .5, 1);
    const second = nextDelivery(2, { ...state, legalBalls: 1 }, () => .6, 1);
    const other = nextDelivery(3, state, () => .5, 2);
    expect(first.bowler).toBe(second.bowler);
    expect(first.batter).not.toBe(other.batter);
    expect(first.innings).toBe(1);
    expect(other.innings).toBe(2);
  });
  it("keeps wides and no-balls out of the legal-ball count", () => {
    let state = emptyInnings();
    state = applyDelivery(state, { runs: 1, wicket: false, legal: false });
    expect(state).toEqual({ runs: 1, wickets: 0, legalBalls: 0, over: 0, ballInOver: 0 });
    for (let i = 0; i < 6; i++) state = applyDelivery(state, { runs: 1, wicket: false, legal: true });
    expect(state).toMatchObject({ runs: 7, legalBalls: 6, over: 1, ballInOver: 0 });
    expect(oversText(state.legalBalls)).toBe("1.0");
    expect(runRate(state.runs, state.legalBalls)).toBe(7);
  });
  it("creates monotonically numbered deliveries and computes prediction awards", () => {
    const ball = nextDelivery(12, emptyInnings(), () => .5);
    expect(ball.seq).toBe(12); expect(ball.over).toBe(0);
    expect(bucketFor(5)).toBe("ZERO_FIVE"); expect(bucketFor(10)).toBe("SIX_TEN"); expect(bucketFor(11)).toBe("ELEVEN_PLUS");
    expect(predictionPoints("SIX_TEN", "SIX_TEN")).toBe(10); expect(predictionPoints("ZERO_FIVE", "SIX_TEN")).toBe(3); expect(predictionPoints("ZERO_FIVE", "ELEVEN_PLUS")).toBe(0);
  });
});
