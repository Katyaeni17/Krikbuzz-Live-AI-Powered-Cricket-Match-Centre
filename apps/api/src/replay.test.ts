import { describe, expect, it } from "vitest";
import { createReplayGate, type LiveEvent } from "./replay";

describe("live replay", () => {
  it("replays missed balls before live events without duplicates", () => {
    const received: LiveEvent[] = [];
    const gate = createReplayGate(3, event => received.push(event));
    gate.accept({ type: "ball", seq: 5 });
    gate.accept({ type: "commentary", seq: 5, text: "Boundary" });
    gate.accept({ type: "ball", seq: 6 });
    gate.finish([{ type: "ball", seq: 4 }, { type: "ball", seq: 5 }]);
    gate.accept({ type: "ball", seq: 7 });
    expect(received.map(event => `${event.type}:${event.seq}`)).toEqual(["ball:4","ball:5","commentary:5","ball:6","ball:7"]);
  });
  it("delivers chat without a ball sequence to connected and replaying clients", () => {
    const received: LiveEvent[] = [];
    const gate = createReplayGate(10, event => received.push(event));
    gate.accept({ type: "chat", message: "first" });
    gate.finish([]);
    gate.accept({ type: "chat", message: "second" });
    expect(received.map(event => event.message)).toEqual(["first", "second"]);
  });
});
