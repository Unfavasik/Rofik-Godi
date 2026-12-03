-- Onboarding configuration for the storefront welcome flow.
-- Admins manage it in app_settings (key 'onboarding_config'); this
-- security-definer RPC exposes only the public shape to clients.
create or replace function public.get_onboarding_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select value from public.app_settings where key = 'onboarding_config'),
    '{"enabled": true, "slides": []}'::jsonb
  );
$$;

revoke all on function public.get_onboarding_config() from public;
grant execute on function public.get_onboarding_config() to anon, authenticated;
