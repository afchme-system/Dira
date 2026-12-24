import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
const need = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error(`Missing secret ${k}`); return v; };
export const cors = {
  "access-control-allow-origin": Deno.env.get("APP_ORIGIN") ?? "null",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
export const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "content-type": "application/json" } });
export class Fail extends Error { constructor(public status: number, message: string, public code = "error", public fields?: unknown) { super(message); } }
export const serve = (f: (r: Request) => Promise<Response>) => Deno.serve(async (r) => {
  if (r.method === "OPTIONS") return new Response(null, { headers: cors });
  if (r.method !== "POST") return json({ error: "Use POST" }, 405);
  try { return await f(r); } catch (e) {
    if (e instanceof Fail) return json({ error: e.message, code: e.code }, e.status);
    console.error(e); return json({ error: "Something went wrong. Check the function log." }, 500);
  }
});
// Functions the public website calls. SITE_ORIGIN lists the addresses allowed to use them, separated by commas.
export const corsFor = (r: Request) => {
  const o = r.headers.get("origin") ?? "", ok = (Deno.env.get("SITE_ORIGIN") ?? "").split(",").map((x) => x.trim().replace(/\/$/, "")).filter(Boolean);
  return { "access-control-allow-origin": ok.includes(o) ? o : ok[0] ?? "null", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS", "vary": "origin" };
};
export const servePublic = (methods: string[], f: (r: Request) => Promise<object>) => Deno.serve(async (r) => {
  const h = { ...corsFor(r), "content-type": "application/json", "cache-control": "no-store" }, out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: h });
  if (r.method === "OPTIONS") return new Response(null, { headers: h });
  if (!methods.includes(r.method)) return out({ error: "Use " + methods.join(" or ") }, 405);
  try { return out(await f(r)); } catch (e) {
    if (e instanceof Fail) return out({ error: e.message, code: e.code, fields: e.fields }, e.status);
    console.error(e); return out({ error: "Something went wrong and your brief was not sent. Please try again." }, 500);
  }
});
export const admin = () => createClient(need("SUPABASE_URL"), need("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

// The signed-in person, and proof that they belong to the workspace
export async function member(r: Request, db: SupabaseClient, workspace: unknown) {
  const token = (r.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) throw new Fail(401, "Sign in again.");
  const { data } = await db.from("members").select("role").eq("workspace_id", String(workspace)).eq("user_id", user.id).maybeSingle();
  if (!data) throw new Fail(403, "You are not a member of this workspace.");
  return user;
}
// Callers that are systems, not people
export async function hook(r: Request) {
  const enc = new TextEncoder(), h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  const [a, b] = [await h(r.headers.get("x-hook-secret") ?? ""), await h(need("HOOK_SECRET"))];
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  if (d) throw new Fail(401, "Wrong secret.");
}
export async function limit(db: SupabaseClient, w: string, kind: string, max: number, hours: number) {
  const { count } = await db.from("usage_log").select("id", { count: "exact", head: true }).eq("workspace_id", w).eq("kind", kind).gte("at", new Date(Date.now() - hours * 36e5).toISOString());
  if ((count ?? 0) >= max) throw new Fail(429, "This workspace has reached its limit for now.", "rate_limited");
}
export const used = (db: SupabaseClient, w: string, kind: string, detail: object = {}, user?: string) => db.from("usage_log").insert({ workspace_id: w, kind, detail, user_id: user ?? null });

// Ask Claude for JSON
export async function claude(prompt: string, webSearch = false) {
  const messages: { role: string; content: unknown }[] = [{ role: "user", content: prompt + "\n\nYour reply will be parsed by a program. Return only the JSON." }];
  for (let i = 0; i < 4; i++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: AbortSignal.timeout(140_000),
      headers: { "x-api-key": need("ANTHROPIC_API_KEY"), "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: Deno.env.get("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5", max_tokens: 8000, messages, ...(webSearch ? { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 6 }] } : {}) }),
    });
    const b = await r.json();
    if (!r.ok) { console.error("claude", r.status, b?.error?.type); throw new Fail(r.status === 429 ? 429 : 502, "Claude could not answer. Try again shortly.", r.status === 429 ? "rate_limited" : "upstream_error"); }
    if (b.stop_reason === "pause_turn") { messages.push({ role: "assistant", content: b.content }); continue; }
    return { value: parseJson((b.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("")), usage: b.usage };
  }
  throw new Fail(502, "The search took too long. Try a narrower brief.", "upstream_error");
}
export function parseJson(t: string) {
  const f = t.match(/```(?:json)?\s*([\s\S]*?)```/), spans = [t, f?.[1]];
  const s = t.search(/[[{]/); if (s >= 0) spans.push(t.slice(s, Math.max(t.lastIndexOf("}"), t.lastIndexOf("]")) + 1));
  for (const x of spans) if (x) try { return JSON.parse(x); } catch { /* try the next */ }
  throw new Fail(502, "Claude gave an unreadable answer. Try again.", "invalid_json");
}
export async function send(to: string, subject: string, text: string, key?: string, replyTo?: string) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { authorization: `Bearer ${need("RESEND_API_KEY")}`, "content-type": "application/json", ...(key ? { "idempotency-key": key } : {}) },
    body: JSON.stringify({ from: need("MAIL_FROM"), to: [to], subject, text, ...(replyTo || Deno.env.get("MAIL_REPLY_TO") ? { reply_to: replyTo || Deno.env.get("MAIL_REPLY_TO") } : {}) }),
  });
  if (!r.ok) { console.error("resend", r.status); throw new Fail(502, "The email could not be sent."); }
  return (await r.json()).id as string;
}
