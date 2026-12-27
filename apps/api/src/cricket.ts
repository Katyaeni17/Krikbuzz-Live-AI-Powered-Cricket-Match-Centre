export type Delivery = { seq: number; innings: number; over: number; ballInOver: number; runs: number; batterRuns: number; extras: number; extraType: string | null; wicket: boolean; legal: boolean; batter: string; bowler: string };
export type InningsState = { runs: number; wickets: number; legalBalls: number; over: number; ballInOver: number };

export function emptyInnings(): InningsState { return { runs: 0, wickets: 0, legalBalls: 0, over: 0, ballInOver: 0 }; }
export function applyDelivery(state: InningsState, delivery: Pick<Delivery, "runs" | "wicket" | "legal">): InningsState {
  const legalBalls = state.legalBalls + (delivery.legal ? 1 : 0);
  return { runs: state.runs + delivery.runs, wickets: state.wickets + Number(delivery.wicket), legalBalls, over: Math.floor(legalBalls / 6), ballInOver: legalBalls % 6 };
}
export function oversText(legalBalls: number): string { return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`; }
export function runRate(runs: number, legalBalls: number): number { return legalBalls ? Number((runs * 6 / legalBalls).toFixed(2)) : 0; }
export function bucketFor(runs: number): "ZERO_FIVE" | "SIX_TEN" | "ELEVEN_PLUS" { return runs <= 5 ? "ZERO_FIVE" : runs <= 10 ? "SIX_TEN" : "ELEVEN_PLUS"; }
const bucketIndex = { ZERO_FIVE: 0, SIX_TEN: 1, ELEVEN_PLUS: 2 } as const;
export function predictionPoints(pick: keyof typeof bucketIndex, actual: keyof typeof bucketIndex): number { const distance = Math.abs(bucketIndex[pick] - bucketIndex[actual]); return distance === 0 ? 10 : distance === 1 ? 3 : 0; }

const squads = [
  { batters: ["R. Sharma", "S. Gill", "V. Kohli", "S. Yadav", "R. Pant", "H. Pandya", "R. Jadeja", "A. Patel", "J. Bumrah", "K. Yadav", "M. Siraj"], bowlers: ["M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "G. Maxwell"] },
  { batters: ["T. Head", "M. Marsh", "S. Smith", "G. Maxwell", "J. Inglis", "M. Stoinis", "T. David", "P. Cummins", "M. Starc", "A. Zampa", "J. Hazlewood"], bowlers: ["J. Bumrah", "M. Siraj", "A. Patel", "K. Yadav", "H. Pandya"] }
];
export type BattingPair = { striker: number; nonStriker: number; nextBatter: number };
export function initialPair(): BattingPair { return { striker: 0, nonStriker: 1, nextBatter: 2 }; }
export function advancePair(pair: BattingPair, ball: Pick<Delivery, "batterRuns" | "wicket" | "legal" | "ballInOver">): BattingPair {
  const next = { ...pair };
  if (ball.wicket && next.nextBatter < 11) next.striker = next.nextBatter++;
  if (ball.batterRuns % 2) [next.striker, next.nonStriker] = [next.nonStriker, next.striker];
  if (ball.legal && ball.ballInOver === 5) [next.striker, next.nonStriker] = [next.nonStriker, next.striker];
  return next;
}
export function nextDelivery(seq: number, state: InningsState, random = Math.random, innings = 1, pair = initialPair()): Delivery {
  const n = random();
  const extraType = n < .045 ? "WIDE" : n < .075 ? "NO_BALL" : null;
  const legal = !extraType;
  const wicket = !extraType && n > .96;
  const batterRuns = wicket || extraType ? 0 : n < .34 ? 0 : n < .61 ? 1 : n < .75 ? 2 : n < .82 ? 3 : n < .92 ? 4 : 6;
  const extras = extraType ? 1 : 0;
  const runs = batterRuns + extras;
  const over = Math.floor(state.legalBalls / 6);
  const squad = squads[(innings - 1) % 2];
  return { seq, innings, over, ballInOver: state.legalBalls % 6, runs, batterRuns, extras, extraType, wicket, legal, batter: squad.batters[pair.striker], bowler: squad.bowlers[over % squad.bowlers.length] };
}

