-- Catálogo de hubs logísticos: la app ya no lleva datos de negocio en el código.
-- Incluye la colocación del rótulo y la curvatura de la ruta para el mapa de la red.

create table public.hubs (
  id text primary key check (id ~ '^[a-z0-9-]{2,30}$'),
  name text not null unique check (char_length(name) between 2 and 80),
  iata text not null check (iata ~ '^[A-Z]{3}$'),
  lon numeric(7,4) not null check (lon between -20 and 10),
  lat numeric(7,4) not null check (lat between 26 and 45),
  is_center boolean not null default false,
  label_dx smallint not null default 12,
  label_dy smallint not null default 4,
  label_anchor text not null default 'start' check (label_anchor in ('start','middle','end')),
  route_bend numeric(4,2) not null default 0
);

-- Un único hub central (origen de todas las rutas)
create unique index hubs_single_center on public.hubs (is_center) where is_center;

alter table public.hubs enable row level security;
create policy "hubs_read" on public.hubs for select to anon, authenticated using (true);
revoke insert, update, delete on public.hubs from anon, authenticated;

insert into public.hubs (id, name, iata, lon, lat, is_center, label_dx, label_dy, label_anchor, route_bend) values
('madrid',    'Madrid - Coslada',       'MAD', -3.56, 40.42, true,  -16, -16, 'end',    0),
('barcelona', 'Barcelona - El Prat',    'BCN',  2.08, 41.30, false,  12, -10, 'start',  24),
('valencia',  'Valencia - Silla',       'VLC', -0.41, 39.36, false,  14,   4, 'start',  16),
('sevilla',   'Sevilla - La Rinconada', 'SVQ', -5.98, 37.49, false, -14,   4, 'end',    -20),
('bilbao',    'Bilbao - Zamudio',       'BIO', -2.86, 43.28, false,   0, -16, 'middle', -18),
('zaragoza',  'Zaragoza - Plaza',       'ZAZ', -0.99, 41.63, false,  14,   4, 'start',  -16),
('malaga',    'Málaga - Guadalhorce',   'AGP', -4.48, 36.68, false,  14,   8, 'start',  18),
('coruna',    'A Coruña - Sabón',       'LCG', -8.49, 43.32, false,   0, -16, 'middle', -22);

-- Integridad: cada paquete apunta a un hub existente
alter table public.packages
  add constraint packages_destination_hub_fkey
  foreign key (destination_hub) references public.hubs(name) on update cascade;
