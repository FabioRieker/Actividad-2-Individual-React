-- Esquema de LogiTrack Express en Supabase (PostgreSQL).
-- Lectura pública; el rol anónimo solo puede cambiar la columna status.
-- Cada cambio de estado queda registrado en package_activity mediante un trigger.

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null unique check (tracking_code ~ '^LTK-[0-9]{4}-ES$'),
  destination_hub text not null,
  weight_kg numeric(8,2) not null check (weight_kg > 0),
  priority text not null check (priority in ('CRITICAL','STANDARD','LOW')),
  status text not null default 'IN_TRANSIT' check (status in ('IN_TRANSIT','INSPECTED','REJECTED')),
  "timestamp" timestamptz not null default now()
);

create table public.package_activity (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.packages(id) on delete cascade,
  from_status text not null,
  to_status text not null,
  at timestamptz not null default now()
);
create index package_activity_package_id_idx on public.package_activity(package_id);

alter table public.packages enable row level security;
alter table public.package_activity enable row level security;

create policy "packages_read" on public.packages for select to anon, authenticated using (true);
create policy "activity_read" on public.package_activity for select to anon, authenticated using (true);

revoke insert, update, delete on public.packages from anon, authenticated;
revoke insert, update, delete on public.package_activity from anon, authenticated;

-- Permiso de columna: solo status es editable; el CHECK valida el valor
grant update (status) on public.packages to anon, authenticated;
create policy "packages_update_status" on public.packages for update to anon, authenticated using (true) with check (true);

create or replace function public.log_package_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    insert into public.package_activity(package_id, from_status, to_status) values (new.id, old.status, new.status);
  end if;
  return new;
end;
$$;
revoke all on function public.log_package_status_change() from public, anon, authenticated;

create trigger packages_status_audit
after update of status on public.packages
for each row execute function public.log_package_status_change();
