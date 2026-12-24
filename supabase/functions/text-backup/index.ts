import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Gemini answer for the app's Worker (/api/ai-text and /api/store-catalog) when the daily free Workers AI allowance is
// used up. Same key and models as the other bots. It never calls the Worker back, so the two cannot call each other in a loop.
// Signed-in users only, and every call uses one unit of the user's daily text quota; without a recorded quota it refuses.
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const key = Deno.env.get("gemini_api_key"), base = Deno.env.get("SUPABASE_URL") || "", authorization = req.headers.get("authorization") || "";
  let anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!anon) { try { anon = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default || ""; } catch (_) { anon = ""; } }
  if (!key) return reply({ error: "AI_NOT_CONFIGURED" }, 503);
  let input: any; try { input = await req.json(); } catch { return reply({ error: "Invalid JSON" }, 400); }
  const contents = (Array.isArray(input?.messages) ? input.messages : []).slice(-12)
    .map((m: any) => ({ role: m?.role === "assistant" ? "model" : "user", parts: [{ text: String(m?.content || "").slice(0, 12000) }] }))
    .filter((m: any) => m.parts[0].text);
  if (!contents.length) return reply({ error: "Missing messages" }, 400);
  const headers = { apikey: anon, Authorization: authorization, "Content-Type": "application/json" };
  try {
    const user = await fetch(base + "/auth/v1/user", { headers, signal: AbortSignal.timeout(6000) });
    if (!user.ok) return reply({ error: "AUTH_REQUIRED" }, 401);
    const quota = await fetch(base + "/rest/v1/rpc/consume_ai_quota", { method: "POST", headers, body: JSON.stringify({ p_kind: "text", p_cost: 1 }), signal: AbortSignal.timeout(6000) });
    if (!quota.ok || (await quota.json())?.allowed !== true) return reply({ error: "DAILY_QUOTA" }, 429);
  } catch (_) { return reply({ error: "QUOTA_UNAVAILABLE" }, 503); }
  const temperature = Number(input.temperature);
  const body = JSON.stringify({
    ...(input.system ? { systemInstruction: { parts: [{ text: String(input.system).slice(0, 12000) }] } } : {}), contents,
    generationConfig: { temperature: Number.isFinite(temperature) ? Math.min(Math.max(temperature, 0), 1) : 0.5, maxOutputTokens: Math.min(Math.max(1, Number(input.max_tokens) || 2000), 6000), ...(input.json === true ? { responseMimeType: "application/json" } : {}) },
  });
  let status = 503;
  for (const model of MODELS) {
    try {
      const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body, signal: AbortSignal.timeout(20000) });
      if (!r.ok) { status = r.status === 429 ? 429 : 503; console.warn("text-backup model failed", model, r.status, (await r.text()).slice(0, 200)); continue; }
      const text = ((await r.json())?.candidates?.[0]?.content?.parts || []).map((p: any) => p?.text || "").join("").trim();
      if (text) return reply({ text, model });
    } catch (e) { console.warn("text-backup model failed", model, String(e).slice(0, 160)); }
  }
  return reply({ error: "AI_PROVIDER_UNAVAILABLE" }, status);
});
