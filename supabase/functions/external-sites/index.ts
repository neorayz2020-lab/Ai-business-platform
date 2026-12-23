import "jsr:@supabase/functions-js/edge-runtime.d.ts";
// Connects a store or site the owner already has. Same route code as the Worker; it runs here because the
// database service key is already part of this environment and never has to be copied anywhere else.
// Public widget calls carry no login, so the route checks the origin, consent and the owner's session by itself.
import { externalRoute } from "../../../external-sites-worker.js";
import { audit } from "../../../external-scanner/audit.mjs";
import { verifyInstall } from "../../../external-scanner/verify.mjs";
import { webFetch } from "../../../external-scanner/web-requester.mjs";

const APP_ORIGIN = (globalThis as any).NOVA_APP_ORIGIN || "https://app.getnovabuild.workers.dev";
const env = { NOVA_EXTERNAL_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "" };

async function localScan(path: string, data: any) {
  try {
    if (path === "/audit") return await audit(data.url, webFetch);
    if (path === "/verify") return await verifyInstall(data, webFetch);
    throw new Error("Unsupported scan");
  } catch (error) {
    // The reason only; no address, account or page content is logged.
    console.warn("Store scan failed", path, String((error as Error)?.message || error).replace(/https?:\/\/\S+/g, "[url]").slice(0, 160));
    throw error;
  }
}

Deno.serve((request: Request) => externalRoute(request, env, {
  supabaseURL: Deno.env.get("SUPABASE_URL")!,
  publishableKey: Deno.env.get("SUPABASE_ANON_KEY")!,
  localScan,
  widgetOrigin: APP_ORIGIN,
}));
