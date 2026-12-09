import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Receives the contact form on customer sites published at /s/<slug> and saves the inquiry as a lead
// for the site's owner. Visitors are anonymous, so this function does its own validation:
// honeypot field, size limits, only published sites, and per-site hourly + daily caps against spam.
// After saving it redirects the visitor back to the site's thank-you page (served by worker.js).
// The app is moving from the neorayz2020 address to app.getnovabuild.workers.dev. While the old ones exist, send the visitor back
// to the address the form was posted from (Referer/Origin); otherwise the first one.
const APP_ORIGINS = ["https://ai-business-platform.neorayz2020.workers.dev", "https://ai-business-platform.getnovabuild.workers.dev", "https://app.getnovabuild.workers.dev"];
let SITE = APP_ORIGINS[0];
function useCallerSite(req: Request) {
  const from = req.headers.get("origin") || req.headers.get("referer") || "";
  SITE = APP_ORIGINS.find((o) => from === o || from.startsWith(o + "/")) || APP_ORIGINS[0];
}
const MAX_PER_HOUR = 30;
const MAX_PER_DAY = 100; // generous for a small business; real inquiries above this are very unlikely
const env = (k: string) => Deno.env.get(k) || "";
const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

const go = (slug: string, result: "sent" | "error") =>
  new Response(null, { status: 303, headers: { Location: SITE + "/s/" + slug + "?lead=" + result, "Cache-Control": "no-store" } });
const plain = (text: string, status: number) =>
  new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

async function db(path: string, init: RequestInit = {}) {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return fetch(env("SUPABASE_URL") + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: AbortSignal.timeout(10000),
  });
}
const clean = (v: FormDataEntryValue | null, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "";

// ---- New-lead email to the site owner ----------------------------------------------------------------
// Sent with Resend (https://resend.com) when RESEND_API_KEY is set in Supabase Edge Function Secrets.
// LEAD_EMAIL_FROM (optional) is the sender, e.g. "NovaBuild AI <leads@your-domain.com>"; it must be on a domain
// verified in Resend. Without a verified domain Resend's test sender only delivers to the Resend account's own
// address, so real owners get the email only after a domain is connected. No key = no email (the lead is still saved).
const escHtml = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
async function notifyOwner(userId: string, slug: string, name: string, contact: string, message: string) {
  const resendKey = env("RESEND_API_KEY");
  if (!resendKey) return;
  try {
    const key = env("SUPABASE_SERVICE_ROLE_KEY");
    const u = await fetch(env("SUPABASE_URL") + "/auth/v1/admin/users/" + encodeURIComponent(userId), {
      headers: { apikey: key, Authorization: "Bearer " + key }, signal: AbortSignal.timeout(8000),
    });
    const owner = u.ok ? await u.json() : null;
    const to = typeof owner?.email === "string" ? owner.email : "";
    if (!to) { console.warn("Lead email skipped: owner has no email"); return; }
    const html = '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px;line-height:1.7;color:#1d1d1f">'
      + '<h2 style="margin:0 0 12px">פנייה חדשה מהאתר שלך</h2>'
      + '<p style="margin:0 0 4px"><b>שם:</b> ' + escHtml(name) + '</p>'
      + '<p style="margin:0 0 4px"><b>פרטי קשר:</b> <span dir="ltr">' + escHtml(contact) + '</span></p>'
      + (message ? '<p style="margin:12px 0 4px"><b>הודעה:</b></p><p style="margin:0;white-space:pre-wrap">' + escHtml(message) + '</p>' : '')
      + '<p style="margin:20px 0 0"><a href="' + SITE + '/" style="background:#14264a;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none">לכל הלידים ב-NovaBuild</a></p>'
      + '<p style="color:#888;font-size:13px;margin-top:18px">נשלח מהאתר ' + SITE + '/s/' + slug + '. כדאי לחזור ללקוח מהר — ליד חם מתקרר תוך שעות.</p></div>';
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from: env("LEAD_EMAIL_FROM") || "NovaBuild AI <onboarding@resend.dev>",
        to: [to],
        subject: "ליד חדש מהאתר: " + name.slice(0, 60),
        html,
        // The visitor's address (if they left an email) so the owner can just press Reply.
        ...(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(contact) ? { reply_to: contact } : {}),
      }),
    });
    if (!r.ok) console.warn("Lead email failed", r.status, (await r.text()).slice(0, 200));
  } catch (e) {
    console.warn("Lead email error", (e as Error).message);
  }
}
// ---------------------------------------------------------------------------------------------------------

Deno.serve(async (req: Request) => {
  useCallerSite(req);
  if (req.method !== "POST") return plain("Method not allowed", 405);
  if (Number(req.headers.get("content-length") || 0) > 20000) return plain("Too large", 413);

  let form: FormData;
  try { form = await req.formData(); } catch { return plain("Bad request", 400); }

  const slug = clean(form.get("site_slug"), 40).toLowerCase();
  if (!SLUG.test(slug)) return plain("Bad request", 400);
  // Honeypot: real visitors never see this field. Pretend success so bots learn nothing.
  if (clean(form.get("company_website"), 200)) return go(slug, "sent");

  const name = clean(form.get("name"), 100);
  const contact = clean(form.get("contact"), 180);
  const message = clean(form.get("message"), 900); // leads.notes allows 1000 chars, including the source line below
  if (name.length < 2 || contact.length < 5) return go(slug, "error");

  try {
    const site = (await (await db("published_sites?select=user_id&published=eq.true&limit=1&slug=eq." + slug)).json())?.[0];
    if (!site?.user_id) return plain("Site not found", 404);

    const since = new Date(Date.now() - 3600_000).toISOString();
    const recent = await db("leads?select=id&user_id=eq." + site.user_id + "&source=eq.website&created_at=gte." + encodeURIComponent(since), {
      method: "HEAD", headers: { Prefer: "count=exact" },
    });
    const count = Number((recent.headers.get("content-range") || "*/0").split("/")[1] || 0);
    if (count >= MAX_PER_HOUR) return go(slug, "error");
    // Daily cap per site as well, so a bot that sends slowly all day cannot flood the owner's CRM and inbox.
    const dayAgo = new Date(Date.now() - 86400_000).toISOString();
    const daily = await db("leads?select=id&user_id=eq." + site.user_id + "&source=eq.website&created_at=gte." + encodeURIComponent(dayAgo), {
      method: "HEAD", headers: { Prefer: "count=exact" },
    });
    const dayCount = Number((daily.headers.get("content-range") || "*/0").split("/")[1] || 0);
    if (dayCount >= MAX_PER_DAY) { console.warn("Daily lead cap reached for site", slug); return go(slug, "error"); }

    const res = await db("leads", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: site.user_id, name, contact, source: "website", stage: "new", notes: (message ? message + "\n\n" : "") + "מהאתר /s/" + slug }),
    });
    if (!res.ok) { console.error("Lead insert failed", res.status, (await res.text()).slice(0, 200)); return go(slug, "error"); }
    // Email the owner without making the visitor wait (falls back to awaiting where waitUntil is unavailable).
    const mail = notifyOwner(site.user_id, slug, name, contact, message);
    const rt = (globalThis as any).EdgeRuntime;
    if (rt && typeof rt.waitUntil === "function") rt.waitUntil(mail); else await mail;
    return go(slug, "sent");
  } catch (e) {
    console.error("Lead submit failed", (e as Error).message);
    return go(slug, "error");
  }
});
