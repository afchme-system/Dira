-- Dira Sales: one workspace per company, one records table for the app's documents.
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  created_at timestamptz not null default now()
);
create table public.members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  primary key (workspace_id, user_id)
);
create index members_user on public.members (user_id);

create table public.records (
  workspace_id uuid not null references public.workspaces on delete cascade,
  collection text not null check (collection in ('leads','drafts','reps','orders','products','sheets','tasks','app','mail')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,120}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 262144),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, collection, id)
);
create index leads_stage on public.records (workspace_id, (data->>'stage')) where collection = 'leads';
create index leads_email on public.records (workspace_id, lower(data->>'email')) where collection = 'leads';
create index mail_sender on public.records (workspace_id, (data->>'sender')) where collection = 'mail';

-- What each AI call and email cost, for limits and checking.
create table public.usage_log (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid,
  kind text not null check (kind in ('ask','email','run')),
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index usage_recent on public.usage_log (workspace_id, kind, at desc);

create function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger records_touch before update on public.records for each row execute function public.touch();

create function public.is_member(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.workspace_id = w and m.user_id = (select auth.uid()))
$$;
create function public.is_owner(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.workspace_id = w and m.user_id = (select auth.uid()) and m.role = 'owner')
$$;

alter table public.workspaces enable row level security;
alter table public.members enable row level security;
alter table public.records enable row level security;
alter table public.usage_log enable row level security;

create policy "members read workspace" on public.workspaces for select to authenticated using (public.is_member(id));
create policy "members read members" on public.members for select to authenticated using (public.is_member(workspace_id));
create policy "owners add members" on public.members for insert to authenticated with check (public.is_owner(workspace_id));
create policy "owners remove members" on public.members for delete to authenticated using (public.is_owner(workspace_id) and user_id <> (select auth.uid()));
create policy "members use records" on public.records for all to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy "members read usage" on public.usage_log for select to authenticated using (public.is_member(workspace_id));

revoke all on public.workspaces, public.members, public.records, public.usage_log from anon;
revoke all on public.workspaces, public.members, public.records, public.usage_log from authenticated;
grant select on public.workspaces, public.usage_log to authenticated;
grant select, insert, delete on public.members to authenticated;
grant select, insert, update, delete on public.records to authenticated;
grant all on public.workspaces, public.members, public.records, public.usage_log to service_role;

-- First sign-in makes a workspace. Sign-ups should be invite-only: see README.
create function public.create_workspace(workspace_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare w uuid; u uuid := auth.uid();
begin
  if u is null then raise exception 'Sign in first'; end if;
  select m.workspace_id into w from public.members m where m.user_id = u limit 1;
  if w is not null then return w; end if;
  insert into public.workspaces (name) values (workspace_name) returning id into w;
  insert into public.members (workspace_id, user_id, role) values (w, u, 'owner');
  return w;
end $$;

-- Merge fields into a record in one step, so two people editing do not overwrite each other.
create function public.merge_record(w uuid, c text, i text, d jsonb) returns boolean
language sql security invoker set search_path = '' as $$
  with u as (update public.records r set data = r.data || d where r.workspace_id = w and r.collection = c and r.id = i returning 1)
  select exists (select 1 from u)
$$;

revoke execute on function public.create_workspace(text), public.merge_record(uuid,text,text,jsonb), public.is_member(uuid), public.is_owner(uuid) from public, anon;
grant execute on function public.create_workspace(text), public.merge_record(uuid,text,text,jsonb), public.is_member(uuid), public.is_owner(uuid) to authenticated, service_role;

-- Reporting views. They follow the same access rules as the table.
create view public.v_leads with (security_invoker = true) as
select workspace_id, id, data->>'name' as name, data->>'kind' as kind, data->>'stage' as stage,
  (data->>'score')::numeric as score, data->>'email' as email, data->>'city' as city,
  coalesce((data->>'optOut')::boolean,false) as opted_out,
  not coalesce((data->>'optOut')::boolean,false) and (coalesce((data->>'positive')::boolean,false)
    or (data->>'positive' is distinct from 'false' and data->>'stage' in ('talking','won'))) as positive, updated_at
from public.records where collection = 'leads';
create view public.v_orders with (security_invoker = true) as
select workspace_id, id, data->>'name' as customer, data->>'brand' as brand, data->>'items' as items,
  (data->>'amount')::numeric as amount, data->>'currency' as currency, data->>'status' as status,
  round((data->>'amount')::numeric * coalesce((data->>'pct')::numeric,0) / 100, 2) as commission, data->>'at' as ordered_at
from public.records where collection = 'orders';
create view public.v_funnel with (security_invoker = true) as
select workspace_id, kind, count(*) as leads, count(*) filter (where stage <> 'new') as contacted,
  count(*) filter (where positive) as positive, count(*) filter (where stage = 'won') as ordered
from public.v_leads group by workspace_id, kind;
revoke all on public.v_leads, public.v_orders, public.v_funnel from anon;
grant select on public.v_leads, public.v_orders, public.v_funnel to authenticated, service_role;

alter publication supabase_realtime add table public.records;
alter table public.records replica identity full;
