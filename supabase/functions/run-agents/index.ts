// Two ways in: {} is the daily run of the whole team, {"jobs":true} runs only the agent jobs
// that people scheduled in Plan and that are due now.
// It never sends to leads. Messages wait in the outbox for a person to approve.
import { admin, hook, json, limit, send, serve, used } from "../_shared/lib.ts";
import { openTeam } from "../_shared/team.ts";
import { recall, remember } from "../_shared/recall.ts";
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
const today = () => new Date().toISOString().slice(0, 10);
async function run(w: string, jobsOnly: boolean) {
  const db = admin(), { S, A, core, env } = await openTeam(db, w), due = core.jobsDue().length;
  if (jobsOnly ? !due : !S.leads.size) return;
  await limit(db, w, "run", 30, 24); await used(db, w, "run", { jobs: due });
  try { // recall is a bonus: a failure here must not stop the run
    await remember(db, w, [...S.leads.values()]);
    for (const l of core.undrafted().slice(0, S.set.batch)) S.leads.set(l.id, { ...l, like: (await recall(db, w, l.id)).map((x) => x.id) });
  } catch (e) { console.error("recall", e); }
  const summary = [due ? await A.jobs() : "", jobsOnly ? "" : await A.team()].filter(Boolean).join(" ");
  if (S.set.autoTeam) for (const m of core.teamMail()) {
    await send(m.to, m.subject, m.body, `${w}-${today()}-${m.ids[0]}`); await used(db, w, "email", { to: m.to });
    for (const id of m.ids) await env.patch("tasks", id, { mailed: new Date().toISOString() });
  }
  await core.flush(); console.log(w, summary);
}
serve(async (r) => {
  await hook(r); const { workspace, jobs } = await r.json().catch(() => ({})), db = admin();
  const { data, error } = workspace ? { data: [{ id: String(workspace) }], error: null } : await db.from("workspaces").select("id"); if (error) throw error;
  EdgeRuntime.waitUntil((async () => { for (const w of data) try { await run(w.id, jobs === true); } catch (e) { console.error(w.id, e); } })());
  return json({ started: data.length }, 202);
});
