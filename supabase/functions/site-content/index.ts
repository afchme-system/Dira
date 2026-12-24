// What the website is allowed to show: published items and public settings, field by field. Nothing else leaves.
import { admin, Fail, servePublic } from "../_shared/lib.ts";
const SITE = ["studio", "email", "city", "reply", "headline", "tagline", "intro", "services", "privacy", "cookies", "terms", "legalDone"];
const ITEM = ["title", "summary", "body", "svc", "kind", "img", "alt", "credits", "author", "at", "button", "listed"];
// deno-lint-ignore no-explicit-any
const pick = (o: any, keys: string[]) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
servePublic(["GET"], async (r) => {
  const w = new URL(r.url).searchParams.get("workspace") ?? ""; if (!/^[0-9a-f-]{36}$/i.test(w)) throw new Fail(400, "Add the workspace.");
  const db = admin(), { data: ws } = await db.from("workspaces").select("id").eq("id", w).maybeSingle(); if (!ws) throw new Fail(404, "No such workspace.");
  const { data: site, error } = await db.from("records").select("data").eq("workspace_id", w).eq("collection", "app").eq("id", "site").maybeSingle(); if (error) throw error;
  const { data: rows, error: e2 } = await db.from("records").select("id,data").eq("workspace_id", w).eq("collection", "content").eq("data->>state", "published").limit(1000); if (e2) throw e2;
  const of = (t: string) => rows.filter((x) => x.data.type === t && x.data.slug && !(t === "work" && x.data.kind === "client" && !x.data.permission)).map((x) => ({ ...pick(x.data, ITEM), id: x.data.slug }));
  return { site: pick(site?.data, SITE), work: of("work"), journal: of("journal"), campaigns: of("campaign") };
});
