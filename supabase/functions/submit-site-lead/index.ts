import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Receives the contact form on customer sites published at /s/<slug> and saves the inquiry as a lead
// for the site's owner. Visitors are anonymous, so this function does its own validation:
// honeypot field, size limits, only published sites, and a per-site hourly cap against spam.
// After saving it redirects the visitor back to the site's thank-you page (served by worker.js).
const SITE = "https://ai-business-platform.neorayz2020.workers.dev";
const MAX_PER_HOUR = 30;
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

Deno.serve(async (req: Request) => {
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

    const res = await db("leads", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ user_id: site.user_id, name, contact, source: "website", stage: "new", notes: (message ? message + "\n\n" : "") + "מהאתר /s/" + slug }),
    });
    if (!res.ok) { console.error("Lead insert failed", res.status, (await res.text()).slice(0, 200)); return go(slug, "error"); }
    return go(slug, "sent");
  } catch (e) {
    console.error("Lead submit failed", (e as Error).message);
    return go(slug, "error");
  }
});
