import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Deletes the signed-in user's account and everything in it, at the user's own request (Settings → Delete account).
// 1) Images in Storage (bucket "media", folder <user_id>/) — deleted with the user's own token (Storage RLS).
// 2) The auth user — deleted with the service-role key, which never leaves this server.
//    Every app table references auth.users with ON DELETE CASCADE, so profiles, website projects, published
//    sites (their links stop working), leads, social connections and tokens, usage counters etc. go with it.
// The request must contain {"confirm":"DELETE"} so a stray call cannot delete an account.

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

async function getUserId(authorization: string): Promise<string | null> {
  if (!authorization.startsWith("Bearer ")) return null;
  try {
    const r = await fetch(env("SUPABASE_URL") + "/auth/v1/user", { headers: { apikey: publishableKey(), Authorization: authorization }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const u = await r.json();
    return typeof u?.id === "string" ? u.id : null;
  } catch (_) { return null; }
}

async function deleteMedia(authorization: string, userId: string) {
  const base = env("SUPABASE_URL") + "/storage/v1/object";
  const headers = { apikey: publishableKey(), Authorization: authorization, "Content-Type": "application/json" };
  for (let round = 0; round < 20; round++) {
    const list = await fetch(base + "/list/media", { method: "POST", headers, body: JSON.stringify({ prefix: userId + "/", limit: 100, offset: 0 }), signal: AbortSignal.timeout(10000) });
    if (!list.ok) throw new Error("storage list " + list.status);
    const files = (await list.json() as Array<{ name?: string; id?: string | null }>).filter((f) => f?.name && f.id);
    if (!files.length) return;
    const del = await fetch(base + "/media", { method: "DELETE", headers, body: JSON.stringify({ prefixes: files.map((f) => userId + "/" + f.name) }), signal: AbortSignal.timeout(15000) });
    if (!del.ok) throw new Error("storage delete " + del.status);
  }
}

Deno.serve(async (req: Request) => {
  useCallerOrigin(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed.", code: "METHOD_NOT_ALLOWED" }, 405);
  const authorization = req.headers.get("authorization") || "";
  const userId = await getUserId(authorization);
  if (!userId) return json({ error: "צריך להתחבר כדי למחוק את החשבון.", code: "AUTH_REQUIRED" }, 401);

  let input: Record<string, unknown> = {};
  try { input = await req.json(); } catch (_) { /* handled below */ }
  if (input.confirm !== "DELETE") return json({ error: "חסר אישור מחיקה.", code: "CONFIRMATION_REQUIRED" }, 400);

  try {
    await deleteMedia(authorization, userId);
  } catch (e) {
    console.error("delete-account: media cleanup failed", (e as Error).message);
    return json({ error: "לא הצלחנו למחוק את התמונות השמורות. החשבון לא נמחק; נסה שוב בעוד כמה דקות.", code: "MEDIA_DELETE_FAILED" }, 502);
  }

  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(env("SUPABASE_URL") + "/auth/v1/admin/users/" + encodeURIComponent(userId), {
    method: "DELETE", headers: { apikey: key, Authorization: "Bearer " + key }, signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    console.error("delete-account: auth delete failed", r.status, (await r.text()).slice(0, 200));
    return json({ error: "המחיקה נכשלה. נסה שוב או פנה אלינו דרך דף מחיקת הנתונים.", code: "DELETE_FAILED" }, 502);
  }
  console.log("delete-account: account deleted", userId);
  return json({ deleted: true });
});
