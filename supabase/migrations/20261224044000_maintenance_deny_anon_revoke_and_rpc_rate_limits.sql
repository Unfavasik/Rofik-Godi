-- Additive follow-up hardening layered cleanly on top of 20261224040000_security_audit_hardening.sql:
-- 1. Explicit client deny policy on server-only public.maintenance_mode (clears rls_enabled_no_policy info).
-- 2. Revoke unused anon write/DDL privileges on public-read catalog tables (SELECT preserved).
-- 3. Wire distributed rate limits into remaining customer-facing RPCs while preserving live logic
--    (tracked stock check on stock alerts, resolved-ticket lock on support RPCs, optional foam pricing).
-- 4. Keep p_vehicle_image_url scheme validation in create_store_pickup_order_v3 without double-counting
--    the rpc:create_order rate limit already enforced in create_store_pickup_order_v2.

alter table public.maintenance_mode enable row level security;
drop policy if exists "maintenance_mode_deny_client_access" on public.maintenance_mode;
create policy "maintenance_mode_deny_client_access"
  on public.maintenance_mode
  for all
  to anon, authenticated
  using (false)
  with check (false);

revoke insert, update, delete, truncate, references, trigger
  on table public.products,
           public.product_images,
           public.storefront_categories,
           public.vehicle_models,
           public.app_releases
  from anon;

grant select
  on table public.products,
           public.product_images,
           public.storefront_categories,
           public.vehicle_models,
           public.app_releases
  to anon;

