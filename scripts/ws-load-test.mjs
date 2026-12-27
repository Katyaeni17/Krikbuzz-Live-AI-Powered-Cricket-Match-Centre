const api = process.env.API_URL || "http://localhost:4000";
const endpoint = new URL(process.env.WS_URL || "ws://localhost:4000/ws");
const clients = Number(process.env.CLIENTS || 50);
if (typeof WebSocket === "undefined") throw new Error("Run with Node.js 22 or newer");
const response = await fetch(`${api}/api/matches`);
if (!response.ok) throw new Error(`Match snapshot failed: ${response.status}`);
const match = (await response.json()).find(row => row.id === "demo");
if (!match) throw new Error("Demo match not found");
endpoint.searchParams.set("matchId", "demo");
endpoint.searchParams.set("since", String(match.seq));
const sockets = [];
const received = Array.from({ length: clients }, () => []);
try {
  await Promise.all(received.map((events, index) => new Promise((resolve, reject) => {
    const socket = new WebSocket(endpoint);
    sockets.push(socket);
    const timeout = setTimeout(() => reject(new Error("WebSocket connection timed out")), 15000);
    socket.onopen = () => { clearTimeout(timeout); resolve(); };
    socket.onerror = () => { clearTimeout(timeout); reject(new Error(`Client ${index} failed to connect`)); };
    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.type === "ball") events.push(message.seq);
    };
  })));
  console.log(`${clients} clients connected. Observing for 15 seconds.`);
  await new Promise(resolve => setTimeout(resolve, 15000));
  const commonStart = Math.max(...received.map(events => events[0] ?? Infinity));
  const commonEnd = Math.min(...received.map(events => events.at(-1) ?? -1));
  if (commonEnd < commonStart) throw new Error("Clients did not receive a common live delivery");
  for (const events of received) {
    if (events.some((seq, i) => i > 0 && seq !== events[i-1] + 1)) throw new Error("Duplicate or missing delivery");
    const shared = events.filter(seq => seq >= commonStart && seq <= commonEnd);
    if (shared.length !== commonEnd - commonStart + 1) throw new Error("Clients received different sequences");
  }
  console.log(`Passed. All clients received the same deliveries ${commonStart}–${commonEnd} in order.`);
} finally {
  for (const socket of sockets) socket.close();
}
