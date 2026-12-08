import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Nova WhatsApp bot: Meta's WhatsApp Cloud API webhook for ONE NovaBuild number.
//
// Who writes to it:
//  1. Customers of a business. They arrive from the WhatsApp button on a NovaBuild site, whose opening message
//     carries the site code, e.g. "היי, אני מתעניין במקלחונים [#site-oema]". Nova chats for that business,
//     collects the customer's name and need, and saves a lead (source "whatsapp") for the business owner.
//     The owner gets the lead in the app (pop-up + sound) and a WhatsApp ping when Meta's 24h window allows.
//     Without a site code, Nova talks about NovaBuild itself and leads go to the NovaBuild admin (app_admins).
//  2. Business owners. Recognised by the phone saved in "Business details". They can ask "לידים" (latest leads),
//     "סיכום" (today), or ask anything about their business and NovaBuild.
//
// Secrets (Supabase -> Edge Functions -> Secrets; never in browser code):
//   WHATSAPP_TOKEN            permanent System User access token with whatsapp_business_messaging permission
//   WHATSAPP_PHONE_NUMBER_ID  the Nova number's Phone number ID (WhatsApp -> API Setup)
//   WHATSAPP_APP_SECRET       Meta app secret, used to verify X-Hub-Signature-256 on every POST
//   WHATSAPP_VERIFY_TOKEN     any long random text; the same text goes in Meta's webhook "Verify token" field
//   WHATSAPP_GRAPH_VERSION    optional, default v26.0
//   gemini_api_key            already used by the other AI functions
// Safety: unsigned or wrongly signed requests are rejected; duplicate deliveries are ignored; each WhatsApp user
// is limited to 30 messages an hour; the bot never invents prices and never promises anything for the business.

const env = (k: string) => Deno.env.get(k) || "";
const GRAPH = () => "https://graph.facebook.com/" + (env("WHATSAPP_GRAPH_VERSION") || "v26.0");
const SITE = "https://ai-business-platform.neorayz2020.workers.dev";
const SLUG_IN_TEXT = /\[?#([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\]?/i;
const MAX_PER_HOUR = 30;
const HISTORY = 12;

const plain = (text: string, status = 200) =>
  new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

async function db(path: string, init: RequestInit = {}) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return fetch(env("SUPABASE_URL") + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(10000),
  });
}
const rows = async (path: string) => { const r = await db(path); return r.ok ? await r.json() : []; };

// ---- Meta signature check --------------------------------------------------------------------------------
async function validSignature(raw: string, header: string | null) {
  const secret = env("WHATSAPP_APP_SECRET");
  if (!secret || !header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
  const given = header.slice(7).toLowerCase();
  if (given.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

// ---- Sending ---------------------------------------------------------------------------------------------
async function send(to: string, text: string) {
  const r = await fetch(GRAPH() + "/" + env("WHATSAPP_PHONE_NUMBER_ID") + "/messages", {
    method: "POST",
    headers: { Authorization: "Bearer " + env("WHATSAPP_TOKEN"), "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body: text.slice(0, 4000) } }),
  });
  if (!r.ok) console.warn("WhatsApp send failed", r.status, (await r.text()).slice(0, 300));
  return r.ok;
}

// ---- AI (Gemini, JSON answer) ----------------------------------------------------------------------------
async function ai(system: string, history: { role: string; text: string }[]) {
  const key = env("gemini_api_key");
  if (!key) return null;
  const contents = history.map((m) => ({ role: m.role === "bot" ? "model" : "user", parts: [{ text: m.text }] }));
  for (const model of ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"]) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents,
          generationConfig: {
            temperature: 0.5, maxOutputTokens: 600, responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                reply: { type: "STRING" },
                lead_name: { type: "STRING" },
                lead_need: { type: "STRING" },
              },
              required: ["reply"],
            },
          },
        }),
      });
      if (r.status === 404 || r.status === 429 || r.status >= 500) continue;
      if (!r.ok) { console.warn("Gemini error", model, r.status); return null; }
      const data = await r.json();
      const txt = data?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text || "").join("") || "";
      const out = JSON.parse(txt);
      if (typeof out?.reply === "string" && out.reply.trim()) return out as { reply: string; lead_name?: string; lead_need?: string };
    } catch (e) { console.warn("Gemini failed", model, (e as Error).message); }
  }
  return null;
}

