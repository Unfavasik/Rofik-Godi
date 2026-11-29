-- Keep one FCM token bound to the account currently using this device.
create or replace function public.claim_push_device(p_token text, p_app_version text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign-in required';
  end if;
  if p_token is null or length(p_token) < 20 then
    raise exception 'Invalid device token';
  end if;
  insert into public.push_devices (user_id, token, platform, app_version, updated_at, last_seen_at)
  values (auth.uid(), p_token, 'android', p_app_version, now(), now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        app_version = excluded.app_version,
        updated_at = now(),
        last_seen_at = now();
end;
$$;
revoke all on function public.claim_push_device(text, text) from public, anon;
grant execute on function public.claim_push_device(text, text) to authenticated;

-- Admin order/support rows must never be written to a customer inbox.
create or replace function public.skip_non_admin_notification_outbox_row()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_action_url text := lower(btrim(coalesce(new.action_url, '')));
  v_title text := lower(btrim(coalesce(new.title, '')));
  v_admin_targeted boolean := (
    v_action_url = '/admin'
    or v_action_url like '/admin/%'
    or v_title in (
      'new pickup order',
      'new order received',
      'new customer support request',
      'customer replied to support request'
    )
  );
begin
  if v_admin_targeted and not exists (
    select 1
      from public.admin_users admins
     where admins.user_id = new.user_id
       and admins.role = 'admin'
  ) then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function public.skip_non_admin_notification_outbox_row() from public, anon, authenticated;
drop trigger if exists notifications_skip_non_admin_outbox on public.notifications;
create trigger notifications_skip_non_admin_outbox
before insert on public.notifications
for each row execute function public.skip_non_admin_notification_outbox_row();

-- The separate notify_admin_new_order trigger is the canonical admin order
-- notifier. This trigger creates only the customer receipt.
create or replace function public.notify_new_pickup_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  insert into public.notifications (user_id, kind, title, body, action_url, expires_at)
  values (
    new.user_id,
    'order',
    'Order placed',
    'Your store-pickup order #' || new.order_number || ' has been received. We’ll notify you as soon as it is updated.',
    case
      when new.order_slug ~* '^[0-9a-f]{32}$' then '/my-order/order/' || lower(new.order_slug)
      else '/my-orders'
    end,
    now() + interval '7 days'
  );
  return new;
end;
$$;
revoke all on function public.notify_new_pickup_order() from public, anon, authenticated;
