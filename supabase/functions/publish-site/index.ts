// Asks the website's host to rebuild it with the latest published content.
import { admin, Fail, json, limit, member, serve, used } from "../_shared/lib.ts";
serve(async (r) => {
  const { workspace } = await r.json(), db = admin(), u = await member(r, db, workspace), hook = Deno.env.get("DEPLOY_HOOK_URL");
  if (!hook) throw new Fail(400, "Add the website's build link first. The setup guide shows where to find it.");
  await limit(db, workspace, "publish", 40, 24);
  const x = await fetch(hook, { method: "POST" }); if (!x.ok) { console.error("deploy hook", x.status); throw new Fail(502, "The website host did not accept the update. Try again shortly."); }
  await used(db, workspace, "publish", {}, u.id); return json({ started: true });
});
