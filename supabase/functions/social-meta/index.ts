import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Official Meta (Facebook Pages + Instagram Business) integration. Nothing is posted without an explicit `approved: true` from the signed-in owner.
// Required Supabase secrets (set by the owner in the dashboard, never in code): META_APP_ID, META_APP_SECRET, SOCIAL_TOKEN_KEY (any long random string).
//
// Security model (December 2026):
//  * Every "connect" creates a one-time flow row (public.social_oauth_flows). The OAuth `state` is that flow id, HMAC-signed.
//  * Meta's callback can be used ONCE per flow, and only within 10 minutes.
//  * The callback never attaches pages directly. It stores the result encrypted and sends the browser back with a one-time
//    claim secret (in the URL fragment, which is never sent to any server). The app then calls `finalize` with the user's own
//    login; the server checks that this login is the user who started the flow. So a Facebook login link started by someone
//    else can never attach YOUR page to THEIR account.
//  * Page tokens are AES-GCM encrypted at rest, never sent to the browser, and every Graph call carries appsecret_proof,
//    so a leaked token is useless without the app secret once "Require App Secret" is on in Meta.
//  * Rate limits on connect and publish.
const GRAPH_VERSION = Deno.env.get("META_GRAPH_VERSION") || "v26.0";
const GRAPH = "https://graph.facebook.com/" + GRAPH_VERSION;
// business_management lets Meta return pages that belong to a Business Portfolio (without it /me/accounts can be empty).
const SCOPES = "pages_show_list,pages_read_engagement,pages_manage_posts,business_management,instagram_basic,instagram_content_publish";
const FLOW_TTL_MS = 10 * 60 * 1000;
const MAX_FLOWS_PER_10_MIN = 5;
const MAX_POSTS_PER_HOUR = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The app lives at https://app.getnovabuild.workers.dev (December 2026: moved from ai-business-platform.neorayz2020.workers.dev).
const APP_ORIGINS = ["https://app.getnovabuild.workers.dev"];
const APP_BASE = APP_ORIGINS[0];
const corsFor = (req: Request) => {
  const o = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": APP_ORIGINS.includes(o) ? o : APP_BASE,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Vary": "Origin",
  };
};
const SECURITY_HEADERS = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };

const env = (k: string) => Deno.env.get(k) || "";
const enc = new TextEncoder();
const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (buf: ArrayBuffer | Uint8Array) => b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
const sha256hex = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

export function configured() { return Boolean(env("META_APP_ID") && env("META_APP_SECRET") && env("SOCIAL_TOKEN_KEY")); }
const callbackUrl = () => env("SUPABASE_URL") + "/functions/v1/social-meta";

async function hmacKey(usage: KeyUsage[]) {
  return crypto.subtle.importKey("raw", enc.encode(env("META_APP_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, usage);
}
// state = base64url(flowId.expiry) + "." + base64url(HMAC). Verified with crypto.subtle.verify (constant time).
export async function signState(flowId: string, now = Date.now()) {
  const payload = flowId + "." + (now + FLOW_TTL_MS);
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(["sign"]), enc.encode(payload));
  return b64url(enc.encode(payload)) + "." + b64url(sig);
}
export async function readState(state: string, now = Date.now()): Promise<string | null> {
  if (typeof state !== "string" || state.length > 300) return null;
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  let payload = "", sig: Uint8Array;
  try { payload = new TextDecoder().decode(unb64url(parts[0])); sig = unb64url(parts[1]); } catch { return null; }
  if (!(await crypto.subtle.verify("HMAC", await hmacKey(["verify"]), sig, enc.encode(payload)))) return null;
  const [flowId, exp] = payload.split(".");
  return UUID.test(flowId || "") && Number(exp) > now ? flowId : null;
}
async function aesKey() { return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", enc.encode(env("SOCIAL_TOKEN_KEY"))), "AES-GCM", false, ["encrypt", "decrypt"]); }
export async function encrypt(text: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), enc.encode(text)); return b64(iv) + ":" + b64(ct); }
export async function decrypt(value: string) { const [iv, ct] = value.split(":"); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await aesKey(), unb64(ct))); }
// appsecret_proof = HMAC-SHA256(app secret, access token), hex. Meta rejects token use without it when "Require App Secret" is on.
export async function appSecretProof(token: string) { return hex(await crypto.subtle.sign("HMAC", await hmacKey(["sign"]), enc.encode(token))); }

