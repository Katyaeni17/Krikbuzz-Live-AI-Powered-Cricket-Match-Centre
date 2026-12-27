export type LiveEvent = { type: string; seq?: number; [key: string]: unknown };

// Subscribe the gate before loading history, then finish replay on the same event loop.
export function createReplayGate(since: number, deliver: (event: LiveEvent) => void) {
  let replaying = true;
  let lastSent = since;
  const pending: LiveEvent[] = [];
  function send(event: LiveEvent) {
    if (event.type === "ball") {
      if (event.seq === undefined || event.seq <= lastSent) return;
      lastSent = event.seq;
    }
    deliver(event);
  }
  return {
    accept(event: LiveEvent) { if (replaying) pending.push(event); else send(event); },
    finish(history: LiveEvent[]) {
      for (const event of history) send(event);
      for (const event of pending) send(event);
      pending.length = 0;
      replaying = false;
    }
  };
}
