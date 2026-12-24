-- Consolidated defensive security hardening from Phase 1/2 audit.
-- Preserves existing RPC signatures and application behavior while fixing:
--   - F-01: Aggregated per-product stock validation (prevents duplicate-line bypass)
--   - F-02: Restored resolved-ticket lock in customer support RPCs (keeping rate limits)
--   - F-07/F-08: Clean full create_store_pickup_order_v2 combining optional foam pricing,
--                colour-level stitchPatterns allowlist, rate limits, and stock checks
--   - F-09: Restricted allowed_mime_types on public app-releases bucket (blocks SVG/HTML)
--   - F-10: Length bounds and rate limiting on claim_push_device
--   - F-11: Server-side foam/embroidery pricing in _coupon_quote_for_customer + FIRST_ORDER hardening
--   - F-16: Split storefront_categories / vehicle_models read policies for anon vs authenticated
--   - F-17: Column-level UPDATE grant and immutable-field guard on price_drop_alerts
--   - F-18: Added pg_temp to search_path on 4 SECURITY DEFINER functions
--   - F-22: Vault-configurable webhook URL & fail-closed missing secret in trg_admin_event_push
--   - F-24: Ensure RLS enabled on admin_push_tokens if present

-- 1. Ensure RLS is enabled on external/pre-existing server-only tables if present.
do $$
begin
  if to_regclass('public.admin_push_tokens') is not null then
    execute 'alter table public.admin_push_tokens enable row level security';
  end if;
end;
$$;

-- 2. Split anon/authenticated read policies so anon never evaluates public.is_admin() (F-16).
do $$
begin
  if to_regclass('public.storefront_categories') is not null then
    drop policy if exists storefront_categories_public_read on public.storefront_categories;
    drop policy if exists storefront_categories_anon_read on public.storefront_categories;
    drop policy if exists storefront_categories_authenticated_read on public.storefront_categories;
    create policy storefront_categories_anon_read
      on public.storefront_categories
      for select to anon
      using (is_active = true);
    create policy storefront_categories_authenticated_read
      on public.storefront_categories
      for select to authenticated
      using (is_active = true or public.is_admin());
  end if;

  if to_regclass('public.vehicle_models') is not null then
    drop policy if exists vehicle_models_public_read on public.vehicle_models;
    drop policy if exists vehicle_models_anon_read on public.vehicle_models;
    drop policy if exists vehicle_models_authenticated_read on public.vehicle_models;
    create policy vehicle_models_anon_read
      on public.vehicle_models
      for select to anon
      using (is_active = true);
    create policy vehicle_models_authenticated_read
      on public.vehicle_models
      for select to authenticated
      using (is_active = true or public.is_admin());
  end if;
end;
$$;

-- 3. Restrict public app-releases bucket MIME types (blocks SVG/HTML/JS while preserving APK + onboarding images) (F-09).
update storage.buckets
   set allowed_mime_types = array[
         'application/vnd.android.package-archive',
         'image/jpeg',
         'image/png',
         'image/webp'
       ]::text[]
 where id = 'app-releases';

-- 4. Lock search_path with pg_temp on SECURITY DEFINER functions missing it (F-18).
do $$
begin
  if to_regprocedure('public.admin_customer_summary()') is not null then
    execute 'alter function public.admin_customer_summary() set search_path = public, pg_temp';
  end if;
  if to_regprocedure('public.handle_new_user()') is not null then
    execute 'alter function public.handle_new_user() set search_path = public, pg_temp';
  end if;
  if to_regprocedure('public.reorder_products(uuid[])') is not null then
    execute 'alter function public.reorder_products(uuid[]) set search_path = public, pg_temp';
  end if;
  if to_regprocedure('public.sync_product_gallery(uuid, text[])') is not null then
    execute 'alter function public.sync_product_gallery(uuid, text[]) set search_path = public, pg_temp';
  end if;
end;
$$;