// ---- Conversation storage ----------------------------------------------------------------------------------
type Conv = { wa_id: string; business_user_id: string | null; site_slug: string | null; lead_id: string | null; history: any[]; message_count: number; hour_start: string; hour_count: number };
async function loadConv(wa: string): Promise<Conv> {
  const found = (await rows("whatsapp_conversations?select=*&wa_id=eq." + wa))?.[0];
  return found || { wa_id: wa, business_user_id: null, site_slug: null, lead_id: null, history: [], message_count: 0, hour_start: new Date().toISOString(), hour_count: 0 };
}
async function saveConv(c: Conv) {
  await db("whatsapp_conversations?on_conflict=wa_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...c, history: c.history.slice(-HISTORY), updated_at: new Date().toISOString() }),
  });
}

const fmtDate = (d: string) => new Date(d).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

// ---- Owner mode ------------------------------------------------------------------------------------------
async function ownerReply(ownerId: string, text: string, conv: Conv) {
  const t = text.trim();
  const leads = await rows("leads?select=name,contact,source,stage,notes,created_at&user_id=eq." + ownerId + "&order=created_at.desc&limit=50");
  if (/^(לידים|ליד|leads?)$/i.test(t)) {
    if (!leads.length) return "עדיין אין לידים. כשמישהו ישאיר פרטים באתר או יכתוב לי בוואטסאפ, תקבל אותו כאן ובאפליקציה.";
    return "📋 5 הלידים האחרונים:\n\n" + leads.slice(0, 5).map((l: any, i: number) =>
      (i + 1) + ". *" + l.name + "* · " + l.contact + "\n   " + (l.source === "whatsapp" ? "וואטסאפ" : l.source === "website" ? "אתר" : l.source) + " · " + fmtDate(l.created_at)
    ).join("\n\n") + "\n\nלכל הלידים: " + SITE;
  }
  if (/^(סיכום|היום|summary|today)$/i.test(t)) {
    const start = new Date(); start.setUTCHours(0, 0, 0, 0);
    const today = leads.filter((l: any) => new Date(l.created_at) >= start).length;
    const waiting = leads.filter((l: any) => l.stage === "new" && Date.now() - new Date(l.created_at).getTime() > 86400000).length;
    return "📊 סיכום:\n• לידים היום: " + today + "\n• מחכים לתשובה יותר מיום: " + waiting + "\n• סה״כ לידים אחרונים: " + leads.length + "\n\nכתוב *לידים* כדי לראות אותם.";
  }
  const profile = (await rows("business_profiles?select=business_name,industry,services&user_id=eq." + ownerId))?.[0] || {};
  const system = "You are Nova, the WhatsApp assistant of NovaBuild AI, talking to a business OWNER who uses NovaBuild. Answer in the owner's language (usually Hebrew), short and practical (max ~6 lines, WhatsApp style, no markdown headings). "
    + "Business: " + (profile.business_name || "unknown") + ", field: " + (profile.industry || "") + ", services: " + String(profile.services || "").slice(0, 400) + ". "
    + "They have " + leads.length + " recent leads. Tell them they can write 'לידים' for latest leads or 'סיכום' for today's summary. "
    + "You cannot publish, spend money or change their account from WhatsApp; for that they open the app: " + SITE + ". Never invent numbers. Return JSON {reply}.";
  const out = await ai(system, conv.history.concat([{ role: "user", text }]));
  return out?.reply || "קיבלתי 👍 אפשר לכתוב *לידים* או *סיכום*, או לפתוח את האפליקציה: " + SITE;
}

