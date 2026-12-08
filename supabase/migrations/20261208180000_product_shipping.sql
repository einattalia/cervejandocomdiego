alter table public.beers
  add column shipping_package text,
  add column shipping_weight numeric(10,3),
  add column shipping_length numeric(10,2),
  add column shipping_width numeric(10,2),
  add column shipping_height numeric(10,2),
  add constraint beers_shipping_complete check (
    num_nonnulls(shipping_package, shipping_weight, shipping_length, shipping_width, shipping_height) = 0
    or (num_nonnulls(shipping_package, shipping_weight, shipping_length, shipping_width, shipping_height) = 5
      and length(trim(shipping_package)) between 1 and 120 and shipping_weight > 0
      and shipping_length > 0 and shipping_width > 0 and shipping_height > 0)
  );

alter table public.kits
  add column shipping_package text,
  add column shipping_weight numeric(10,3),
  add column shipping_length numeric(10,2),
  add column shipping_width numeric(10,2),
  add column shipping_height numeric(10,2),
  add constraint kits_shipping_complete check (
    num_nonnulls(shipping_package, shipping_weight, shipping_length, shipping_width, shipping_height) = 0
    or (num_nonnulls(shipping_package, shipping_weight, shipping_length, shipping_width, shipping_height) = 5
      and length(trim(shipping_package)) between 1 and 120 and shipping_weight > 0
      and shipping_length > 0 and shipping_width > 0 and shipping_height > 0)
  );