-- 5. Lock immutable columns on price_drop_alerts for authenticated updates (F-17).
create or replace function public.guard_price_drop_alert_write()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_product_price numeric;
  v_product_active boolean;
  v_existing_count integer := 0;
begin
  if new.target_price is null or new.target_price <= 0 then
    raise exception using errcode = '22023', message = 'Target price must be greater than zero.';
  end if;

  if tg_op = 'UPDATE' and coalesce(auth.role(), '') = 'authenticated' then
    if new.user_id is distinct from old.user_id
       or new.product_id is distinct from old.product_id
       or new.initial_price is distinct from old.initial_price
       or new.created_at is distinct from old.created_at then
      raise exception using errcode = '42501', message = 'Only the target price can be updated on an alert.';
    end if;
    if new.triggered_at is distinct from old.triggered_at
       and new.target_price is not distinct from old.target_price then
      raise exception using errcode = '42501', message = 'Alert status cannot be modified directly.';
    end if;
  end if;

  if tg_op = 'INSERT' then
    select count(*)::integer into v_existing_count
      from public.price_drop_alerts a
     where a.user_id = new.user_id
       and a.product_id <> new.product_id;
    if v_existing_count >= 100 then
      raise exception using errcode = 'P0001', message = 'You can track up to 100 price drop alerts at once.';
    end if;
  end if;

  if tg_op = 'INSERT'
     or new.target_price is distinct from old.target_price
     or new.product_id is distinct from old.product_id then
    select p.price, p.is_active
      into v_product_price, v_product_active
      from public.products p
     where p.id = new.product_id;
    if not found or v_product_active is distinct from true then
      raise exception using errcode = 'P0002', message = 'This product is no longer available for price drop alerts.';
    end if;
    if new.target_price >= v_product_price then
      raise exception using errcode = '22023', message = 'Target price must be lower than the current price.';
    end if;
    if tg_op = 'INSERT' then
      new.initial_price := v_product_price;
      new.triggered_at := null;
    end if;
  end if;

  if tg_op = 'UPDATE' and new.target_price is distinct from old.target_price then
    new.triggered_at := null;
    new.updated_at := now();
  end if;

  return new;
end;
$$;
revoke all on function public.guard_price_drop_alert_write() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.price_drop_alerts') is not null then
    revoke update on table public.price_drop_alerts from public, anon, authenticated;
    grant update (target_price) on table public.price_drop_alerts to authenticated;
  end if;
end;
$$;

