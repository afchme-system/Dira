// Replies come in here. Point n8n, Make or your mail provider at it:
// POST { workspace, id, sender, subject, text, at } with the header x-hook-secret.
import { admin, Fail, hook, json, serve } from "../_shared/lib.ts";
serve(async (r) => {
  await hook(r); const b = await r.json(), sender = (String(b.sender ?? "").match(/[^\s<>]+@[^\s<>]+/) ?? [""])[0].toLowerCase();
  if (!b.workspace || !sender || !b.text) throw new Fail(400, "Send workspace, sender and text.");
  const id = String(b.id ?? crypto.randomUUID()).replace(/[^A-Za-z0-9_-]/g, "").slice(-120) || crypto.randomUUID(), when = new Date(b.at ?? Date.now());
  const { error } = await admin().from("records").upsert({ workspace_id: b.workspace, collection: "mail", id, data: { sender, subject: String(b.subject ?? "").slice(0, 250), text: String(b.text).slice(0, 20_000), at: (isNaN(+when) ? new Date() : when).toISOString() } });
  if (error) throw error; return json({ saved: true });
});
