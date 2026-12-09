import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Official Meta (Facebook Pages + Instagram Business) integration. Nothing is posted without an explicit `approved: true` from the signed-in owner.
// Required Supabase secrets (set by the owner in the dashboard, never in code): META_APP_ID, META_APP_SECRET, SOCIAL_TOKEN_KEY (any long random string).
const GRAPH = "https://graph.facebook.com/" + (Deno.env.get("META_GRAPH_VERSION") || "v26.0");
const SCOPES = "pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish";
const cors = {
  "Access-Control-Allow-Origin": "https://ai-business-platform.neorayz2020.workers.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Vary": "Origin",
};

// The app is moving from https://ai-business-platform.neorayz2020.workers.dev to https://app.getnovabuild.workers.dev (via https://ai-business-platform.getnovabuild.workers.dev). While these exist, answer with the caller's own address.
const APP_ORIGINS = ["https://ai-business-platform.neorayz2020.workers.dev", "https://ai-business-platform.getnovabuild.workers.dev", "https://app.getnovabuild.workers.dev"];
let appBase = APP_ORIGINS[0];
function useCallerOrigin(req: Request) {
  const o = req.headers.get("origin") || "";
  appBase = APP_ORIGINS.includes(o) ? o : APP_ORIGINS[0];
  cors["Access-Control-Allow-Origin"] = appBase;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const env = (k: string) => Deno.env.get(k) || "";
const enc = new TextEncoder();
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function configured() { return Boolean(env("META_APP_ID") && env("META_APP_SECRET") && env("SOCIAL_TOKEN_KEY")); }
const callbackUrl = () => env("SUPABASE_URL") + "/functions/v1/social-meta";

async function hmac(data: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(env("META_APP_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}
async function signState(userId: string) {
  const payload = userId + "." + (Date.now() + 10 * 60 * 1000);
  return btoa(payload) + "." + encodeURIComponent(await hmac(payload));
}
async function readState(state: string): Promise<string | null> {
  const [p, sig] = state.split(".");
  if (!p || !sig) return null;
  let payload = ""; try { payload = atob(p); } catch { return null; }
  if ((await hmac(payload)) !== decodeURIComponent(sig)) return null;
  const [userId, exp] = payload.split(".");
  return Number(exp) > Date.now() ? userId : null;
}
async function aesKey() { return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode(env("SOCIAL_TOKEN_KEY"))), "AES-GCM", false, ["encrypt", "decrypt"]); }
async function encrypt(text: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), enc.encode(text)); return b64(iv) + ":" + b64(ct); }
async function decrypt(value: string) { const [iv, ct] = value.split(":"); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aesKey(), unb64(ct))); }

async function getUserId(req: Request): Promise<string | null> {
  const authorization = req.headers.get("authorization") || "";
  const url = env("SUPABASE_URL"); const key = env("SUPABASE_ANON_KEY");
  if (!authorization.startsWith("Bearer ") || !url || !key) return null;
  try {
    const r = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: authorization }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null; const u = await r.json(); return typeof u?.id === "string" ? u.id : null;
  } catch { return null; }
}
// Service-role REST access (server only). Tokens are only ever read/written here.
async function db(path: string, init: RequestInit = {}) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=representation,resolution=merge-duplicates", ...(init.headers || {}) }, signal: AbortSignal.timeout(10000) });
}
async function graph(path: string, params: Record<string, string>, method = "GET") {
  const qs = new URLSearchParams(params);
  const r = await fetch(GRAPH + path + (method === "GET" ? "?" + qs : ""), { method, headers: method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}, body: method === "POST" ? qs : undefined, signal: AbortSignal.timeout(20000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data?.error) throw new Error(data?.error?.message || "Meta API error " + r.status);
  return data;
}
const back = (q: string) => new Response(null, { status: 302, headers: { Location: appBase + "/?social=" + q + "#connections" } });

async function handleCallback(url: URL) {
  if (url.searchParams.get("error")) return back("denied");
  const userId = await readState(url.searchParams.get("state") || "");
  const code = url.searchParams.get("code");
  if (!userId || !code || !configured()) return back("failed");
  try {
    const short = await graph("/oauth/access_token", { client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), redirect_uri: callbackUrl(), code });
    const long = await graph("/oauth/access_token", { grant_type: "fb_exchange_token", client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), fb_exchange_token: short.access_token });
    const pages = await graph("/me/accounts", { fields: "id,name,access_token,instagram_business_account{id,username}", access_token: long.access_token });
    for (const page of pages.data || []) {
      const targets = [{ platform: "facebook", id: page.id, name: page.name, parent: "" }];
      if (page.instagram_business_account?.id) targets.push({ platform: "instagram", id: page.instagram_business_account.id, name: "@" + (page.instagram_business_account.username || ""), parent: page.id });
      for (const t of targets) {
        const res = await db("social_connections?on_conflict=user_id,platform,account_id", { method: "POST", body: JSON.stringify({ user_id: userId, platform: t.platform, account_id: t.id, account_name: t.name, parent_page_id: t.parent, status: "active" }) });
        const row = (await res.json())?.[0];
        if (row?.id) await db("social_tokens?on_conflict=connection_id", { method: "POST", body: JSON.stringify({ connection_id: row.id, token_encrypted: await encrypt(page.access_token), updated_at: new Date().toISOString() }) });
      }
    }
    return back("connected");
  } catch (e) { console.error("Meta connect failed", (e as Error).message); return back("failed"); }
}

