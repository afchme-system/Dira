-- Website content and enquiries, plus the do-not-contact list that the first migration left out.
alter table public.records drop constraint records_collection_check;
alter table public.records add constraint records_collection_check
  check (collection in ('leads','drafts','reps','orders','products','sheets','tasks','suppress','content','app','mail'));
alter table public.usage_log drop constraint usage_log_kind_check;
alter table public.usage_log add constraint usage_log_kind_check check (kind in ('ask','email','run','enquiry','notice','publish'));

-- Who sent a brief recently, as a scrambled address. Only used to slow down misuse of the form; rows are deleted after two days.
create table public.enquiry_hits (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces on delete cascade,
  who text not null, at timestamptz not null default now()
);
create index enquiry_recent on public.enquiry_hits (workspace_id, who, at desc);
alter table public.enquiry_hits enable row level security;
revoke all on public.enquiry_hits from anon, authenticated;
grant all on public.enquiry_hits to service_role;

-- Counts one attempt and says whether it is allowed. The lock stops many requests at once from slipping past the limit.
create function public.enquiry_allowed(w uuid, p text, per_person int, per_day int) returns boolean
language plpgsql set search_path = '' as $$
declare mine int; everyone int;
begin
  perform pg_advisory_xact_lock(hashtext(w::text));
  delete from public.enquiry_hits h where h.at < now() - interval '2 days';
  select count(*) filter (where h.who = p and h.at > now() - interval '1 hour'), count(*) filter (where h.at > now() - interval '1 day')
    into mine, everyone from public.enquiry_hits h where h.workspace_id = w;
  if mine >= per_person or everyone >= per_day then return false; end if;
  insert into public.enquiry_hits (workspace_id, who) values (w, p);
  return true;
end $$;
revoke execute on function public.enquiry_allowed(uuid,text,int,int) from public, anon, authenticated;
grant execute on function public.enquiry_allowed(uuid,text,int,int) to service_role;

-- Website pictures. Anyone can see them, only members can add or remove them, in their own workspace folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('site', 'site', true, 3145728, array['image/jpeg','image/png','image/webp']) on conflict (id) do nothing;
create function public.owns_folder(path text) returns boolean
language sql stable set search_path = '' as $$
  select case when split_part(path,'/',1) ~ '^[0-9a-f-]{36}$' then public.is_member(split_part(path,'/',1)::uuid) else false end
$$;
revoke execute on function public.owns_folder(text) from public, anon;
grant execute on function public.owns_folder(text) to authenticated, service_role;
create policy "members see site pictures" on storage.objects for select to authenticated using (bucket_id = 'site' and public.owns_folder(name));
create policy "members add site pictures" on storage.objects for insert to authenticated with check (bucket_id = 'site' and public.owns_folder(name));
create policy "members remove site pictures" on storage.objects for delete to authenticated using (bucket_id = 'site' and public.owns_folder(name));
