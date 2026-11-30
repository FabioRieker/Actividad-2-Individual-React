-- Historial persistente y notas de inspección.
--
-- Cada cambio de estado se registra insertando una fila en package_activity; un
-- trigger aplica el cambio al paquete en la misma transacción y rechaza el
-- registro si el paquete ya no está en el estado de origen (otra tablet lo cambió).
-- Deshacer = borrar esa fila: otro trigger devuelve el paquete al estado anterior.
-- El estado del paquete ya no se puede modificar directamente desde la app.

-- 1. El estado solo cambia a través del historial
drop trigger if exists packages_status_audit on public.packages;
drop function if exists public.log_package_status_change();
revoke update (status) on public.packages from anon, authenticated;

alter table public.package_activity
  add constraint package_activity_from_status_check check (from_status in ('IN_TRANSIT','INSPECTED','REJECTED')),
  add constraint package_activity_to_status_check check (to_status in ('IN_TRANSIT','INSPECTED','REJECTED')),
  add constraint package_activity_real_change check (from_status <> to_status);
create index package_activity_at_idx on public.package_activity (at);

create or replace function public.apply_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current text;
begin
  select status into v_current from public.packages where id = new.package_id for update;
  if not found then
    raise exception 'package % not found', new.package_id using errcode = 'P0002';
  end if;
  if v_current <> new.from_status then
    raise exception 'status conflict: package is %, not %', v_current, new.from_status using errcode = '40001';
  end if;
  update public.packages set status = new.to_status where id = new.package_id;
  return new;
end;
$$;

create or replace function public.revert_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current text;
begin
  select status into v_current from public.packages where id = old.package_id for update;
  if found then
    if v_current <> old.to_status then
      raise exception 'status conflict: package is %, not %', v_current, old.to_status using errcode = '40001';
    end if;
    update public.packages set status = old.from_status where id = old.package_id;
  end if;
  return old;
end;
$$;

revoke all on function public.apply_status_change() from public, anon, authenticated;
revoke all on function public.revert_status_change() from public, anon, authenticated;

create trigger package_activity_apply
before insert on public.package_activity
for each row execute function public.apply_status_change();

create trigger package_activity_revert
after delete on public.package_activity
for each row execute function public.revert_status_change();

-- La hora del registro la pone el servidor (at default now()), no la tablet
grant insert (id, package_id, from_status, to_status) on public.package_activity to anon, authenticated;
create policy "activity_insert" on public.package_activity for insert to anon, authenticated
  with check (from_status <> to_status);

grant delete on public.package_activity to anon, authenticated;
create policy "activity_undo_recent" on public.package_activity for delete to anon, authenticated
  using (at > now() - interval '24 hours');

-- 2. Notas de inspección (solo alta y lectura)
create table public.package_notes (
  id uuid primary key default gen_random_uuid(),
  package_id uuid not null references public.packages(id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 500),
  at timestamptz not null default now()
);
create index package_notes_package_id_idx on public.package_notes (package_id);

alter table public.package_notes enable row level security;
create policy "notes_read" on public.package_notes for select to anon, authenticated using (true);
grant insert (id, package_id, text) on public.package_notes to anon, authenticated;
create policy "notes_insert" on public.package_notes for insert to anon, authenticated
  with check (char_length(btrim(text)) > 0);
revoke update, delete on public.package_notes from anon, authenticated;