Deno.serve(async (req: Request) => {
  useCallerOrigin(req);
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method === "GET") return handleCallback(url); // Meta redirects the browser here after the owner approves.
  if (req.method !== "POST") return json({ error: "Method not allowed", code: "METHOD_NOT_ALLOWED" }, 405);

  const userId = await getUserId(req);
  if (!userId) return json({ error: "צריך להתחבר לחשבון.", code: "AUTH_REQUIRED" }, 401);
  let input: Record<string, unknown> = {};
  try { input = await req.json(); } catch { return json({ error: "בקשה לא תקינה.", code: "INVALID_JSON" }, 400); }
  const action = typeof input.action === "string" ? input.action : "";

  if (action === "ping") return json({ ok: true, configured: configured() });
  if (!configured()) return json({ error: "החיבור לרשתות חברתיות עוד לא הוגדר בשרת (חסרים META_APP_ID, META_APP_SECRET, SOCIAL_TOKEN_KEY).", code: "META_NOT_CONFIGURED" }, 503);

  if (action === "start") {
    const link = "https://www.facebook.com/" + (env("META_GRAPH_VERSION") || "v26.0") + "/dialog/oauth?" + new URLSearchParams({ client_id: env("META_APP_ID"), redirect_uri: callbackUrl(), state: await signState(userId), scope: SCOPES, response_type: "code" });
    return json({ url: link });
  }

  if (action === "publish") {
    // Hard safety gate: the owner must explicitly approve this exact post.
    if (input.approved !== true) return json({ error: "הפרסום דורש אישור מפורש שלך.", code: "APPROVAL_REQUIRED" }, 400);
    const connectionId = typeof input.connectionId === "string" ? input.connectionId : "";
    const text = typeof input.text === "string" ? input.text.trim().slice(0, 2000) : "";
    const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim().slice(0, 1000) : "";
    if (!connectionId || !text) return json({ error: "חסר חשבון יעד או טקסט.", code: "MISSING_FIELDS" }, 400);
    const rows = await (await db("social_connections?select=id,platform,account_id&status=eq.active&id=eq." + encodeURIComponent(connectionId) + "&user_id=eq." + userId)).json();
    const conn = rows?.[0];
    if (!conn) return json({ error: "החשבון לא נמצא.", code: "CONNECTION_NOT_FOUND" }, 404);
    const tok = (await (await db("social_tokens?select=token_encrypted&connection_id=eq." + conn.id)).json())?.[0];
    if (!tok) return json({ error: "חסר אסימון גישה. חבר את החשבון מחדש.", code: "TOKEN_MISSING" }, 409);
    try {
      const access_token = await decrypt(tok.token_encrypted);
      let externalId = "";
      if (conn.platform === "facebook") {
        const r = await graph("/" + conn.account_id + "/feed", { message: text, access_token }, "POST"); externalId = r.id || "";
      } else {
        if (!/^https:\/\//.test(imageUrl)) return json({ error: "באינסטגרם חובה תמונה בכתובת https ציבורית.", code: "IMAGE_REQUIRED" }, 400);
        const c = await graph("/" + conn.account_id + "/media", { image_url: imageUrl, caption: text, access_token }, "POST");
        const p = await graph("/" + conn.account_id + "/media_publish", { creation_id: c.id, access_token }, "POST"); externalId = p.id || "";
      }
      await db("social_publish_log", { method: "POST", body: JSON.stringify({ user_id: userId, connection_id: conn.id, platform: conn.platform, content_preview: text.slice(0, 300), external_id: externalId }) });
      return json({ ok: true, externalId });
    } catch (e) {
      console.error("Meta publish failed", (e as Error).message);
      return json({ error: "Meta דחתה את הפרסום: " + (e as Error).message.slice(0, 200), code: "META_PUBLISH_FAILED" }, 502);
    }
  }
  return json({ error: "פעולה לא מוכרת.", code: "UNKNOWN_ACTION" }, 400);
});