async function getUserId(req: Request): Promise<string | null> {
  const authorization = req.headers.get("authorization") || "";
  const url = env("SUPABASE_URL"); const key = env("SUPABASE_ANON_KEY");
  if (!authorization.startsWith("Bearer ") || !url || !key) return null;
  try {
    const r = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: authorization }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null; const u = await r.json(); return typeof u?.id === "string" && UUID.test(u.id) ? u.id : null;
  } catch { return null; }
}
// Service-role REST access (server only). Tokens are only ever read/written here.
async function db(path: string, init: RequestInit = {}) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return fetch(env("SUPABASE_URL") + "/rest/v1/" + path, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=representation,resolution=merge-duplicates", ...(init.headers || {}) }, signal: AbortSignal.timeout(10000) });
}
// Like db(), but throws when the database refuses, so a failed save is never reported as success.
async function dbJson(path: string, init: RequestInit = {}) {
  const r = await db(path, init);
  const text = await r.text();
  if (!r.ok) throw new Error("db " + r.status + " " + text.slice(0, 200));
  return text ? JSON.parse(text) : null;
}
async function graph(path: string, params: Record<string, string>, method = "GET") {
  const p = { ...params };
  if (p.access_token) p.appsecret_proof = await appSecretProof(p.access_token);
  const qs = new URLSearchParams(p);
  const r = await fetch(GRAPH + path + (method === "GET" ? "?" + qs : ""), { method, headers: method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}, body: method === "POST" ? qs : undefined, signal: AbortSignal.timeout(20000) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data?.error) throw new Error(data?.error?.message || "Meta API error " + r.status);
  return data;
}
const back = (q: string, fragment = "connections") => new Response(null, { status: 302, headers: { ...SECURITY_HEADERS, Location: APP_BASE + "/?social=" + q + "#" + fragment } });

type Target = { platform: "facebook" | "instagram"; id: string; name: string; parent: string; token: string };
type Page = { id?: string; name?: string; access_token?: string; instagram_business_account?: { id?: string; username?: string } };
export function pagesToTargets(pages: Page[]): Target[] {
  const out: Target[] = []; const seen = new Set<string>();
  for (const page of pages) {
    if (!page?.id || !page.access_token || !/^\d{1,40}$/.test(String(page.id))) continue;
    const key = "facebook:" + page.id; if (seen.has(key)) continue; seen.add(key);
    out.push({ platform: "facebook", id: String(page.id), name: String(page.name || "").slice(0, 200), parent: "", token: page.access_token });
    const ig = page.instagram_business_account;
    if (ig?.id && /^\d{1,40}$/.test(String(ig.id)) && !seen.has("instagram:" + ig.id)) {
      seen.add("instagram:" + ig.id);
      out.push({ platform: "instagram", id: String(ig.id), name: ("@" + (ig.username || "")).slice(0, 200), parent: String(page.id), token: page.access_token });
    }
  }
  return out.slice(0, 50);
}
const PAGE_FIELDS = "id,name,access_token,instagram_business_account{id,username}";
async function listPages(userToken: string): Promise<Page[]> {
  const pages: Page[] = [...((await graph("/me/accounts", { fields: PAGE_FIELDS, limit: "100", access_token: userToken })).data || [])];
  if (pages.length) return pages;
  // Pages owned by a Business Portfolio: ask each business the user can manage.
  try {
    const biz = (await graph("/me/businesses", { fields: "id", limit: "25", access_token: userToken })).data || [];
    for (const b of biz.slice(0, 10)) {
      if (!/^\d{1,40}$/.test(String(b?.id || ""))) continue;
      try { pages.push(...((await graph("/" + b.id + "/owned_pages", { fields: PAGE_FIELDS, limit: "100", access_token: userToken })).data || [])); }
      catch (e) { console.warn("Meta owned_pages failed", (e as Error).message.slice(0, 200)); }
    }
  } catch (e) { console.warn("Meta businesses lookup failed", (e as Error).message.slice(0, 200)); }
  return pages;
}

