// The web app's agents ask Claude through here, so the API key never reaches a browser.
import { admin, claude, Fail, json, limit, member, serve, used } from "../_shared/lib.ts";
serve(async (r) => {
  const { workspace, prompt, webSearch } = await r.json(), db = admin(), u = await member(r, db, workspace);
  if (typeof prompt !== "string" || !prompt || prompt.length > 200_000) throw new Fail(400, "That request is empty or too long.");
  await limit(db, workspace, "ask", 200, 24);
  const a = await claude(prompt, webSearch === true); await used(db, workspace, "ask", a.usage, u.id);
  return json({ value: a.value });
});
