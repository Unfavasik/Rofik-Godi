-- Make foam/thickness optional without replacing newer deployed order security checks.
-- The client submits only a label; the deployed RPC resolves the surcharge from
-- the locked public.products catalog row and computes the final unit price.
do $migration$
declare
  v_definition text;
  v_old text := $old$
    v_thickness_label := nullif(left(trim(coalesce(v_item->>'thickness_label', '')), 80), '');
    if v_thickness_label is null then
      select left(coalesce(opt.value->>'label', 'Standard'), 80) into v_thickness_label from jsonb_array_elements(case when jsonb_typeof(v_product.thickness_options) = 'array' then v_product.thickness_options else '[]'::jsonb end) as opt(value) limit 1;
      v_thickness_label := coalesce(v_thickness_label, 'Standard');
    end if;
    v_thickness_option := null;
    select opt.value into v_thickness_option from jsonb_array_elements(case when jsonb_typeof(v_product.thickness_options) = 'array' then v_product.thickness_options else '[]'::jsonb end) as opt(value) where lower(trim(coalesce(opt.value->>'label', ''))) = lower(v_thickness_label) limit 1;
    if v_thickness_option is null and (v_thickness_label <> 'Standard' or jsonb_array_length(case when jsonb_typeof(v_product.thickness_options) = 'array' then v_product.thickness_options else '[]'::jsonb end) > 0) then raise exception 'A selected product option is no longer available'; end if;
$old$;
  v_new text := $new$
    -- An omitted label means the optional foam add-on was left unchecked.
    -- A supplied label is resolved only against the locked server catalog row.
    v_thickness_label := nullif(left(trim(coalesce(v_item->>'thickness_label', '')), 80), '');
    v_thickness_option := null;
    if v_thickness_label is not null then
      select opt.value into v_thickness_option from jsonb_array_elements(case when jsonb_typeof(v_product.thickness_options) = 'array' then v_product.thickness_options else '[]'::jsonb end) as opt(value) where lower(trim(coalesce(opt.value->>'label', ''))) = lower(v_thickness_label) limit 1;
      if v_thickness_option is null then raise exception 'A selected product option is no longer available'; end if;
    end if;
$new$;
begin
  select pg_get_functiondef('public.create_store_pickup_order_v2(jsonb, text, text, text, text, text, text)'::regprocedure) into v_definition;
  if position(v_old in v_definition) = 0 then
    raise exception 'Expected deployed thickness resolution block was not found; migration aborted';
  end if;
  execute replace(v_definition, v_old, v_new);
end;
$migration$;

revoke all on function public.create_store_pickup_order_v2(jsonb, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_store_pickup_order_v2(jsonb, text, text, text, text, text, text) to authenticated;