// ---- Customer mode ---------------------------------------------------------------------------------------
async function customerReply(conv: Conv, text: string, wa: string) {
  let business = { name: "NovaBuild AI", about: "פלטפורמה שבונה לעסקים אתר יוקרתי, מביאה לידים ומפרסמת ברשתות עם AI.", services: "" };
  if (conv.business_user_id) {
    const p = (await rows("business_profiles?select=business_name,industry,description,services,service_area&user_id=eq." + conv.business_user_id))?.[0];
    const site = conv.site_slug ? (await rows("published_sites?select=title&slug=eq." + conv.site_slug))?.[0] : null;
    business = {
      name: p?.business_name || site?.title || "העסק",
      about: [p?.industry, p?.description, p?.service_area ? "אזור שירות: " + p.service_area : ""].filter(Boolean).join(". ").slice(0, 700),
      services: String(p?.services || "").slice(0, 600),
    };
  }
  const system = "You are Nova, a friendly WhatsApp assistant answering on behalf of the business \"" + business.name + "\". "
    + "About the business: " + (business.about || "-") + " Services: " + (business.services || "-") + ". "
    + "Goal: help the customer and collect two things: their name and what they need (service, details, preferred time). Ask for one thing at a time. "
    + "Write in the customer's language (usually Hebrew), warm and short (1-3 sentences), WhatsApp style. "
    + "Never invent prices, availability, discounts or promises. If asked, say the business owner will get back to them with exact details. "
    + "Do not ask for their phone number (we already have it). "
    + "When you know both their name and their need, put them in lead_name and lead_need (short, in the customer's words) and tell them the business owner will contact them soon. Otherwise leave those empty. Return JSON.";
  const out = await ai(system, conv.history.concat([{ role: "user", text }]));
  const reply = out?.reply || "תודה שכתבת ל" + business.name + "! איך קוראים לך, ובמה נוכל לעזור?";
  const name = String(out?.lead_name || "").trim().slice(0, 100);
  const need = String(out?.lead_need || "").trim().slice(0, 700);
  return { reply, name, need, businessName: business.name };
}

async function saveLead(conv: Conv, wa: string, name: string, need: string, businessName: string) {
  const owner = conv.business_user_id || (await rows("app_admins?select=user_id&limit=1"))?.[0]?.user_id;
  if (!owner) return;
  const notes = (need + "\n\nמוואטסאפ Nova" + (conv.site_slug ? " · /s/" + conv.site_slug : "")).slice(0, 1000);
  if (conv.lead_id) {
    await db("leads?id=eq." + conv.lead_id, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ name, notes, updated_at: new Date().toISOString() }) });
    return;
  }
  const r = await db("leads", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ user_id: owner, name, contact: "+" + wa, source: "whatsapp", stage: "new", notes }),
  });
  if (!r.ok) { console.error("Lead insert failed", r.status, (await r.text()).slice(0, 200)); return; }
  conv.lead_id = (await r.json())?.[0]?.id || null;
  // Ping the owner on WhatsApp too. Meta only delivers free text if the owner wrote to Nova in the last 24h;
  // otherwise this fails quietly and the owner still gets the in-app pop-up.
  const ownerPhone = (await rows("business_profiles?select=whatsapp_phone,public_phone&user_id=eq." + owner))?.[0];
  const digits = String(ownerPhone?.whatsapp_phone || ownerPhone?.public_phone || "").replace(/\D/g, "").replace(/^0(?=5\d{8}$)/, "972");
  if (/^\d{9,15}$/.test(digits)) await send(digits, "🔔 ליד חדש מוואטסאפ ל" + businessName + ":\n*" + name + "* · +" + wa + "\n" + need.slice(0, 300) + "\n\nלכל הלידים: " + SITE);
}

