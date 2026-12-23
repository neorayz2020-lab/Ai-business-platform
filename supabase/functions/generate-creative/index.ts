import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://app.getnovabuild.workers.dev",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

// The app lives at https://app.getnovabuild.workers.dev (December 2026: moved from ai-business-platform.neorayz2020.workers.dev).
// A staging deployment sets globalThis.NOVA_APP_ORIGIN before this module loads (see STAGING.md); production uses the default.
const APP_ORIGINS = [String((globalThis as any).NOVA_APP_ORIGIN || "https://app.getnovabuild.workers.dev")];
let appBase = APP_ORIGINS[0];
function useCallerOrigin(req: Request) {
  const o = req.headers.get("origin") || "";
  appBase = APP_ORIGINS.includes(o) ? o : APP_ORIGINS[0];
  corsHeaders["Access-Control-Allow-Origin"] = appBase;
}


function json(body: unknown, status = 200, extra: Record<string,string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, ...extra, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const requestCounts = new Map<string, { count: number; resetAt: number }>();
function overLimit(key: string) {
  const now = Date.now();
  const current = requestCounts.get(key);
  if (!current || current.resetAt <= now) {
    requestCounts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    if (requestCounts.size > 3000) for (const [ip, item] of requestCounts) if (item.resetAt <= now) requestCounts.delete(ip);
    return false;
  }
  current.count += 1;
  return current.count > 5;
}

async function getUserId(req: Request): Promise<string | null> {
  const authorization = req.headers.get("authorization") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let publishableKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!publishableKey) {
    try {
      const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
      publishableKey = typeof keys.default === "string" ? keys.default : "";
    } catch (_) { publishableKey = ""; }
  }
  if (!authorization.startsWith("Bearer ") || !supabaseUrl || !publishableKey) return null;
  try {
    // The public anon/publishable key is not a signed-in user, so this returns a user only for a real session token.
    const response = await fetch(new URL("/auth/v1/user", supabaseUrl).toString(), {
      headers: { apikey: publishableKey, Authorization: authorization },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const user = await response.json();
    return typeof user?.id === "string" ? user.id : null;
  } catch (_) { return null; }
}

// Durable daily AI quota per signed-in user (public.consume_ai_quota, migration 20261205_ai_daily_quota.sql).
// The in-memory limit above only protects one server instance for a few minutes; this one survives restarts.
// Anonymous callers, and a database where the migration was not run yet, fall back to the in-memory limit only.
async function dailyQuota(req: Request, kind: "text" | "research" | "site" | "image", cost = 1): Promise<Response | null> {
  const authorization = req.headers.get("authorization") || "";
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  let key = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!key) { try { const k = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}"); key = typeof k.default === "string" ? k.default : ""; } catch (_) { key = ""; } }
  if (!authorization.startsWith("Bearer ") || !supabaseUrl || !key) return null;
  try {
    const r = await fetch(supabaseUrl + "/rest/v1/rpc/consume_ai_quota", {
      method: "POST",
      headers: { apikey: key, Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ p_kind: kind, p_cost: cost }),
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) { if (r.status !== 401 && r.status !== 403) console.warn("AI quota check skipped", r.status, (await r.text()).slice(0, 160)); return null; }
    const q = await r.json();
    if (q && q.allowed === false) {
      const names: Record<string, string> = { text: "בקשות AI", research: "מחקרי שוק", site: "יצירת אתרים", image: "יצירת תמונות" };
      return new Response(JSON.stringify({ error: "הגעת למכסה היומית של " + names[kind] + " (" + q.quota + " ביום). המכסה מתחדשת מחר.", code: "DAILY_QUOTA", used: q.used, quota: q.quota }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3600" } });
    }
  } catch (error) { console.warn("AI quota check failed; continuing with the in-memory limit", String(error).slice(0, 160)); }
  return null;
}

// ---- Quota is only spent on success: a failed generation gives the allowance back (public.refund_ai_quota,
// migration 20261207_quota_refund_and_chat.sql; callable only with the service-role key, never from the browser).
type Charge = { user: string; kind: string; cost: number };
function refundQuota(c: Charge, cost = c.cost) {
  const url = Deno.env.get("SUPABASE_URL") || "", key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !key || !c.user || !c.kind || cost <= 0) return;
  const p = fetch(url + "/rest/v1/rpc/refund_ai_quota", {
    method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user_id: c.user, p_kind: c.kind, p_cost: cost }), signal: AbortSignal.timeout(5000),
  }).then((r) => { if (!r.ok) console.warn("quota refund failed", r.status); return r.body?.cancel(); }).catch(() => {});
  try { (globalThis as any).EdgeRuntime?.waitUntil?.(p); } catch (_) { /* fire and forget */ }
}

Deno.serve(async (req: Request) => {
  useCallerOrigin(req);
  const charge: Charge = { user: "", kind: "", cost: 0 };
  const res = await handle(req, charge);
  if (charge.kind && (res.status >= 500 || res.status === 429)) refundQuota(charge);
  return res;
});
async function handle(req: Request, charge: Charge): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed.", code: "METHOD_NOT_ALLOWED" }, 405);

  const userId = await getUserId(req);
  if (!userId) return json({ error: "צריך להתחבר לחשבון כדי להשתמש בשירות הזה.", code: "AUTH_REQUIRED" }, 401);
  const clientKey = userId;
  if (overLimit(clientKey)) return json({ error: "נוצרו יותר מדי תמונות בזמן קצר. נסה שוב בעוד כמה דקות.", code: "RATE_LIMITED" }, 429, { "Retry-After": "120" });
  const geminiKey = Deno.env.get("gemini_api_key") || "";
  if (!geminiKey && !hasCloudflareImages()) return json({ error: "מנוע יצירת התמונות אינו מוגדר. צריך להגדיר CF_ACCOUNT_ID ו-CF_AI_TOKEN (או gemini_api_key) ב-Supabase Edge Function Secrets.", code: "AI_NOT_CONFIGURED" }, 503);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return json({ error: "Invalid JSON request.", code: "INVALID_JSON" }, 400); }
  const bounded = (v: unknown, max: number) => typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0,max) : "";
  const mode = input.mode === "logo" ? "logo" : input.mode === "post" ? "post" : "";
  const businessName = bounded(input.businessName, 90);
  const description = bounded(input.description, 900);
  const style = bounded(input.style, 40) || "premium";
  const palette = bounded(input.palette, 60) || "dark blue and violet";
  const format = ["1:1","4:5","9:16","16:9"].includes(String(input.format)) ? String(input.format) : "4:5";
  const headline = bounded(input.headline, 90);
  // Logos come as several different concepts so the owner can choose; a post is one image.
  const variants = mode === "logo" ? Math.max(1, Math.min(4, Number(input.variants) || 4)) : 1;
  if (!mode || !businessName || !description) return json({ error: "צריך לבחור סוג עיצוב ולהוסיף שם ותיאור עסק.", code: "MISSING_FIELDS" }, 400);
  if (mode === "post" && !headline) return json({ error: "הוסף כותרת לפוסט לפני יצירת התמונה.", code: "MISSING_HEADLINE" }, 400);
  { const quotaHit = await dailyQuota(req, "image", variants); if (quotaHit) return quotaHit; }
  Object.assign(charge, { user: userId, kind: "image", cost: variants });

  const styleGuide: Record<string,string> = {
    premium: "premium, polished, art-directed, elegant lighting, refined materials, confident negative space",
    bold: "bold graphic composition, strong contrast, energetic shapes, confident visual hierarchy",
    minimal: "minimalist, restrained, precise geometry, generous negative space, sophisticated simplicity",
    playful: "creative, optimistic, lively composition, tasteful playful details, modern color blocking",
    editorial: "high-end editorial art direction, magazine-quality photography, thoughtful composition",
    futuristic: "advanced technology aesthetic, subtle luminous details, precise futuristic materials, cinematic depth"
  };
  // Four clearly different LUXURY logo directions (gold foil, engraving, art deco, seal); the app sets the name in elegant type.
  const logoConcepts = [
    "an ornate luxury monogram crest in embossed gold foil, fine engraved filigree and a delicate symbol of what the business does, heraldic elegance, on deep black",
    "a refined art-deco emblem with perfectly symmetrical fine gold linework framing a central symbol of the business, on rich deep navy",
    "a minimal haute-couture house mark: one exquisite golden line-art symbol of the business with generous negative space, on matte charcoal",
    "a luxurious round seal with a thin laurel wreath around a central pictogram of the business, polished metallic gold on black velvet",
  ];
  const buildPrompt = (i: number) => {
    const goal = mode === "logo"
      ? "Luxury brand logo mark: " + logoConcepts[i % logoConcepts.length] + ". Ultra-premium luxury brand identity by a world-class design studio: metallic gold foil with subtle emboss and letterpress depth, impeccable symmetry, razor-sharp detail, soft studio lighting, timeless and expensive. Perfectly centered square composition with calm margins. No letters, words, numbers, initials, mockup, business card or watermark."
      : "A premium social media advertising photograph for this business. The subject must clearly show its real product or service. Calm, uncluttered lower third left free for a headline. No text, letters, numbers, logos, labels or watermark anywhere in the image.";
    return [
      goal,
      "Business (context only, do not write it as text): " + businessName + ". What it does: " + description,
      "Style: " + (styleGuide[style] || styleGuide.premium),
      "Color palette: " + palette,
      mode === "logo" ? "Square 1:1 composition." : "Composition ratio " + format + ".",
      "Original, polished, appropriate for a legitimate small business. Nothing hateful, sexual, violent or deceptive; no real people's faces, no trademarked characters or logos.",
    ].join("\n");
  };

  const results = await Promise.allSettled(Array.from({ length: variants }, (_, i) => makeImage(buildPrompt(i), mode === "logo" ? "1:1" : format, geminiKey)));
  const images = results.filter((r): r is PromiseFulfilledResult<GeneratedImage> => r.status === "fulfilled").map((r) => r.value);
  // Stock photo backgrounds are switched off (December 2026): free libraries returned unrelated photos of real people.
  const STOCK_PHOTOS_ENABLED = false;
  if (STOCK_PHOTOS_ENABLED && !images.length && mode === "post" && input.allowStock !== false) {
    const words = bounded(input.keywords, 60).replace(/[^A-Za-z ,-]/g, " ").trim() || englishWords(description) || await keywordsViaAI(businessName + ". " + description, geminiKey) || "small business";
    try {
      const photo = await stockPhotoBase64(words, format);
      refundQuota(charge); // stock photos are free
      charge.kind = "";
      return json({ imageBase64: photo.base64, mimeType: photo.mime, images: [{ imageBase64: photo.base64, mimeType: photo.mime }], mode, format, provider: "stock", credit: photo.credit });
    } catch (error) { console.warn("stock photo fallback failed", String((error as Error)?.message || error).slice(0, 200)); }
  }
  if (!images.length) {
    const statuses = results.map((r) => (r as PromiseRejectedResult).reason?.status || 0);
    console.warn("Creative image generation failed", results.map((r) => String((r as PromiseRejectedResult).reason?.message || "").slice(0, 300)));
    if (results.some((r) => (r as PromiseRejectedResult).reason?.code === "IMAGE_BACKUP_NOT_CONFIGURED")) return json({ error: "מנוע התמונות לא מחובר בשרת: חסרים CF_ACCOUNT_ID ו-CF_AI_TOKEN ב-Supabase (והמכסה של Gemini לתמונות אזלה).", code: "IMAGE_BACKUP_NOT_CONFIGURED" }, 503);
    if (statuses.includes(429)) return json({ error: "מכסת יצירת התמונות מלאה כרגע. נסה שוב בעוד כמה דקות.", code: "AI_RATE_LIMIT" }, 429, { "Retry-After": "60" });
    return json({ error: "מנוע יצירת התמונות אינו זמין כרגע. נסה שוב בעוד דקה.", code: "AI_PROVIDER_UNAVAILABLE" }, 503);
  }
  if (images.length < variants) refundQuota(charge, variants - images.length);
  const first = images[0];
  return json({ imageBase64: first.imageBase64, mimeType: first.mimeType, images, mode, format: mode === "logo" ? "1:1" : format, provider: first.provider });
}

