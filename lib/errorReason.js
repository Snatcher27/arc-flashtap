// viem replaces a server's error text with a generic line ("JSON is not a valid request object.", "An unknown RPC
// error occurred.") and keeps the real text in `details` somewhere down the cause chain. Show that text instead.
export function errorReason(e) {
  let found = null;
  for (let err = e; err && !found; err = err.cause) if (typeof err.details === "string" && err.details.trim()) found = err.details;
  const text = found || e?.shortMessage || e?.message || "Unknown error";
  return text.replace(/\s+/g, " ").trim().slice(0, 160);
}
