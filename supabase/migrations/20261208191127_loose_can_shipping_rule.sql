alter table public.site_settings
  add column loose_can_weight_g integer not null default 490 check (loose_can_weight_g between 1 and 5000),
  add column loose_box_weight_g integer not null default 620 check (loose_box_weight_g between 1 and 5000),
  add column loose_box_length numeric(6,2) not null default 26.5 check (loose_box_length > 0 and loose_box_length <= 100),
  add column loose_box_width numeric(6,2) not null default 20 check (loose_box_width > 0 and loose_box_width <= 100),
  add column loose_box_height numeric(6,2) not null default 15.7 check (loose_box_height > 0 and loose_box_height <= 100),
  add column loose_box_capacity integer not null default 12 check (loose_box_capacity between 1 and 12);
