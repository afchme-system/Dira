// The website's brief form posts here. Anyone can call it, so it checks everything again.
import { admin, corsFor, Fail, limit, send, servePublic, used } from "../_shared/lib.ts";
// @ts-ignore: plain JavaScript shared with the website and the preview
import { DEFAULT_ENQ, duplicateOf, newRef, readEnquiry, SERVICE_NAMES, toLead } from "../_shared/enquiry.js";
// @ts-ignore: plain JavaScript shared with the admin
import { diraCore, newState } from "../_shared/core.js";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
async function scramble(s: string) {
  const enc = new TextEncoder(), k = await crypto.subtle.importKey("raw", enc.encode(Deno.env.get("HOOK_SECRET") ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(s)))].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
servePublic(["POST"], async (r) => {
  const origin = r.headers.get("origin");
  if (origin && corsFor(r)["access-control-allow-origin"] !== origin) throw new Fail(403, "This form can only be sent from the studio's website.");
  const text = await r.text(); if (text.length > 20_000) throw new Fail(413, "That brief is too long.");
  let b; try { b = JSON.parse(text); } catch { throw new Fail(400, "The brief could not be read."); }
  const ref = newRef(), done = { ref };
  if (b?.fn_extra) return done; // a hidden field that only automated senders fill in
  const { v, errors, ok } = readEnquiry(b, SERVICE_NAMES);
  if (!ok) throw new Fail(422, "Check the marked fields.", "invalid", errors);
  const w = String(b.workspace ?? ""), db = admin(); if (!uuid.test(w)) throw new Fail(400, "The website is not set up correctly.");
  const { data: ws } = await db.from("workspaces").select("id").eq("id", w).maybeSingle(); if (!ws) throw new Fail(400, "The website is not set up correctly.");
  const ip = (r.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const { data: allowed, error } = await db.rpc("enquiry_allowed", { w, p: await scramble(ip), per_person: 5, per_day: 200 }); if (error) throw error;
  if (!allowed) throw new Fail(429, "We have had several briefs from here already. Please try again in an hour.");
  const bot = Deno.env.get("TURNSTILE_SECRET");
  if (bot) {
    const c = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret: bot, response: String(b.bot ?? ""), remoteip: ip || undefined }) }).then((x) => x.json());
    if (!c.success) throw new Fail(400, "Please complete the check that you are a person, then send again.");
  }
  const at = new Date().toISOString(), rows = db.from("records");
  const { data: same, error: e2 } = await rows.select("data").eq("workspace_id", w).eq("collection", "leads").eq("data->>email", v.email).limit(50); if (e2) throw e2;
  const dup = duplicateOf(same.map((x) => x.data), v, at); if (dup) return { ref: dup.origin.ref };
  const { data: sup } = await db.from("records").select("id,data").eq("workspace_id", w).eq("collection", "suppress").in("data->>key", ["e:" + v.email, "d:" + v.email.split("@")[1].replace(/^www\./, "")]).limit(5);
  const S = newState(); for (const x of sup ?? []) S.suppress.set(x.id, x.data);
  const lead = toLead(v, ref, at, diraCore({ S }).isSup({ email: v.email }));
  const { error: e3 } = await db.from("records").insert({ workspace_id: w, collection: "leads", id: ref.toLowerCase(), data: lead }); if (e3) throw e3;
  await used(db, w, "enquiry", { ref });
  // The brief is safe from here on. A failed email is logged and never shown to the visitor as a failed brief.
  try {
    await limit(db, w, "notice", 300, 24);
    const { data: docs } = await db.from("records").select("id,data").eq("workspace_id", w).eq("collection", "app"), get = (i: string) => docs?.find((d) => d.id === i)?.data;
    const set = { ...DEFAULT_ENQ, ...(get("enquiries") ?? {}) }, studio = get("site")?.studio || "Future Nostalgia", line = (a: string, x: string) => x ? `${a}: ${x}\n` : "";
    if (set.notify) {
      await send(set.notify, `New brief ${ref} from ${v.company || v.name}`.replace(/[\r\n]+/g, " "), `${line("Name", v.name)}${line("Company", v.company)}${line("Email", v.email)}${line("Services", v.services.join(", "))}${line("Budget", v.budget)}${line("Timing", v.timing)}${line("Came from", [v.source.from || v.source.referrer, v.source.campaign].filter(Boolean).join(", "))}\n${v.goal}\n\nOpen Enquiries in your admin to reply.`, "notify-" + ref, v.email);
      await used(db, w, "notice", { ref, to: "team" });
    }
    // The receipt never repeats what was typed, so the form cannot be used to send someone else's words to a stranger.
    if (set.autoReply && !lead.optOut && !same.some((x) => x.data.origin?.how === "website" && Date.now() - +new Date(x.data.origin.at) < 864e5)) {
      await send(v.email, `We have your brief (${ref})`, `Hello,\n\nThank you for sending a brief to ${studio}. A person will read it and reply.\n\nYour reference is ${ref}.\n\nIf you did not send this, you can ignore this email.\n\n${studio}`, "receipt-" + ref);
      await used(db, w, "notice", { ref, to: "visitor" });
    }
  } catch (e) { console.error("enquiry email", ref, e); }
  return done;
});
