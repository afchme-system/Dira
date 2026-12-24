-- Recall: find past positive leads that resemble a new one.
create extension if not exists vector with schema extensions;
create table public.lead_vectors (
  workspace_id uuid not null,
  collection text not null default 'leads' check (collection = 'leads'),
  lead_id text not null,
  source text not null,
  embedding extensions.vector(384) not null,
  primary key (workspace_id, lead_id),
  foreign key (workspace_id, collection, lead_id) references public.records (workspace_id, collection, id) on delete cascade
);
alter table public.lead_vectors enable row level security;
revoke all on public.lead_vectors from anon, authenticated;
grant all on public.lead_vectors to service_role;

create function public.similar_positive_leads(w uuid, lead text, n int default 3)
returns table (id text, similarity double precision)
language sql stable security invoker set search_path = '' as $$
  select v.lead_id, 1 - (v.embedding operator(extensions.<=>) q.embedding)
  from public.lead_vectors q
  join public.lead_vectors v on v.workspace_id = q.workspace_id and v.lead_id <> q.lead_id
  join public.v_leads l on l.workspace_id = v.workspace_id and l.id = v.lead_id and l.positive
  where q.workspace_id = w and q.lead_id = lead
  order by v.embedding operator(extensions.<=>) q.embedding limit least(n, 10)
$$;
revoke execute on function public.similar_positive_leads(uuid,text,int) from public, anon, authenticated;
grant execute on function public.similar_positive_leads(uuid,text,int) to service_role;
