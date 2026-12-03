-- Expose only the maintenance flag to the storefront client.
-- app_settings itself stays admin-only (app_settings_admin_all policy);
-- this security-definer RPC leaks nothing but the boolean.
create or replace function public.is_maintenance_mode()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (value ->> 'maintenance')::boolean
       from public.app_settings
      where key = 'admin_settings'),
    false
  );
$$;

revoke all on function public.is_maintenance_mode() from public;
grant execute on function public.is_maintenance_mode() to anon, authenticated;