async function handleCallback(url: URL) {
  const flowId = await readState(url.searchParams.get("state") || "");
  if (!flowId || !configured()) return back("failed");
  // One-time use: only a flow that is still 'started' and not expired can move on. A replayed callback finds nothing.
  const claimed = await dbJson("social_oauth_flows?id=eq." + flowId + "&status=eq.started&expires_at=gt." + encodeURIComponent(new Date().toISOString()), { method: "PATCH", body: JSON.stringify({ status: "exchanging" }) }).catch(() => null);
  if (!claimed?.[0]) { console.warn("Meta callback for unknown/used/expired flow"); return back("expired"); }
  if (url.searchParams.get("error")) { await db("social_oauth_flows?id=eq." + flowId, { method: "DELETE" }).catch(() => {}); return back("denied"); }
  const code = url.searchParams.get("code") || "";
  if (!code || code.length > 2000) { await db("social_oauth_flows?id=eq." + flowId, { method: "DELETE" }).catch(() => {}); return back("failed"); }
  try {
    const short = await graph("/oauth/access_token", { client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), redirect_uri: callbackUrl(), code });
    const long = await graph("/oauth/access_token", { grant_type: "fb_exchange_token", client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), fb_exchange_token: short.access_token });
    const targets = pagesToTargets(await listPages(long.access_token));
    console.log("Meta connect: pages found", targets.filter((t) => t.platform === "facebook").length, "instagram found", targets.filter((t) => t.platform === "instagram").length);
    if (!targets.length) { await db("social_oauth_flows?id=eq." + flowId, { method: "DELETE" }).catch(() => {}); return back("no_pages"); }
    const claim = b64url(crypto.getRandomValues(new Uint8Array(32)));
    await dbJson("social_oauth_flows?id=eq." + flowId + "&status=eq.exchanging", { method: "PATCH", body: JSON.stringify({ status: "pending", claim_hash: await sha256hex(claim), payload_encrypted: await encrypt(JSON.stringify(targets)), expires_at: new Date(Date.now() + FLOW_TTL_MS).toISOString() }) });
    // The claim travels in the URL fragment: browsers never send fragments to servers or in Referer headers.
    return back("review", "connections&claim=" + claim);
  } catch (e) {
    console.error("Meta connect failed", (e as Error).message.slice(0, 300));
    await db("social_oauth_flows?id=eq." + flowId, { method: "DELETE" }).catch(() => {});
    return back("failed");
  }
}

