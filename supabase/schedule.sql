-- Run once in the SQL editor after the functions are deployed. Replace both values first.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select vault.create_secret('https://YOUR-PROJECT.supabase.co', 'project_url');
select vault.create_secret('THE-SAME-VALUE-AS-HOOK_SECRET', 'hook_secret');
-- Weekdays at 07:00 UTC.
select cron.schedule('dira-agents', '0 7 * * 1-5', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/run-agents',
    headers := jsonb_build_object('content-type','application/json','x-hook-secret',(select decrypted_secret from vault.decrypted_secrets where name = 'hook_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 5000)
$$);
-- Jobs scheduled in Plan: checked every 15 minutes, at the times people set.
select cron.schedule('dira-jobs', '*/15 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/run-agents',
    headers := jsonb_build_object('content-type','application/json','x-hook-secret',(select decrypted_secret from vault.decrypted_secrets where name = 'hook_secret')),
    body := '{"jobs":true}'::jsonb, timeout_milliseconds := 5000)
$$);
-- To stop: select cron.unschedule('dira-jobs');  and select cron.unschedule('dira-agents');
