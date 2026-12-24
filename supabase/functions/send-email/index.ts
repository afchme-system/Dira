// Sends one approved email. The server checks the rules again, whatever the page says.
import { admin, Fail, json, limit, member, send, serve, used } from "../_shared/lib.ts";
serve(async (r) => {
  const { workspace, to, subject, body, kind } = await r.json(), db = admin(), u = await member(r, db, workspace), addr = String(to ?? "").trim().toLowerCase();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/.test(addr) || !subject || !body || String(body).length > 20_000) throw new Fail(400, "Check the address, subject and message.");
  const { data: leads, error } = await db.from("records").select("data").eq("workspace_id", workspace).eq("collection", "leads").ilike("data->>email", addr.replace(/[%_\\]/g, "\\$&"));
  if (error) throw error;
  if (leads.some((l) => l.data.optOut)) throw new Fail(403, "This person asked not to be contacted.");
  // Answering someone who wrote to us is always fine. Anything else needs the right to market to them.
  const answer = kind === "reply" && leads.some((l) => (l.data.thread ?? []).some((t: { dir: string }) => t.dir === "in"));
  if (!answer && leads.some((l) => l.data.legal === "person" || (l.data.origin?.how === "website" && l.data.legal !== "consent"))) throw new Fail(403, "This person has not agreed to marketing emails. You can answer when they write to you.");
  if (!leads.length) {
    const { data: s } = await db.from("records").select("data").eq("workspace_id", workspace).eq("collection", "app").eq("id", "settings").maybeSingle();
    if (!(s?.data.team ?? []).some((t: { email?: string }) => t.email?.toLowerCase() === addr)) throw new Fail(403, "You can only email leads and your own team.");
  }
  await limit(db, workspace, "email", 80, 24);
  const id = await send(addr, String(subject).slice(0, 250), String(body)); await used(db, workspace, "email", { to: addr, id }, u.id);
  return json({ id });
});