create or replace function public.validate_coupon(p_code text, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_rate jsonb;
begin
  if v_user_id is null then
    return jsonb_build_object('valid', false, 'message', 'Sign in to apply a coupon.');
  end if;
  v_rate := public.enforce_rate_limit('rpc:validate_coupon', v_user_id::text, 30, 60);
  if coalesce((v_rate ->> 'allowed')::boolean, false) is not true then
    return jsonb_build_object('valid', false, 'message', 'Too many coupon checks. Please wait a minute and try again.');
  end if;
  return public._coupon_quote_for_customer(p_code, p_items, v_user_id, false);
end;
$$;
revoke all on function public.validate_coupon(text, jsonb) from public, anon, authenticated;
grant execute on function public.validate_coupon(text, jsonb) to authenticated;

create or replace function public.create_customer_support_request(
  p_category text,
  p_subject text,
  p_message text,
  p_related_order_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_category text := nullif(btrim(p_category), '');
  v_subject text := nullif(btrim(p_subject), '');
  v_message text := nullif(btrim(p_message), '');
  v_id uuid;
begin
  if v_user is null then raise exception 'Sign in to submit a support request'; end if;
  perform public.require_rate_limit(
    'rpc:create_support_request',
    v_user::text,
    5,
    900,
    'Too many support requests submitted recently. Please wait before opening another request.'
  );
  if v_category is null or v_category not in ('Order issue','Product question','Payment','Pickup / installation','Other') then raise exception 'Choose a valid support category'; end if;
  if v_subject is null or char_length(v_subject) not between 3 and 120 then raise exception 'Subject must be between 3 and 120 characters'; end if;
  if v_message is null or char_length(v_message) not between 10 and 2000 then raise exception 'Message must be between 10 and 2,000 characters'; end if;
  if not exists (select 1 from public.profiles where id = v_user) then raise exception 'Customer profile is not available'; end if;
  if p_related_order_id is not null and not exists (
    select 1 from public.orders where id = p_related_order_id and user_id = v_user
  ) then raise exception 'Choose one of your own orders'; end if;
  insert into public.customer_support_requests(user_id,category,subject,message,related_order_id)
  values (v_user,v_category,v_subject,v_message,p_related_order_id)
  returning id into v_id;
  insert into public.customer_support_messages(request_id,sender_user_id,sender_role,message,is_initial)
  values (v_id,v_user,'customer',v_message,true);
  return v_id;
end;
$$;
revoke all on function public.create_customer_support_request(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_customer_support_request(text, text, text, uuid) to authenticated;

create or replace function public.create_product_review(
  p_product_id uuid,
  p_order_id uuid,
  p_rating integer,
  p_review_text text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_review public.reviews%rowtype;
  v_author text;
  v_text text := nullif(btrim(p_review_text), '');
begin
  if v_user_id is null or not exists (select 1 from auth.users u where u.id = v_user_id) then
    raise exception 'Sign in is required to write a review';
  end if;
  perform public.require_rate_limit(
    'rpc:create_review',
    v_user_id::text,
    15,
    900,
    'Too many review submissions. Please wait a few minutes.'
  );
  if p_product_id is null or p_order_id is null then
    raise exception 'A product and completed order are required';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating must be between 1 and 5';
  end if;
  if v_text is not null and char_length(v_text) > 2000 then
    raise exception 'Review text must be 2,000 characters or fewer';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'Customer profile is not available';
  end if;
  if not exists (
    select 1
      from public.orders o
      join public.order_items oi on oi.order_id = o.id
     where o.id = p_order_id
       and o.user_id = v_user_id
       and o.status = 'COMPLETED'
       and oi.product_id = p_product_id
  ) then
    raise exception 'A completed purchase of this product is required';
  end if;

  select coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 'Customer')
    into v_author
    from auth.users u
    left join public.profiles p on p.id = u.id
   where u.id = v_user_id;

  insert into public.reviews (
    product_id, user_id, customer_id, order_id, author_name, rating,
    body, review_text, status, verified_purchase, is_verified_purchase,
    is_published, updated_at
  ) values (
    p_product_id, v_user_id, v_user_id, p_order_id, coalesce(v_author, 'Customer'), p_rating,
    coalesce(v_text, ''), v_text, 'published', true, true, true, now()
  ) returning * into v_review;

  return to_jsonb(v_review);
exception
  when unique_violation then
    raise exception 'You have already reviewed this product for this order' using errcode = '23505';
end;
$$;
revoke all on function public.create_product_review(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.create_product_review(uuid, uuid, integer, text) to authenticated;

create or replace function public.update_product_review(
  p_review_id uuid,
  p_rating integer,
  p_review_text text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_text text := nullif(btrim(p_review_text), '');
  v_review public.reviews%rowtype;
begin
  if v_user_id is null then raise exception 'Sign in is required to edit a review'; end if;
  perform public.require_rate_limit(
    'rpc:update_review',
    v_user_id::text,
    20,
    900,
    'Too many review updates. Please wait a few minutes.'
  );
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Rating must be between 1 and 5'; end if;
  if v_text is not null and char_length(v_text) > 2000 then raise exception 'Review text must be 2,000 characters or fewer'; end if;

  update public.reviews r
     set rating = p_rating,
         body = coalesce(v_text, ''),
         review_text = v_text,
         updated_at = now()
   where r.id = p_review_id
     and r.customer_id = v_user_id
     and r.is_verified_purchase = true
     and exists (
       select 1 from public.orders o
       join public.order_items oi on oi.order_id = o.id
       where o.id = r.order_id
         and o.user_id = v_user_id
         and o.status = 'COMPLETED'
         and oi.product_id = r.product_id
     )
   returning r.* into v_review;
  if not found then raise exception 'Review not found or no longer eligible to edit'; end if;
  return to_jsonb(v_review);
end;
$$;
revoke all on function public.update_product_review(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.update_product_review(uuid, integer, text) to authenticated;

create or replace function public.create_my_stock_alert(p_product_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_inserted integer;
  v_product public.products%rowtype;
  v_existing_count integer := 0;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in required to create a restock alert.';
  end if;
  perform public.require_rate_limit(
    'rpc:stock_alert',
    v_user_id::text,
    30,
    300,
    'Too many stock alert requests. Please wait a few minutes.'
  );
  if p_product_id is null then
    raise exception using errcode = '22023', message = 'A product is required for a restock alert.';
  end if;
  select * into v_product
    from public.products p
    where p.id = p_product_id
    for update;
  if not found or v_product.is_active is distinct from true then
    raise exception using errcode = 'P0002', message = 'This product is no longer available for restock alerts.';
  end if;
  if (v_product.in_stock is distinct from false)
     and (v_product.stock_quantity is null or v_product.stock_quantity > 0) then
    raise exception using errcode = '22023', message = 'This product is already in stock.';
  end if;
  select count(*)::integer into v_existing_count
    from public.stock_alerts s
   where s.user_id = v_user_id
     and s.product_id <> p_product_id;
  if v_existing_count >= 100 then
    raise exception using errcode = 'P0001', message = 'You can track up to 100 restock alerts at once.';
  end if;
  insert into public.stock_alerts (user_id, product_id)
  values (v_user_id, p_product_id)
  on conflict (user_id, product_id) do nothing;
  get diagnostics v_inserted = row_count;
  return v_inserted = 1;
end;
$$;
revoke all on function public.create_my_stock_alert(uuid) from public, anon, authenticated;
grant execute on function public.create_my_stock_alert(uuid) to authenticated;

create or replace function public.upsert_my_price_drop_alert(
  p_product_id uuid,
  p_target_price numeric
)
returns public.price_drop_alerts
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_product_price numeric;
  v_product_active boolean;
  v_row public.price_drop_alerts;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Sign in required to set a price drop alert.';
  end if;
  perform public.require_rate_limit(
    'rpc:price_drop_alert',
    v_user_id::text,
    30,
    300,
    'Too many price drop alert updates. Please wait a few minutes.'
  );
  if p_product_id is null then
    raise exception using errcode = '22023', message = 'A product is required for a price drop alert.';
  end if;
  if p_target_price is null or p_target_price <= 0 then
    raise exception using errcode = '22023', message = 'Target price must be greater than zero.';
  end if;

  select p.price, p.is_active
    into v_product_price, v_product_active
    from public.products p
    where p.id = p_product_id
    for update;

  if not found or v_product_active is distinct from true then
    raise exception using errcode = 'P0002', message = 'This product is no longer available for price drop alerts.';
  end if;

  if p_target_price >= v_product_price then
    raise exception using errcode = '22023', message = 'Target price must be lower than the current price.';
  end if;

  insert into public.price_drop_alerts (
    user_id,
    product_id,
    target_price,
    initial_price,
    triggered_at,
    updated_at
  )
  values (
    v_user_id,
    p_product_id,
    round(p_target_price, 2),
    v_product_price,
    null,
    now()
  )
  on conflict (user_id, product_id) do update
    set target_price = round(excluded.target_price, 2),
        initial_price = v_product_price,
        triggered_at = null,
        updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.upsert_my_price_drop_alert(uuid, numeric) from public, anon, authenticated;
grant execute on function public.upsert_my_price_drop_alert(uuid, numeric) to authenticated;

create or replace function public.issue_my_store_pickup_token(p_order_number text)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_order_id uuid;
  v_status text;
  v_order_number text := regexp_replace(btrim(coalesce(p_order_number, '')), '^#', '');
  v_token text;
begin
  if v_user_id is null then
    raise exception 'Sign in to view your pickup QR';
  end if;
  perform public.require_rate_limit(
    'rpc:pickup_token',
    v_user_id::text,
    30,
    300,
    'Too many pickup QR requests. Please wait a moment.'
  );
  if length(v_order_number) not between 1 and 80 then
    raise exception 'Pickup QR is not available for this order';
  end if;

  select o.id, o.status
    into v_order_id, v_status
    from public.orders o
   where o.order_number = v_order_number
     and o.user_id = v_user_id
     and o.fulfillment_method = 'STORE_PICKUP'
   for update;
  if not found then
    raise exception 'Pickup QR is not available for this order';
  end if;

  if v_status not in ('NEW', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP') then
    return null;
  end if;

  v_token := upper(encode(extensions.gen_random_bytes(24), 'hex'));
  insert into public.pickup_tokens (order_id, token_hash, expires_at, used_at, created_at)
  values (
    v_order_id,
    encode(extensions.digest(v_token, 'sha256'), 'hex'),
    now() + interval '30 days',
    null,
    now()
  )
  on conflict (order_id) do update
    set token_hash = excluded.token_hash,
        expires_at = excluded.expires_at,
        used_at = null,
        created_at = now();

  return v_token;
end;
$$;
revoke all on function public.issue_my_store_pickup_token(text) from public, anon, authenticated;
grant execute on function public.issue_my_store_pickup_token(text) to authenticated;

create or replace function public.cancel_my_order(
  p_order_number text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_order_number text := trim(coalesce(p_order_number, ''));
  v_reason text := nullif(left(trim(coalesce(p_reason, '')), 500), '');
  v_cancelled_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Sign in to cancel this order';
  end if;
  perform public.require_rate_limit(
    'rpc:cancel_order',
    v_user_id::text,
    15,
    300,
    'Too many order cancellation attempts. Please wait a few minutes.'
  );
  if length(v_order_number) not between 1 and 80 then
    raise exception 'A valid order number is required';
  end if;
  if length(trim(coalesce(p_reason, ''))) > 500 then
    raise exception 'Cancellation reason must be 500 characters or fewer';
  end if;

  select o.* into v_order
    from public.orders o
   where o.order_number = v_order_number
     and o.user_id = v_user_id
   for update;
  if not found then
    raise exception 'Order not found or you do not have permission to cancel it';
  end if;
  if v_order.status <> 'NEW' then
    raise exception 'Only a new, unconfirmed order can be cancelled';
  end if;
  if upper(coalesce(v_order.payment_status, '')) = 'PAID' then
    raise exception 'Paid orders cannot be cancelled online. Please contact the store';
  end if;

  update public.orders o
     set status = 'CANCELLED'
   where o.id = v_order.id
   returning o.* into v_order;
  v_cancelled_at := now();

  update public.order_status_history h
     set note = case
       when v_reason is null then 'Cancelled by customer'
       else 'Customer cancellation: ' || v_reason
     end
   where h.order_id = v_order.id
     and h.to_status = 'CANCELLED'
     and h.changed_by = v_user_id
     and h.note = 'Order status updated';

  insert into public.notifications (user_id, kind, title, body, action_url)
  select au.user_id,
         'order',
         'Order cancelled by customer',
         'Customer cancelled order #' || v_order.order_number || '.' ||
           case when v_reason is null then '' else ' Reason: ' || v_reason end,
         '/admin/orders/' || v_order.order_number
    from public.admin_users au
   where au.user_id is distinct from v_user_id;

  return jsonb_build_object(
    'order_number', v_order.order_number,
    'status', v_order.status,
    'cancelled_at', v_cancelled_at,
    'reason', v_reason
  );
end;
$$;
revoke all on function public.cancel_my_order(text, text) from public, anon, authenticated;
grant execute on function public.cancel_my_order(text, text) to authenticated;

create or replace function public.cancel_unpaid_online_order(
  p_order_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders%rowtype;
  v_order_number text := trim(coalesce(p_order_number, ''));
  v_cancelled_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Sign in to cancel this payment attempt';
  end if;
  perform public.require_rate_limit(
    'rpc:cancel_unpaid_order',
    v_user_id::text,
    20,
    300,
    'Too many payment closure requests. Please wait a moment.'
  );
  if length(v_order_number) not between 1 and 80 then
    raise exception 'A valid order number is required';
  end if;

  select o.* into v_order
    from public.orders o
   where o.order_number = v_order_number
     and o.user_id = v_user_id
   for update;
  if not found then
    raise exception 'Order not found or you do not have permission to cancel it';
  end if;
  if v_order.payment_method <> 'PAY_ONLINE' then
    raise exception 'Only an online payment draft can be closed';
  end if;
  if upper(coalesce(v_order.payment_status, '')) = 'PAID' then
    raise exception 'A paid order cannot be closed as an unpaid payment attempt';
  end if;
  if v_order.status = 'CANCELLED' then
    return jsonb_build_object('order_number', v_order.order_number, 'status', v_order.status);
  end if;
  if v_order.status <> 'NEW' then
    raise exception 'Only a new unpaid online order can be closed';
  end if;

  update public.orders
     set status = 'CANCELLED'
   where id = v_order.id
   returning * into v_order;
  v_cancelled_at := now();

  update public.order_status_history h
     set note = 'Online payment cancelled before capture'
   where h.order_id = v_order.id
     and h.to_status = 'CANCELLED'
     and h.changed_by = v_user_id
     and h.note = 'Order status updated';

  return jsonb_build_object(
    'order_number', v_order.order_number,
    'status', v_order.status,
    'cancelled_at', v_cancelled_at
  );
end;
$$;
revoke all on function public.cancel_unpaid_online_order(text) from public, anon, authenticated;
grant execute on function public.cancel_unpaid_online_order(text) to authenticated;

create or replace function public.request_account_deletion(
  p_reason text default null,
  p_feedback text default null
)
returns table(scheduled_for timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 80), '');
  v_feedback text := nullif(left(btrim(coalesce(p_feedback, '')), 300), '');
  v_scheduled_for timestamptz := now() + interval '7 days';
begin
  if v_user_id is null then raise exception 'Sign in to request account deletion'; end if;
  perform public.require_rate_limit(
    'rpc:account_deletion',
    v_user_id::text,
    10,
    3600,
    'Too many account deletion updates. Please try again later.'
  );
  insert into public.account_deletion_requests (user_id, status, requested_at, scheduled_for, cancelled_at, reason, feedback, updated_at)
  values (v_user_id, 'scheduled', now(), v_scheduled_for, null, v_reason, v_feedback, now())
  on conflict (user_id) do update set
    status = 'scheduled',
    requested_at = now(),
    scheduled_for = excluded.scheduled_for,
    cancelled_at = null,
    reason = excluded.reason,
    feedback = excluded.feedback,
    updated_at = now();
  return query select v_scheduled_for;
end;
$$;
revoke all on function public.request_account_deletion(text, text) from public, anon, authenticated;
grant execute on function public.request_account_deletion(text, text) to authenticated;

create or replace function public.cancel_account_deletion()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'Sign in to cancel account deletion'; end if;
  perform public.require_rate_limit(
    'rpc:account_deletion',
    v_user_id::text,
    10,
    3600,
    'Too many account deletion updates. Please try again later.'
  );
  update public.account_deletion_requests
     set status = 'cancelled', cancelled_at = now(), updated_at = now()
   where user_id = v_user_id and status = 'scheduled';
  return found;
end;
$$;
revoke all on function public.cancel_account_deletion() from public, anon, authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;

create or replace function public.create_store_pickup_order_v3(
  p_items jsonb,
  p_customer_name text,
  p_customer_phone text,
  p_vehicle_type text,
  p_vehicle_company text,
  p_vehicle_model text,
  p_vehicle_image_url text default null,
  p_note text default null,
  p_payment_method text default 'PAY_AT_STORE',
  p_coupon_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_result jsonb;
  v_order_id uuid;
  v_vehicle_type text := nullif(left(trim(coalesce(p_vehicle_type, '')), 40), '');
  v_vehicle_company text := nullif(left(trim(coalesce(p_vehicle_company, '')), 80), '');
  v_vehicle_image_url text := nullif(left(trim(coalesce(p_vehicle_image_url, '')), 2048), '');
begin
  if v_user_id is null then
    raise exception 'Authentication is required to place an order';
  end if;
  if length(trim(coalesce(p_vehicle_type, ''))) > 40 then
    raise exception 'Vehicle type is too long';
  end if;
  if length(trim(coalesce(p_vehicle_company, ''))) > 80 then
    raise exception 'Vehicle company is too long';
  end if;
  if length(trim(coalesce(p_vehicle_image_url, ''))) > 2048 then
    raise exception 'Vehicle image URL is too long';
  end if;
  if v_vehicle_image_url is not null
     and v_vehicle_image_url !~* '^https://[^\s<>"'']+$'
     and v_vehicle_image_url !~ '^/[^/][^\s<>"'']*$' then
    raise exception 'Vehicle image URL must be an HTTPS or relative application path';
  end if;

  v_result := public.create_store_pickup_order_v2(
    p_items,
    p_customer_name,
    p_customer_phone,
    p_vehicle_model,
    p_note,
    p_payment_method,
    p_coupon_code
  );
  v_order_id := (v_result->>'id')::uuid;

  update public.orders
     set vehicle_type = v_vehicle_type,
         vehicle_company = v_vehicle_company,
         vehicle_image_url = v_vehicle_image_url
   where id = v_order_id;

  return v_result;
end;
$$;
revoke all on function public.create_store_pickup_order_v3(jsonb, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_store_pickup_order_v3(jsonb, text, text, text, text, text, text, text, text, text) to authenticated;