// ---- Handle one incoming message ---------------------------------------------------------------------------
async function handle(msg: any, contactName: string) {
  const wa = String(msg?.from || "").replace(/\D/g, "");
  const id = String(msg?.id || "");
  if (!/^\d{7,15}$/.test(wa) || !id) return;
  // Ignore duplicates (Meta retries).
  const seen = await db("whatsapp_seen_messages", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ id: id.slice(0, 200) }) });
  if (seen.status === 409) return;
  if (Math.random() < 0.02) db("whatsapp_seen_messages?seen_at=lt." + encodeURIComponent(new Date(Date.now() - 7 * 86400000).toISOString()), { method: "DELETE" }).catch(() => {});

  const conv = await loadConv(wa);
  // Hourly limit per WhatsApp user.
  if (Date.now() - new Date(conv.hour_start).getTime() > 3600000) { conv.hour_start = new Date().toISOString(); conv.hour_count = 0; }
  conv.hour_count++; conv.message_count++;
  if (conv.hour_count > MAX_PER_HOUR) { await saveConv(conv); if (conv.hour_count === MAX_PER_HOUR + 1) await send(wa, "קיבלתי הרבה הודעות בבת אחת 🙂 נמשיך בעוד קצת."); return; }

  if (msg.type !== "text") {
    await saveConv(conv);
    await send(wa, "כרגע אני מבין רק הודעות טקסט 🙏 אפשר לכתוב לי במילים?");
    return;
  }
  let text = String(msg?.text?.body || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 1500);
  if (!text) return;

  // A site code switches the chat to that business (customer arriving from a NovaBuild site button).
  const code = text.match(SLUG_IN_TEXT);
  if (code) {
    const slug = code[1].toLowerCase();
    const site = (await rows("published_sites?select=user_id&published=eq.true&slug=eq." + slug))?.[0];
    if (site?.user_id && site.user_id !== conv.business_user_id) { conv.business_user_id = site.user_id; conv.site_slug = slug; conv.lead_id = null; conv.history = []; }
    text = text.replace(SLUG_IN_TEXT, "").trim() || "היי";
  }

  // Owner? (only when not arriving from a site code, so owners can test their own site's button too)
  const ownerRes = !code ? await db("rpc/whatsapp_owner_for", { method: "POST", body: JSON.stringify({ wa }) }) : null;
  const ownerId = ownerRes?.ok ? await ownerRes.json() : null;

  let reply: string;
  if (ownerId && typeof ownerId === "string") {
    reply = await ownerReply(ownerId, text, conv);
  } else {
    const r = await customerReply(conv, text, wa);
    reply = r.reply;
    if (r.name.length >= 2 && r.need.length >= 3) await saveLead(conv, wa, r.name, r.need, r.businessName);
    else if (!conv.lead_id && conv.message_count >= 6 && conv.business_user_id) {
      // Long chat but the AI never got a clear name/need: still save it so the owner can follow up.
      await saveLead(conv, wa, (contactName || "לקוח מוואטסאפ").slice(0, 100), conv.history.filter((m: any) => m.role === "user").map((m: any) => m.text).concat([text]).join(" | ").slice(0, 700), "העסק");
    }
  }
  conv.history.push({ role: "user", text: text.slice(0, 600) }, { role: "bot", text: reply.slice(0, 600) });
  await saveConv(conv);
  await send(wa, reply);
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  // Meta's one-time webhook check.
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" && env("WHATSAPP_VERIFY_TOKEN") && url.searchParams.get("hub.verify_token") === env("WHATSAPP_VERIFY_TOKEN");
    return ok ? plain(url.searchParams.get("hub.challenge") || "") : plain("Forbidden", 403);
  }
  if (req.method !== "POST") return plain("Method not allowed", 405);
  if (Number(req.headers.get("content-length") || 0) > 200000) return plain("Too large", 413);
  const raw = await req.text();
  if (!(await validSignature(raw, req.headers.get("x-hub-signature-256")))) return plain("Bad signature", 401);
  if (!env("WHATSAPP_TOKEN") || !env("WHATSAPP_PHONE_NUMBER_ID")) { console.error("WhatsApp secrets missing"); return plain("OK"); }

  let body: any;
  try { body = JSON.parse(raw); } catch { return plain("OK"); }
  const work: Promise<void>[] = [];
  for (const entry of body?.entry || []) for (const change of entry?.changes || []) {
    const value = change?.value || {};
    const names: Record<string, string> = {};
    for (const c of value.contacts || []) names[String(c?.wa_id || "")] = String(c?.profile?.name || "");
    for (const msg of value.messages || []) work.push(handle(msg, names[String(msg?.from || "")] || "").catch((e) => console.error("handle failed", (e as Error).message)));
  }
  // Answer Meta right away (it retries slow webhooks); keep working in the background.
  const all = Promise.all(work).then(() => {});
  const rt = (globalThis as any).EdgeRuntime;
  if (rt && typeof rt.waitUntil === "function") rt.waitUntil(all); else await all;
  return plain("OK");
});