async function handleFinalize(userId: string, claim: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(claim)) return { status: 400, body: { error: "קישור החיבור לא תקין. נסה לחבר שוב.", code: "BAD_CLAIM" } };
  const hash = await sha256hex(claim);
  // Delete-and-return makes the claim single use, even if two requests race.
  const rows = await dbJson("social_oauth_flows?claim_hash=eq." + hash + "&status=eq.pending", { method: "DELETE" });
  const flow = rows?.[0];
  if (!flow) return { status: 410, body: { error: "תוקף החיבור פג או שכבר נוצל. נסה לחבר שוב.", code: "CLAIM_EXPIRED" } };
  if (flow.user_id !== userId) {
    console.warn("Meta finalize blocked: claim belongs to a different user");
    return { status: 403, body: { error: "החיבור הזה התחיל מחשבון NovaBuild אחר ולכן נחסם. אם לא אתה התחלת אותו, אל תאשר קישורי פייסבוק שקיבלת ממישהו.", code: "WRONG_USER" } };
  }
  if (new Date(flow.expires_at).getTime() < Date.now()) return { status: 410, body: { error: "תוקף החיבור פג. נסה לחבר שוב.", code: "CLAIM_EXPIRED" } };
  const targets: Target[] = JSON.parse(await decrypt(flow.payload_encrypted));
  const saved: string[] = [];
  for (const t of targets) {
    const row = (await dbJson("social_connections?on_conflict=user_id,platform,account_id", { method: "POST", body: JSON.stringify({ user_id: userId, platform: t.platform, account_id: t.id, account_name: t.name, parent_page_id: t.parent, status: "active" }) }))?.[0];
    if (!row?.id) throw new Error("connection row missing");
    await dbJson("social_tokens?on_conflict=connection_id", { method: "POST", body: JSON.stringify({ connection_id: row.id, token_encrypted: await encrypt(t.token), updated_at: new Date().toISOString() }) });
    saved.push((t.platform === "instagram" ? "Instagram " : "Facebook ") + t.name);
  }
  return { status: 200, body: { ok: true, accounts: saved } };
}

async function countSince(table: string, userId: string, sinceMs: number) {
  const r = await db(table + "?select=id&user_id=eq." + userId + "&created_at=gte." + encodeURIComponent(new Date(Date.now() - sinceMs).toISOString()), { method: "HEAD", headers: { Prefer: "count=exact" } });
  const total = Number((r.headers.get("content-range") || "").split("/")[1]);
  return Number.isFinite(total) ? total : 0;
}

