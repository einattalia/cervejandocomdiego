-- Dados do produto unitário, separados dos dados de envio já embalado.
alter table public.beers
  add column if not exists unit_package text check (unit_package in ('can','glass','other')),
  add column if not exists unit_weight_g integer check (unit_weight_g between 1 and 30000),
  add column if not exists unit_length_cm numeric(5,2) check (unit_length_cm > 0 and unit_length_cm <= 200),
  add column if not exists unit_width_cm numeric(5,2) check (unit_width_cm > 0 and unit_width_cm <= 200),
  add column if not exists unit_height_cm numeric(5,2) check (unit_height_cm > 0 and unit_height_cm <= 200);
