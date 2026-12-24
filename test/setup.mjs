import {readFileSync as r} from 'node:fs';import {PGlite} from '@electric-sql/pglite';import {vector} from '@electric-sql/pglite-pgvector';
export const A='00000000-0000-4000-8000-00000000000a',B='00000000-0000-4000-8000-00000000000b';
export async function openDb(){const db=new PGlite({extensions:{vector}});
 await db.exec(`create schema extensions; create schema auth; create schema storage; create role anon; create role authenticated; create role service_role bypassrls;
 create table auth.users(id uuid primary key); insert into auth.users values('${A}'),('${B}');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id bigint generated always as identity,bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated;grant select,insert,delete on storage.objects to anon,authenticated;
 grant usage on schema auth,extensions,public to anon,authenticated,service_role; grant execute on function auth.uid() to authenticated; create publication supabase_realtime;`);
 const d=new URL('../supabase/migrations/',import.meta.url);for(const f of['0001_init.sql','0002_recall.sql','0003_studio.sql'])await db.exec(r(new URL(f,d),'utf8'));return db}
