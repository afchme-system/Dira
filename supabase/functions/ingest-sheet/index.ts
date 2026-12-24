// A Google Sheet (sheets/sync.gs) or n8n posts its tabs here. New layouts are analysed once, then remembered.
import { admin, Fail, hook, json, limit, serve } from "../_shared/lib.ts";
import { openTeam } from "../_shared/team.ts";
serve(async (r) => {
  await hook(r); const b = await r.json();
  const tabs = (Array.isArray(b.tabs) ? b.tabs : []).slice(0, 12).map((t: { name: unknown; rows: unknown }) => ({ name: String(t.name), rows: (Array.isArray(t.rows) ? t.rows : []).slice(0, 2001).map((x) => (Array.isArray(x) ? x : []).slice(0, 60).map((c) => String(c ?? "").trim())) })).filter((t: { rows: unknown[] }) => t.rows.length > 1);
  if (!b.workspace || !b.sheet?.id || !b.sheet?.name || !tabs.length) throw new Fail(400, "Send workspace, sheet {id, name} and tabs [{name, rows}].");
  const db = admin(); await limit(db, b.workspace, "ask", 200, 24);
  const { S, A, core } = await openTeam(db, b.workspace), id = "g" + String(b.sheet.id).replace(/[^\w-]/g, "").slice(0, 110), old = S.sheets.get(id);
  const known = old?.plan && tabs.every((t: { name: string }) => old.plan.some((p: { name: string }) => p.name === t.name));
  const out = await A.ingest({ id, name: String(b.sheet.name).slice(0, 200), source: "google", fileId: String(b.sheet.id) }, tabs, known ? old.plan : await A.analyse(tabs));
  await core.flush(); return json({ added: out.added, updated: out.updated, orders: out.orders, products: out.products });
});
