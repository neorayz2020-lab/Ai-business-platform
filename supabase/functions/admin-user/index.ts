import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Owner admin action: block or unblock a user's account (admin.js → "חסימה" / "שחרור").
// Supabase Auth bans need the service-role key, so this runs here and never in the browser.
// 1) The caller must be signed in AND listed in public.app_admins (checked with public.is_app_admin()
//    using the caller's own token — the browser cannot fake it).
// 2) An admin cannot block themselves or another admin.
// 3) Every action is written to public.admin_actions.
// A blocked user cannot sign in or refresh their session; an already open session ends within about an hour
// (when its access token expires). Their published sites stay online unless taken down in the admin screen.
// Request: {"user_id":"<uuid>","action":"block"|"unblock"}

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://ai-business-platform.neorayz2020.workers.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

// The app is moving from https://ai-business-platform.neorayz2020.workers.dev to https://app.getnovabuild.workers.dev (via https://ai-business-platform.getnovabuild.workers.dev). While these exist, answer with the caller's own address.
const APP_ORIGINS = ["https://ai-business-platform.neorayz2020.workers.dev", "https://ai-business-platform.getnovabuild.workers.dev", "https://app.getnovabuild.workers.dev"];
let appBase = APP_ORIGINS[0];
function useCallerOrigin(req: Request) {
  const o = req.headers.get("origin") || "";
  appBase = APP_ORIGINS.includes(o) ? o : APP_ORIGINS[0];
  corsHeaders["Access-Control-Allow-Origin"] = appBase;
}

const env = (k: string) => Deno.env.get(k) || "";
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
function publishableKey() {
  let key = env("SUPABASE_ANON_KEY");
  if (!key) { try { const k = JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}"); key = typeof k.default === "string" ? k.default : ""; } catch (_) { key = ""; } }
  return key;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getUserId(authorization: string): Promise<string | null> {
  if (!authorization.startsWith("Bearer ")) return null;
  try {
    const r = await fetch(env("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey: publishableKey(), Authorization: authorization }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const u = await r.json();
    return typeof u?.id === "string" ? u.id : null;
  } catch (_) { return null; }
}

async function isAdmin(authorization: string): Promise<boolean> {
  try {
    const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/is_app_admin", {
      method: "POST", headers: { apikey: publishableKey(), Authorization: authorization, "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(8000),
    });
    return r.ok && (await r.json()) === true;
  } catch (_) { return false; }
}

// Service-role REST call (bypasses RLS; used only after the admin check above).
async function serviceRest(path: string, init: RequestInit = {}) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return fetch(env("SUPABASE_URL") + path, {
    ...init,
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(10000),
  });
}

Deno.serve(async (req: Request) => {
  useCallerOrigin(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed.", code: "METHOD_NOT_ALLOWED" }, 405);
  const authorization = req.headers.get("authorization") || "";
  const adminId = await getUserId(authorization);
  if (!adminId) return json({ error: "צריך להתחבר.", code: "AUTH_REQUIRED" }, 401);
  if (!(await isAdmin(authorization))) return json({ error: "אין הרשאה.", code: "FORBIDDEN" }, 403);

  let input: Record<string, unknown> = {};
  try { input = await req.json(); } catch (_) { /* handled below */ }
  const userId = String(input.user_id || "");
  const action = String(input.action || "");
  if (!UUID.test(userId) || (action !== "block" && action !== "unblock")) return json({ error: "בקשה לא תקינה.", code: "BAD_REQUEST" }, 400);
  if (userId === adminId) return json({ error: "אי אפשר לחסום את עצמך.", code: "SELF" }, 400);

  if (action === "block") {
    const r = await serviceRest("/rest/v1/app_admins?select=user_id&user_id=eq." + userId);
    if (!r.ok) return json({ error: "בדיקת ההרשאות נכשלה.", code: "CHECK_FAILED" }, 502);
    if ((await r.json() as unknown[]).length) return json({ error: "אי אפשר לחסום מנהל אחר.", code: "TARGET_ADMIN" }, 400);
  }

  // ~100 years = blocked until unblocked by hand; "none" removes the block.
  const ban = await serviceRest("/auth/v1/admin/users/" + userId, { method: "PUT", body: JSON.stringify({ ban_duration: action === "block" ? "876000h" : "none" }) });
  if (!ban.ok) {
    console.error("admin-user: auth update failed", ban.status, (await ban.text()).slice(0, 200));
    return json({ error: ban.status === 404 ? "המשתמש לא נמצא." : "הפעולה נכשלה. נסה שוב.", code: "UPDATE_FAILED" }, ban.status === 404 ? 404 : 502);
  }
  const user = await ban.json().catch(() => ({}));
  const log = await serviceRest("/rest/v1/admin_actions", {
    method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ admin_id: adminId, action: action === "block" ? "user_block" : "user_unblock", target_user_id: userId, target: String(user?.email || "").slice(0, 200) }),
  });
  if (!log.ok) console.warn("admin-user: audit log failed", log.status);
  return json({ ok: true, blocked: action === "block" });
});