// ---------------- Image providers ----------------
// Gemini (if billing is enabled on the key) first; Cloudflare Workers AI FLUX as the always-available backup.
// The Cloudflare secrets are the same ones the text functions already use (CF_ACCOUNT_ID, CF_AI_TOKEN);
// the token needs the "Workers AI: Read" (run) permission.
type GeneratedImage = { imageBase64: string; mimeType: string; provider: "gemini" | "cloudflare" };
const GEMINI_IMAGE_MODEL = "gemini-3.1-flash-image";
const CF_IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const hasCloudflareImages = () => Boolean(Deno.env.get("CF_ACCOUNT_ID") && Deno.env.get("CF_AI_TOKEN"));
// After Gemini answers "quota/unavailable", skip it for a while instead of wasting a round-trip on every image.
let geminiImagesPausedUntil = 0;

async function makeImage(prompt: string, ratio: string, geminiKey: string): Promise<GeneratedImage> {
  let lastError: any = null;
  if (geminiKey && Date.now() > geminiImagesPausedUntil) {
    try { return await geminiImage(prompt, ratio, geminiKey); }
    catch (error: any) {
      lastError = error;
      if ([400, 403, 404, 429].includes(error?.status)) geminiImagesPausedUntil = Date.now() + 15 * 60 * 1000;
    }
  }
  if (hasCloudflareImages()) return await cloudflareImage(prompt);
  throw Object.assign(new Error("image backup not configured; gemini: " + String(lastError?.message || "no key").slice(0, 120)), { status: 503, code: "IMAGE_BACKUP_NOT_CONFIGURED" });
}