Deno.serve(async (req: Request) => {
  const cors = corsFor(req);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8" } });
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
    try {
      await db("social_oauth_flows?expires_at=lt." + encodeURIComponent(new Date().toISOString()), { method: "DELETE", headers: { Prefer: "return=minimal" } }).catch(() => {});
      if ((await countSince("social_oauth_flows", userId, FLOW_TTL_MS)) >= MAX_FLOWS_PER_10_MIN) return json({ error: "יותר מדי ניסיונות חיבור. חכה כמה דקות ונסה שוב.", code: "RATE_LIMITED" }, 429);
      const flow = (await dbJson("social_oauth_flows", { method: "POST", body: JSON.stringify({ user_id: userId }) }))?.[0];
      if (!flow?.id) throw new Error("flow not created");
      const link = "https://www.facebook.com/" + GRAPH_VERSION + "/dialog/oauth?" + new URLSearchParams({ client_id: env("META_APP_ID"), redirect_uri: callbackUrl(), state: await signState(flow.id), scope: SCOPES, response_type: "code", auth_type: "rerequest" });
      return json({ url: link });
    } catch (e) {
      console.error("Meta start failed", (e as Error).message.slice(0, 300));
      return json({ error: "לא הצלחנו להתחיל את החיבור. נסה שוב בעוד רגע.", code: "START_FAILED" }, 500);
    }
  }

  if (action === "finalize") {
    try { const r = await handleFinalize(userId, typeof input.claim === "string" ? input.claim : ""); return json(r.body, r.status); }
    catch (e) { console.error("Meta finalize failed", (e as Error).message.slice(0, 300)); return json({ error: "שמירת החיבור נכשלה. נסה לחבר שוב.", code: "FINALIZE_FAILED" }, 500); }
  }

  if (action === "publish") {
    // Hard safety gate: the owner must explicitly approve this exact post.
    if (input.approved !== true) return json({ error: "הפרסום דורש אישור מפורש שלך.", code: "APPROVAL_REQUIRED" }, 400);
    const connectionId = typeof input.connectionId === "string" ? input.connectionId : "";
    const text = typeof input.text === "string" ? input.text.trim().slice(0, 2000) : "";
    const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim().slice(0, 1000) : "";
    if (!UUID.test(connectionId) || !text) return json({ error: "חסר חשבון יעד או טקסט.", code: "MISSING_FIELDS" }, 400);
    if ((await countSince("social_publish_log", userId, 60 * 60 * 1000)) >= MAX_POSTS_PER_HOUR) return json({ error: "הגעת למגבלת הפרסומים לשעה. נסה שוב מאוחר יותר.", code: "RATE_LIMITED" }, 429);
    const rows = await (await db("social_connections?select=id,platform,account_id&status=eq.active&id=eq." + connectionId + "&user_id=eq." + userId)).json();
    const conn = rows?.[0];
    if (!conn) return json({ error: "החשבון לא נמצא.", code: "CONNECTION_NOT_FOUND" }, 404);
    if (!/^\d{1,40}$/.test(String(conn.account_id))) return json({ error: "החשבון לא תקין. חבר אותו מחדש.", code: "BAD_ACCOUNT" }, 409);
    const tok = (await (await db("social_tokens?select=token_encrypted&connection_id=eq." + conn.id)).json())?.[0];
    if (!tok) return json({ error: "חסר אסימון גישה. חבר את החשבון מחדש.", code: "TOKEN_MISSING" }, 409);
    try {
      const access_token = await decrypt(tok.token_encrypted);
      let externalId = "";
      if (imageUrl && !/^https:\/\/[^\s]+$/i.test(imageUrl)) return json({ error: "כתובת התמונה חייבת להתחיל ב-https.", code: "BAD_IMAGE_URL" }, 400);
      if (conn.platform === "facebook") {
        // With a picture: a photo post (the text becomes its caption). Without: a regular text post.
        if (imageUrl) { const r = await graph("/" + conn.account_id + "/photos", { url: imageUrl, caption: text, published: "true", access_token }, "POST"); externalId = r.post_id || r.id || ""; }
        else { const r = await graph("/" + conn.account_id + "/feed", { message: text, access_token }, "POST"); externalId = r.id || ""; }
      } else {
        if (!/^https:\/\//.test(imageUrl)) return json({ error: "באינסטגרם חובה תמונה בכתובת https ציבורית.", code: "IMAGE_REQUIRED" }, 400);
        const c = await graph("/" + conn.account_id + "/media", { image_url: imageUrl, caption: text.slice(0, 2200), access_token }, "POST");
        // Instagram processes the picture first; publishing before it is ready fails. Wait for FINISHED (up to ~30s).
        let ready = false;
        for (let i = 0; i < 15 && !ready; i++) {
          const st = await graph("/" + c.id, { fields: "status_code", access_token });
          if (st.status_code === "FINISHED") ready = true;
          else if (st.status_code === "ERROR" || st.status_code === "EXPIRED") return json({ error: "אינסטגרם לא הצליח לעבד את התמונה. נסה תמונה אחרת (JPG).", code: "IG_MEDIA_ERROR" }, 422);
          else await new Promise((r) => setTimeout(r, 2000));
        }
        if (!ready) return json({ error: "אינסטגרם עדיין מעבד את התמונה. נסה לפרסם שוב בעוד דקה.", code: "IG_MEDIA_PENDING" }, 504);
        const p = await graph("/" + conn.account_id + "/media_publish", { creation_id: c.id, access_token }, "POST"); externalId = p.id || "";
      }
      await db("social_publish_log", { method: "POST", body: JSON.stringify({ user_id: userId, connection_id: conn.id, platform: conn.platform, content_preview: text.slice(0, 300), external_id: externalId }) });
      return json({ ok: true, externalId });
    } catch (e) {
      console.error("Meta publish failed", (e as Error).message.slice(0, 300));
      return json({ error: "Meta דחתה את הפרסום: " + (e as Error).message.slice(0, 200), code: "META_PUBLISH_FAILED" }, 502);
    }
  }
  return json({ error: "פעולה לא מוכרת.", code: "UNKNOWN_ACTION" }, 400);
});
