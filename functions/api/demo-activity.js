const MAX_ACTIVE = 7200;
const ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const LIMIT = 4096;
function reply(status) {
  return new Response(null, {status, headers: {"Cache-Control": "no-store"}});
}
async function readPayload(request) {
  if (!request.body || Number(request.headers.get("Content-Length")) > LIMIT) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, json = "";
  for (;;) {
    const {value, done} = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > LIMIT) { await reader.cancel(); return null; }
    json += decoder.decode(value, {stream: true});
  }
  return JSON.parse(json + decoder.decode());
}
export async function onRequest({request, env}) {
  if (request.method !== "POST") return reply(405);
  if (request.headers.get("Origin") !== new URL(request.url).origin) return reply(403);
  if (!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type") || "")) return reply(415);
  let e;
  try { e = await readPayload(request); } catch { return reply(400); }
  if (!e || typeof e.id !== "string" || !ID.test(e.id) ||
      !Number.isInteger(e.active) || e.active < 0 || e.active > MAX_ACTIVE ||
      !["open", "usage", "feedback"].includes(e.kind)) return reply(400);
  if (e.kind === "feedback" && (
      !Number.isInteger(e.rating) || e.rating < 1 || e.rating > 5 ||
      typeof e.comment !== "string" || e.comment.length > 600)) return reply(400);
  if (!env.DEMO_DB) return reply(503);
  const id = e.id.toLowerCase();
  const now = Math.floor(Date.now()/1000);
  const active = e.kind === "open" ? 0 : e.active;
  const usage = env.DEMO_DB.prepare(
    "INSERT INTO lite_demo_sessions (id, opened_at, last_seen_at, active_seconds) VALUES (?, ?, ?, ?) " +
    "ON CONFLICT(id) DO UPDATE SET last_seen_at=max(last_seen_at,excluded.last_seen_at), " +
    "active_seconds=max(active_seconds,excluded.active_seconds) WHERE excluded.last_seen_at-opened_at<=86400"
  ).bind(id, now, now, active);
  try {
    if (e.kind === "feedback") {
      await env.DEMO_DB.batch([usage, env.DEMO_DB.prepare(
        "INSERT OR IGNORE INTO lite_demo_feedback (session_id, submitted_at, rating, comment) VALUES (?, ?, ?, ?)"
      ).bind(id, now, e.rating, e.comment.trim())]);
    } else {
      await usage.run();
    }
    return reply(204);
  } catch {
    return reply(503);
  }
}