async function geminiImage(prompt: string, ratio: string, apiKey: string): Promise<GeneratedImage> {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + GEMINI_IMAGE_MODEL + ":generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(55000),
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: { aspectRatio: ratio } } }),
  });
  if (!response.ok) throw Object.assign(new Error("gemini " + response.status + " " + (await response.text()).slice(0, 200)), { status: response.status });
  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const part = parts.find((p: any) => p?.inlineData?.data || p?.inline_data?.data);
  const img = part?.inlineData || part?.inline_data;
  if (!img?.data) throw Object.assign(new Error("gemini returned no image"), { status: 502 });
  const mimeType = String(img.mimeType || img.mime_type || "image/png");
  if (!/^image\/(png|jpeg|webp)$/.test(mimeType)) throw Object.assign(new Error("unsupported " + mimeType), { status: 502 });
  return { imageBase64: img.data, mimeType, provider: "gemini" };
}

async function cloudflareImage(prompt: string): Promise<GeneratedImage> {
  const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(Deno.env.get("CF_ACCOUNT_ID") || "") + "/ai/run/" + CF_IMAGE_MODEL, {
    method: "POST",
    headers: { Authorization: "Bearer " + (Deno.env.get("CF_AI_TOKEN") || ""), "Content-Type": "application/json" },
    signal: AbortSignal.timeout(55000),
    body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 6 }),
  });
  if (!response.ok) throw Object.assign(new Error("cloudflare " + response.status + " " + (await response.text()).slice(0, 200)), { status: response.status });
  const data = await response.json();
  const image = data?.result?.image;
  if (typeof image !== "string" || !image) throw Object.assign(new Error("cloudflare returned no image"), { status: 502 });
  return { imageBase64: image, mimeType: "image/jpeg", provider: "cloudflare" };
}