-- 6. Bound and rate-limit claim_push_device (F-10).
-- Note: Rebinding an FCM token on conflict remains intentional so a single device
-- switching signed-in accounts receives pushes only for the active account.
create or replace function public.claim_push_device(p_token text, p_app_version text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_token text := btrim(coalesce(p_token, ''));
  v_app_version text := nullif(btrim(coalesce(p_app_version, '')), '');
begin
  if v_user_id is null then
    raise exception 'Sign-in required';
  end if;
  if length(v_token) < 20 or length(v_token) > 4096 then
    raise exception 'Invalid device token';
  end if;
  if v_app_version is not null and length(v_app_version) > 40 then
    raise exception 'Invalid app version';
  end if;
  perform public.require_rate_limit(
    'rpc:claim_push_device',
    v_user_id::text,
    30,
    300,
    'Too many device registration attempts. Please try again later.'
  );
  insert into public.push_devices (user_id, token, platform, app_version, updated_at, last_seen_at)
  values (v_user_id, v_token, 'android', v_app_version, now(), now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        app_version = excluded.app_version,
        updated_at = now(),
        last_seen_at = now();
end;
$$;
revoke all on function public.claim_push_device(text, text) from public, anon;
grant execute on function public.claim_push_device(text, text) to authenticated;

-- 7. Restore resolved-ticket customer lock in support RPCs while keeping rate limits (F-02).
create or replace function public.attach_customer_support_request_files(p_request_id uuid, p_attachments jsonb)
returns integer
language plpgsql
security definer
set search_path = public, storage, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_is_admin boolean;
  v_request public.customer_support_requests%rowtype;
  v_new_count integer;
  v_existing_count integer;
begin
  if v_user is null then raise exception 'Sign in to upload support attachments'; end if;
  v_is_admin := public.is_admin();
  perform public.require_rate_limit(
    'rpc:attach_support_files',
    v_user::text,
    20,
    300,
    'Too many attachment requests. Please wait a few minutes.'
  );
  select * into v_request from public.customer_support_requests where id = p_request_id for update;
  if not found then raise exception 'Support request was not found'; end if;
  if v_request.user_id <> v_user and not v_is_admin then raise exception 'You cannot attach files to this request'; end if;
  if v_request.status = 'resolved' and not v_is_admin then
    raise exception 'This support request is resolved and cannot receive more customer files';
  end if;
  v_new_count := public.validate_support_attachment_list(p_request_id, p_attachments, v_user);
  select coalesce(sum(jsonb_array_length(attachments)), 0)::integer into v_existing_count
    from public.customer_support_messages where request_id = p_request_id;
  if v_existing_count + v_new_count > 3 then raise exception 'A support request can have at most 3 attachments'; end if;
  update public.customer_support_messages
     set attachments = attachments || p_attachments
   where request_id = p_request_id and is_initial;
  if not found then raise exception 'Initial support message was not found'; end if;
  update public.customer_support_requests set last_message_at = now(), updated_at = now() where id = p_request_id;
  return v_new_count;
end;
$$;
revoke all on function public.attach_customer_support_request_files(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.attach_customer_support_request_files(uuid, jsonb) to authenticated;

create or replace function public.add_customer_support_message(
  p_request_id uuid,
  p_message text,
  p_attachments jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, storage, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_is_admin boolean;
  v_request public.customer_support_requests%rowtype;
  v_message text := nullif(btrim(p_message), '');
  v_attachments jsonb := coalesce(p_attachments, '[]'::jsonb);
  v_existing_count integer;
  v_new_count integer;
  v_message_id uuid;
begin
  if v_user is null then raise exception 'Sign in to reply to a support request'; end if;
  v_is_admin := public.is_admin();
  if not v_is_admin then
    perform public.require_rate_limit(
      'rpc:support_message',
      v_user::text,
      30,
      300,
      'Too many support messages sent. Please wait a moment before replying again.'
    );
  end if;
  select * into v_request from public.customer_support_requests where id = p_request_id for update;
  if not found then raise exception 'Support request was not found'; end if;
  if v_request.user_id <> v_user and not v_is_admin then raise exception 'You cannot reply to this support request'; end if;
  if v_request.status = 'resolved' and not v_is_admin then
    raise exception 'This support request is resolved and cannot receive customer replies';
  end if;
  if v_message is not null and char_length(v_message) > 2000 then raise exception 'Reply must be no more than 2,000 characters'; end if;
  if jsonb_typeof(v_attachments) <> 'array' then raise exception 'Attachments must be a list'; end if;
  v_new_count := public.validate_support_attachment_list(p_request_id, v_attachments, v_user);
  if v_message is null and v_new_count = 0 then raise exception 'Enter a reply or attach a file'; end if;
  select coalesce(sum(jsonb_array_length(attachments)), 0)::integer into v_existing_count
    from public.customer_support_messages where request_id = p_request_id;
  if v_existing_count + v_new_count > 3 then raise exception 'A support request can have at most 3 attachments'; end if;
  insert into public.customer_support_messages(request_id, sender_user_id, sender_role, message, attachments)
  values (p_request_id, v_user, case when v_is_admin then 'admin' else 'customer' end, v_message, v_attachments)
  returning id into v_message_id;
  return v_message_id;
end;
$$;
revoke all on function public.add_customer_support_message(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.add_customer_support_message(uuid, text, jsonb) to authenticated;

-- 8. Aggregate stock check per (order_id, product_id) in guard_order_item_stock (F-01).
create or replace function public.guard_order_item_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_product public.products%rowtype;
  v_existing_qty integer := 0;
begin
  if new.product_id is null then
    return new;
  end if;
  select * into v_product from public.products where id = new.product_id for update;
  if not found or v_product.stock_quantity is null then
    return new;
  end if;
  if v_product.stock_quantity <= 0 then
    raise exception '% is sold out', v_product.name;
  end if;
  select coalesce(sum(oi.quantity), 0)::integer into v_existing_qty
    from public.order_items oi
   where oi.order_id = new.order_id
     and oi.product_id = new.product_id;
  if v_product.stock_quantity < (v_existing_qty + new.quantity) then
    raise exception 'Only % left in stock for %', v_product.stock_quantity, v_product.name;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_order_item_stock() from public, anon, authenticated;

-- 9. Align coupon quote pricing with optional foam/embroidery add-ons and harden FIRST_ORDER (F-11).
create or replace function public._coupon_quote_for_customer(
  p_code text,
  p_items jsonb,
  p_user_id uuid,
  p_lock_coupon boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_code text := upper(regexp_replace(btrim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_coupon public.coupons%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_product_id uuid;
  v_quantity integer;
  v_thickness_label text;
  v_thickness_option jsonb;
  v_extra_price integer;
  v_embroidery_text text;
  v_unit_price numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_eligible_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_has_any_active_order boolean := false;
  v_has_qualifying_order boolean := false;
  v_customer_uses integer := 0;
  v_applies boolean;
begin
  if p_user_id is null or auth.uid() is distinct from p_user_id then
    return jsonb_build_object('valid', false, 'message', 'Sign in to apply a coupon.');
  end if;
  if v_code !~ '^[A-Z0-9_-]{3,40}$' then
    return jsonb_build_object('valid', false, 'message', 'Enter a valid coupon code.');
  end if;
  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) not between 1 and 50 then
    return jsonb_build_object('valid', false, 'message', 'Your cart could not be validated.');
  end if;

  if p_lock_coupon then
    select * into v_coupon from public.coupons c where upper(c.code) = v_code for update;
  else
    select * into v_coupon from public.coupons c where upper(c.code) = v_code;
  end if;
  if not found then
    return jsonb_build_object('valid', false, 'message', 'Coupon is invalid or expired.');
  end if;
  if not v_coupon.is_enabled then
    return jsonb_build_object('valid', false, 'message', 'Coupon is invalid or expired.');
  end if;
  if now() < v_coupon.starts_at then
    return jsonb_build_object('valid', false, 'message', 'This coupon is not active yet.');
  end if;
  if now() > v_coupon.expires_at then
    return jsonb_build_object('valid', false, 'message', 'Coupon is invalid or expired.');
  end if;
  if v_coupon.usage_limit is not null and v_coupon.used_count >= v_coupon.usage_limit then
    return jsonb_build_object('valid', false, 'message', 'This coupon has reached its usage limit.');
  end if;

  for v_item in
    select value from jsonb_array_elements(p_items) as input_items(value)
    order by value->>'product_id'
  loop
    if coalesce(v_item->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
       or coalesce(v_item->>'quantity', '') !~ '^[1-9][0-9]*$' then
      return jsonb_build_object('valid', false, 'message', 'One or more cart items could not be validated.');
    end if;
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity > 99 then
      return jsonb_build_object('valid', false, 'message', 'An item quantity exceeds the allowed limit.');
    end if;
    select * into v_product
      from public.products p
     where p.id = v_product_id and p.is_active = true
       and (p_lock_coupon or p.in_stock = true);
    if not found then
      return jsonb_build_object('valid', false, 'message', 'A selected product is no longer available.');
    end if;

    v_thickness_label := nullif(left(trim(coalesce(v_item->>'thickness_label', v_item->>'selected_thickness', '')), 80), '');
    v_thickness_option := null;
    if v_thickness_label is not null then
      select opt.value into v_thickness_option
        from jsonb_array_elements(
          case when jsonb_typeof(v_product.thickness_options) = 'array' then v_product.thickness_options else '[]'::jsonb end
        ) as opt(value)
       where lower(trim(coalesce(opt.value->>'label', ''))) = lower(v_thickness_label)
       limit 1;
    end if;
    v_extra_price := greatest(
      0,
      round(coalesce(
        nullif(v_thickness_option->>'extraPrice', '')::numeric,
        nullif(v_thickness_option->>'extra_price', '')::numeric,
        0
      ))::integer
    );
    v_embroidery_text := left(trim(coalesce(v_item->>'embroidery_text', v_item->>'custom_embroidery_text', '')), 40);
    v_unit_price := v_product.price + v_extra_price + case when v_embroidery_text <> '' and v_product.is_customizable then 150 else 0 end;

    v_subtotal := v_subtotal + (v_unit_price * v_quantity);
    v_applies := case v_coupon.apply_to
      when 'ALL_PRODUCTS' then true
      when 'SELECTED_PRODUCTS' then exists (
        select 1 from public.coupon_products cp
         where cp.coupon_id = v_coupon.id and cp.product_id = v_product.id
      )
      when 'SELECTED_CATEGORIES' then exists (
        select 1 from public.coupon_categories cc
         where cc.coupon_id = v_coupon.id and cc.category_key = v_product.category_key
      )
      else false
    end;
    if v_applies then
      v_eligible_subtotal := v_eligible_subtotal + (v_unit_price * v_quantity);
    end if;
  end loop;

  if v_subtotal < v_coupon.minimum_order_value then
    return jsonb_build_object(
      'valid', false,
      'message', 'Add ₹' || ceil(v_coupon.minimum_order_value - v_subtotal)::text || ' more to use this coupon.',
      'subtotal', v_subtotal
    );
  end if;
  if v_eligible_subtotal <= 0 then
    return jsonb_build_object('valid', false, 'message', 'This coupon does not apply to items in your cart.');
  end if;

  select exists (
    select 1 from public.orders o
     where o.user_id = p_user_id
       and o.status <> 'CANCELLED'
  ) into v_has_any_active_order;
  select exists (
    select 1 from public.orders o
     where o.user_id = p_user_id
       and o.status <> 'CANCELLED'
       and (o.status in ('PICKED_UP', 'COMPLETED') or upper(coalesce(o.payment_status, '')) = 'PAID')
  ) into v_has_qualifying_order;
  if v_coupon.eligibility = 'FIRST_ORDER' and v_has_any_active_order then
    return jsonb_build_object('valid', false, 'message', 'This coupon is for first orders only.');
  end if;
  if v_coupon.eligibility = 'EXISTING_CUSTOMERS' and not v_has_qualifying_order then
    return jsonb_build_object('valid', false, 'message', 'This coupon is for existing customers.');
  end if;

  select count(*)::integer into v_customer_uses
    from public.coupon_usages cu
   where cu.coupon_id = v_coupon.id and cu.customer_id = p_user_id;
  if v_coupon.per_customer_limit is not null and v_customer_uses >= v_coupon.per_customer_limit then
    return jsonb_build_object('valid', false, 'message', 'You have reached this coupon’s per-customer limit.');
  end if;

  if v_coupon.discount_type = 'PERCENTAGE' then
    v_discount := round(v_eligible_subtotal * v_coupon.discount_value / 100);
  else
    v_discount := least(v_eligible_subtotal, v_coupon.discount_value);
  end if;
  if v_coupon.max_discount is not null then
    v_discount := least(v_discount, v_coupon.max_discount);
  end if;
  v_discount := greatest(0, least(v_eligible_subtotal, v_discount));
  if v_discount <= 0 then
    return jsonb_build_object('valid', false, 'message', 'This coupon does not apply to items in your cart.');
  end if;

  return jsonb_build_object(
    'valid', true,
    'code', v_coupon.code,
    'subtotal', v_subtotal,
    'eligible_subtotal', v_eligible_subtotal,
    'discount', v_discount,
    'discount_amount', v_discount,
    'final_total', greatest(0, v_subtotal - v_discount),
    'customer_uses', v_customer_uses,
    'message', 'Coupon applied successfully.'
  );
end;
$$;
revoke all on function public._coupon_quote_for_customer(text, jsonb, uuid, boolean) from public, anon, authenticated;

-- 10. Full hardened create_store_pickup_order_v2 (F-01, F-07, F-08).
-- Combines: rate limiting, optional foam pricing, colour-level stitch allowlist,
-- and aggregated per-product stock check across duplicate line items.
create or replace function public.create_store_pickup_order_v2(
  p_items jsonb,
  p_customer_name text,
  p_customer_phone text,
  p_vehicle_model text,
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
  v_item jsonb;
  v_product public.products%rowtype;
  v_coupon public.coupons%rowtype;
  v_order public.orders%rowtype;
  v_product_id uuid;
  v_quantity integer;
  v_item_count integer := 0;
  v_subtotal integer := 0;
  v_discount integer := 0;
  v_total integer;
  v_order_number text;
  v_pickup_token text;
  v_payment_method text;
  v_thickness_option jsonb;
  v_thickness_label text;
  v_color jsonb;
  v_stitch text;
  v_embroidery_text text;
  v_item_unit_price integer;
  v_extra_price integer;
  v_canonical_items jsonb := '[]'::jsonb;
  v_product_totals jsonb := '{}'::jsonb;
  v_total_qty_for_product integer;
  v_coupon_quote jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to place an order';
  end if;
  perform public.require_rate_limit(
    'rpc:create_order',
    v_user_id::text,
    10,
    600,
    'Too many order attempts. Please wait a few minutes before trying again.'
  );
  if length(trim(coalesce(p_customer_name, ''))) not between 2 and 120 then
    raise exception 'Enter a valid customer name';
  end if;
  if length(trim(coalesce(p_customer_phone, ''))) not between 5 and 30 then
    raise exception 'Enter a valid contact phone number';
  end if;
  if length(trim(coalesce(p_vehicle_model, ''))) > 120 then
    raise exception 'Vehicle information is too long';
  end if;
  if length(coalesce(p_note, '')) > 500 then
    raise exception 'Order note is too long';
  end if;
  if p_payment_method not in ('PAY_AT_STORE', 'PAY_ONLINE') then
    raise exception 'Unsupported payment method';
  end if;
  v_payment_method := p_payment_method;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Order items must be an array';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'An order must contain between 1 and 50 items';
  end if;

  for v_item in
    select value from jsonb_array_elements(p_items) as input_items(value)
    order by value->>'product_id'
  loop
    v_item_count := v_item_count + 1;
    if coalesce(v_item->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      raise exception 'Invalid product';
    end if;
    if coalesce(v_item->>'quantity', '') !~ '^[1-9][0-9]*$' then
      raise exception 'Invalid item quantity';
    end if;
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity > 99 then
      raise exception 'Item quantity exceeds the allowed limit';
    end if;

    select * into v_product
      from public.products p
      where p.id = v_product_id and p.is_active = true
      for update;
    if not found or not v_product.in_stock then
      raise exception 'A selected product is no longer available';
    end if;

    v_total_qty_for_product := coalesce((v_product_totals->>(v_product.id::text))::integer, 0) + v_quantity;
    if v_product.stock_quantity is not null then
      if v_product.stock_quantity <= 0 then
        raise exception '% is sold out', v_product.name;
      end if;
      if v_product.stock_quantity < v_total_qty_for_product then
        raise exception 'Only % left in stock for %', v_product.stock_quantity, v_product.name;
      end if;
    end if;
    v_product_totals := jsonb_set(v_product_totals, array[v_product.id::text], to_jsonb(v_total_qty_for_product), true);

    -- Optional foam add-on: omitted label leaves surcharge at 0; supplied label
    -- is resolved exclusively against the locked server catalog row.
    v_thickness_label := nullif(left(trim(coalesce(v_item->>'thickness_label', '')), 80), '');
    v_thickness_option := null;
    if v_thickness_label is not null then
      select opt.value into v_thickness_option
        from jsonb_array_elements(
          case when jsonb_typeof(v_product.thickness_options) = 'array' then v_product.thickness_options else '[]'::jsonb end
        ) as opt(value)
       where lower(trim(coalesce(opt.value->>'label', ''))) = lower(v_thickness_label)
       limit 1;
      if v_thickness_option is null then
        raise exception 'A selected product option is no longer available';
      end if;
    end if;
    v_extra_price := greatest(
      0,
      round(coalesce(
        nullif(v_thickness_option->>'extraPrice', '')::numeric,
        nullif(v_thickness_option->>'extra_price', '')::numeric,
        0
      ))::integer
    );

    -- Colour-level stitchPatterns allowlist (falls back to product-level when absent).
    v_stitch := left(trim(coalesce(v_item->>'stitch', '')), 80);
    v_color := null;
    select color.value into v_color
      from jsonb_array_elements(
        case when jsonb_typeof(v_product.colors_json) = 'array' then v_product.colors_json else '[]'::jsonb end
      ) as color(value)
     where lower(trim(coalesce(color.value->>'name', ''))) = lower(trim(coalesce(v_item->>'color', '')))
     limit 1;
    if v_stitch <> '' and (
      (v_color is not null and jsonb_typeof(v_color->'stitchPatterns') = 'array' and not exists (
        select 1 from jsonb_array_elements_text(v_color->'stitchPatterns') as pattern(value) where pattern.value = v_stitch
      ))
      or ((v_color is null or jsonb_typeof(v_color->'stitchPatterns') <> 'array') and not (v_stitch = any(coalesce(v_product.stitch_patterns, '{}'::text[]))))
    ) then
      raise exception 'A selected stitch pattern is no longer available';
    end if;

    v_embroidery_text := left(trim(coalesce(v_item->>'embroidery_text', '')), 41);
    if length(v_embroidery_text) > 40 then
      raise exception 'Embroidery text must be 40 characters or less';
    end if;
    if v_embroidery_text <> '' and not v_product.is_customizable then
      raise exception 'Embroidery is not available for this product';
    end if;
    v_item_unit_price := v_product.price + v_extra_price + case when v_embroidery_text <> '' then 150 else 0 end;
    v_subtotal := v_subtotal + (v_item_unit_price * v_quantity);
    v_canonical_items := v_canonical_items || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id, 'quantity', v_quantity, 'color', left(coalesce(v_item->>'color', ''), 80),
      'selected_thickness', v_thickness_label, 'selected_stitch', v_stitch,
      'custom_embroidery_text', nullif(v_embroidery_text, ''), 'unit_price', v_item_unit_price
    ));
  end loop;

  if p_coupon_code is not null and length(trim(p_coupon_code)) > 0 then
    v_coupon_quote := public._coupon_quote_for_customer(
      p_coupon_code, v_canonical_items, v_user_id, true
    );
    if coalesce((v_coupon_quote->>'valid')::boolean, false) is not true then
      raise exception '%', coalesce(v_coupon_quote->>'message', 'Coupon is invalid or expired');
    end if;
    v_discount := round(coalesce((v_coupon_quote->>'discount')::numeric, 0))::integer;
    if v_discount > 0 then
      select * into v_coupon from public.coupons c
       where upper(c.code) = upper(regexp_replace(btrim(p_coupon_code), '\s+', '', 'g'))
       for update;
      if not found then raise exception 'Coupon is invalid or expired'; end if;
      update public.coupons c set used_count = c.used_count + 1 where c.id = v_coupon.id;
    end if;
  end if;
  v_total := greatest(0, v_subtotal - v_discount);

  loop
    v_order_number := 'RGC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    exit when not exists (select 1 from public.orders o where o.order_number = v_order_number);
  end loop;
  v_pickup_token := upper(encode(extensions.gen_random_bytes(24), 'hex'));

  insert into public.orders (
    order_number, user_id, customer_name, customer_phone, payment_method,
    payment_status, status, subtotal, discount, coupon_code, coupon_id,
    coupon_code_snapshot, discount_amount, vehicle_model,
    fulfillment_method, pickup_store, pickup_note, total
  ) values (
    v_order_number, v_user_id, trim(p_customer_name), trim(p_customer_phone),
    v_payment_method, 'PENDING', 'NEW', v_subtotal, v_discount,
    case when v_discount > 0 then v_coupon.code else null end,
    case when v_discount > 0 then v_coupon.id else null end,
    case when v_discount > 0 then v_coupon.code else null end,
    v_discount,
    nullif(trim(p_vehicle_model), ''), 'STORE_PICKUP', 'ROFIK GODI CENTRE',
    nullif(trim(coalesce(p_note, '')), ''), v_total
  ) returning * into v_order;

  if v_discount > 0 then
    insert into public.coupon_usages (coupon_id, customer_id, order_id, discount_amount)
    values (v_coupon.id, v_user_id, v_order.id, v_discount);
  end if;

  for v_item in select value from jsonb_array_elements(v_canonical_items) as input_items(value)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    select * into v_product from public.products p where p.id = v_product_id;
    v_item_unit_price := (v_item->>'unit_price')::integer;
    insert into public.order_items (
      order_id, product_id, product_name, color, quantity, unit_price,
      selected_thickness, selected_stitch, custom_embroidery_text
    ) values (
      v_order.id, v_product.id, v_product.name, left(coalesce(v_item->>'color', ''), 80), v_quantity, v_item_unit_price,
      nullif(v_item->>'selected_thickness', ''), nullif(v_item->>'selected_stitch', ''), nullif(v_item->>'custom_embroidery_text', '')
    );
  end loop;

  insert into public.pickup_tokens (order_id, token_hash, expires_at)
  values (
    v_order.id,
    encode(extensions.digest(v_pickup_token, 'sha256'), 'hex'),
    now() + interval '30 days'
  );

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'payment_status', v_order.payment_status,
    'subtotal', v_order.subtotal,
    'discount', v_order.discount,
    'total', v_order.total,
    'created_at', v_order.created_at,
    'pickup_token', v_pickup_token
  );
end;
$$;
revoke all on function public.create_store_pickup_order_v2(jsonb, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_store_pickup_order_v2(jsonb, text, text, text, text, text, text) to authenticated;

-- 11. Read admin push URL from Vault if configured and skip sending when secret is absent (F-22).
create or replace function public.trg_admin_event_push()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault, pg_temp
as $$
declare
  v_secret text;
  v_url text;
begin
  if new.actor_user_id is null then
    if new.event_type <> 'review_created' then return new; end if;
  elsif exists (
    select 1 from public.admin_users admins
    where admins.user_id = new.actor_user_id and admins.role = 'admin'
  ) then
    return new;
  end if;

  select decrypted_secret into v_secret
    from vault.decrypted_secrets
   where name = 'push_webhook_secret'
   order by created_at desc
   limit 1;
  if coalesce(btrim(v_secret), '') = '' then
    return new;
  end if;

  select decrypted_secret into v_url
    from vault.decrypted_secrets
   where name = 'admin_push_webhook_url'
   order by created_at desc
   limit 1;
  if coalesce(btrim(v_url), '') = '' then
    v_url := 'https://cyijfvylyhhusackvcuj.supabase.co/functions/v1/send-admin-push';
  end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', v_secret
    ),
    body := jsonb_build_object(
      'id', new.id,
      'event_type', new.event_type,
      'entity_type', new.entity_type,
      'entity_id', new.entity_id,
      'actor_user_id', new.actor_user_id,
      'title', new.title,
      'body', new.body,
      'details', new.details
    )
  );
  return new;
exception when others then
  return new;
end;
$$;
revoke all on function public.trg_admin_event_push() from public, anon, authenticated;
