-- Alta de envíos y desvío de hub desde la app.
-- El rol anónimo puede insertar paquetes solo en estado IN_TRANSIT y cambiar
-- destination_hub además de status; borrar sigue denegado.

alter table public.packages add constraint packages_destination_hub_len check (char_length(destination_hub) between 2 and 80);

grant insert (id, tracking_code, destination_hub, weight_kg, priority, status, "timestamp") on public.packages to anon, authenticated;
create policy "packages_insert_in_transit" on public.packages for insert to anon, authenticated with check (status = 'IN_TRANSIT');

grant update (destination_hub) on public.packages to anon, authenticated;