// ---------------- Stock-photo fallback (Openverse, keyless; CC0 / Public Domain / CC BY only) ----------------
function englishWords(text: string) {
  return String(text || "").toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length > 2).slice(0, 3).join(" ");
}
async function stockPhotoBase64(query: string, ratio: string) {
  const params = new URLSearchParams({ q: query, license: "cc0,pdm,by", page_size: "20", mature: "false", aspect_ratio: ratio === "16:9" ? "wide" : ratio === "1:1" ? "square" : "tall", size: "large", extension: "jpg" });
  const r = await fetch("https://api.openverse.org/v1/images/?" + params, { headers: { "User-Agent": "NovaBuildAI/1.0 (design studio)" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error("openverse " + r.status);
  const data = await r.json();
  for (const item of (data?.results || [])) {
    const url = String(item?.url || "");
    if (!/^https:\/\//.test(url)) continue;
    try {
      const img = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000) });
      const mime = (img.headers.get("content-type") || "").split(";")[0];
      if (!img.ok || !/^image\/(jpeg|png|webp)$/.test(mime)) continue;
      const bytes = new Uint8Array(await img.arrayBuffer());
      if (bytes.length < 30000 || bytes.length > 6_000_000) continue;
      let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      const code = String(item.license || "").toLowerCase();
      return { base64: btoa(bin), mime, credit: code === "by" ? { creator: String(item.creator || "").slice(0, 80), license: "CC BY" + (item.license_version ? " " + item.license_version : ""), source: String(item.foreign_landing_url || url).slice(0, 300) } : null };
    } catch (_) { /* next */ }
  }
  throw new Error("no stock photo for " + query);
}

// Hebrew (or any language) description -> 2-3 English photo-search words, with a small text model.
async function keywordsViaAI(text: string, geminiKey: string): Promise<string> {
  if (!geminiKey) return "";
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Give 2-3 plain English words for a stock-photo search that shows this business. Reply with the words only.\n\n" + text.slice(0, 400) }] }], generationConfig: { maxOutputTokens: 20, temperature: 0 } }),
    });
    if (!r.ok) return "";
    const data = await r.json();
    return String(data?.candidates?.[0]?.content?.parts?.[0]?.text || "").replace(/[^A-Za-z ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 50);
  } catch (_) { return ""; }
}
