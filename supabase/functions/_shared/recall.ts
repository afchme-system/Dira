// Keeps an embedding for each lead, and finds past positive leads like a new one.
// Uses the small model built into Supabase, so no lead data goes to another company.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
// deno-lint-ignore no-explicit-any
declare const Supabase: any;
// deno-lint-ignore no-explicit-any
type Lead = any;
export async function remember(db: SupabaseClient, w: string, leads: Lead[], max = 60) {
  const { data } = await db.from("lead_vectors").select("lead_id,source").eq("workspace_id", w);
  const have = new Map((data ?? []).map((r) => [r.lead_id, r.source])), ai = new Supabase.ai.Session("gte-small"); let n = 0;
  for (const l of leads) {
    const source = [l.kind, l.type, l.tier, l.city, l.country, l.about, l.notes].filter(Boolean).join(". ").slice(0, 1200);
    if (!source || have.get(l.id) === source) continue; if (n++ >= max) break;
    const embedding = await ai.run(source, { mean_pool: true, normalize: true });
    const { error } = await db.from("lead_vectors").upsert({ workspace_id: w, lead_id: l.id, source, embedding: JSON.stringify(Array.from(embedding)) }); if (error) throw error;
  }
}
export async function recall(db: SupabaseClient, w: string, lead: string) {
  const { data, error } = await db.rpc("similar_positive_leads", { w, lead, n: 3 }); if (error) throw error; return data as { id: string; similarity: number }[];
}
