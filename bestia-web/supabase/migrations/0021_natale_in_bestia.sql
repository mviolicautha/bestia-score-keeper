-- Bestia v2 — "Natale in Bestia": il pulsante per pubblicare a mano il wrapped della stagione.
-- Da eseguire nel SQL Editor di Supabase DOPO 0020_regalo_natale.sql (vedi SUPABASE.md).
--
-- Il wrapped esce da solo il 26 dicembre 2026 alle 20 (l'ora sta nell'app). Con questo file il suo
-- custode, l'account «vio», può farlo uscire prima dalla pagina Profilo. Tutti possono leggere se è
-- uscito; solo il custode può pubblicarlo, e non si torna indietro.
--
-- Se l'username «vio» non esiste il file si ferma con un errore e non cambia niente. Si può rieseguire.

begin;

create table if not exists public.releases (
  id text primary key,
  keeper uuid references auth.users on delete set null,
  published_at timestamptz
);
alter table public.releases enable row level security;
revoke all on public.releases from public, anon, authenticated;
grant select (id, published_at) on public.releases to authenticated;
drop policy if exists "tutti vedono le uscite" on public.releases;
create policy "tutti vedono le uscite" on public.releases for select to authenticated using (true);

do $$
declare
  v_keeper uuid;
begin
  select id into v_keeper from public.profiles where username = 'vio';
  if v_keeper is null then
    raise exception 'Nessun account con username "vio": nessuno potrebbe pubblicare il wrapped.';
  end if;
  insert into public.releases (id, keeper) values ('natale-in-bestia-2026', v_keeper)
  on conflict (id) do update set keeper = excluded.keeper;
end $$;

-- Tocca a me pubblicarla? (solo il custode, finché non è uscita)
create or replace function public.can_publish_release(p_id text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.releases r where r.id = p_id and r.keeper = auth.uid() and r.published_at is null);
$$;

create or replace function public.publish_release(p_id text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.releases set published_at = now()
  where id = p_id and keeper = auth.uid() and published_at is null;
  if not found then raise exception 'not_keeper'; end if;
end $$;

revoke all on function public.can_publish_release(text) from public, anon;
revoke all on function public.publish_release(text) from public, anon;
grant execute on function public.can_publish_release(text) to authenticated;
grant execute on function public.publish_release(text) to authenticated;

commit;
