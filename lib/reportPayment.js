// Tell /stats about a finished payment. Only the network, the public transaction hash and how it started are sent.
export async function reportPayment({ net, tx, source }, send = globalThis.fetch) {
  try {
    await send("/api/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ net, tx, source: source ?? "other" }),
      keepalive: true,
    });
  } catch {
    // counting is best effort
  }
}
