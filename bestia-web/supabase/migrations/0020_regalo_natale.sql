-- Bestia v2 — il regalo di Natale: 10 bustine d'oro a tutti, sbloccate a mano durante il pranzo.
-- Da eseguire nel SQL Editor di Supabase DOPO 0019_dietro_animati.sql (vedi SUPABASE.md).
--
-- Ai regali di 0017/0018 si aggiungono tre cose:
-- - quantity: quante bustine dà il regalo (finora sempre una);
-- - per tutti (for_everyone): lo riceve chiunque abbia un account, anche chi si iscrive dopo che il
--   regalo è nato (quello degli scambi andava solo a chi c'era già);
-- - chiuso (locked): un regalo chiuso resta nascosto a tutti finché il suo custode (keeper) non lo
--   sblocca con unlock_gift dalla pagina Account. Prima di allora my_gifts non lo manda e claim_gift
--   lo rifiuta, quindi la sorpresa non si scopre prima. Senza custode resta chiuso per sempre.
--
-- Il custode è l'account «vio». Se quell'username non esiste il file si ferma con un errore e non
-- cambia niente. Si può rieseguire.

alter table public.gifts add column if not exists quantity int not null default 1 check (quantity between 1 and 20);
alter table public.gifts add column if not exists for_everyone boolean not null default false;
alter table public.gifts add column if not exists locked boolean not null default false;
alter table public.gifts add column if not exists keeper uuid references auth.users on delete set null;
alter table public.gifts add column if not exists unlocked_at timestamptz;

insert into public.gifts (id, pack, coins, quantity, for_everyone, locked)
values ('natale-2026', 'oro', 0, 10, true, true)
on conflict (id) do nothing;

do $$
declare
  v_keeper uuid;
begin
  select id into v_keeper from public.profiles where username = 'vio';
  if v_keeper is null then
    raise exception 'Nessun account con username "vio": il regalo di Natale resterebbe chiuso per sempre.';
  end if;
  update public.gifts set keeper = v_keeper where id = 'natale-2026';
end $$;

-- Mi spetta? Aperto e (per tutti, o avevo l'account prima che nascesse).
create or replace function public.gift_for_me(g public.gifts)
returns boolean
language sql stable security definer set search_path = public as $$
  select not g.locked
    and (g.for_everyone or exists (select 1 from auth.users u where u.id = auth.uid() and u.created_at < g.created_at));
$$;

-- Come in 0017: i regali che mi spettano e non ho ancora riscattato.
create or replace function public.my_gifts()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(g.id order by g.created_at), '[]'::jsonb)
  from public.gifts g
  where public.gift_for_me(g)
    and not exists (select 1 from public.gift_claims c where c.profile_id = auth.uid() and c.gift_id = g.id);
$$;

-- Come in 0018, con la quantità e i regali per tutti o ancora chiusi.
create or replace function public.claim_gift(p_gift text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  g public.gifts;
  w public.wallets;
begin
  perform public.require_account();
  perform public.ensure_wallet();
  select * into g from public.gifts where id = p_gift;
  if not found or not public.gift_for_me(g) then
    raise exception 'no_gift';
  end if;
  perform 1 from public.wallets where profile_id = auth.uid() for update;
  insert into public.gift_claims (profile_id, gift_id) values (auth.uid(), g.id) on conflict do nothing;
  if not found then raise exception 'gift_claimed'; end if;
  update public.wallets set
    coins = coins + g.coins,
    pack_classica = pack_classica + case when g.pack = 'classica' then g.quantity else 0 end,
    pack_oro = pack_oro + case when g.pack = 'oro' then g.quantity else 0 end
  where profile_id = auth.uid()
  returning * into w;
  return jsonb_build_object('coins', w.coins, 'packs', jsonb_build_object('classica', w.pack_classica, 'oro', w.pack_oro));
end $$;

-- I regali che tocca a me sbloccare (vuoto per tutti tranne il custode).
create or replace function public.my_gift_keys()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(g.id order by g.created_at), '[]'::jsonb)
  from public.gifts g
  where g.keeper = auth.uid() and g.locked;
$$;

-- Il custode apre il regalo: da questo momento arriva a tutti.
create or replace function public.unlock_gift(p_gift text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_account();
  update public.gifts set locked = false, unlocked_at = now()
  where id = p_gift and keeper = auth.uid() and locked;
  if not found then raise exception 'not_keeper'; end if;
end $$;

revoke all on function public.gift_for_me(public.gifts) from public, anon, authenticated;
revoke all on function public.my_gifts() from public, anon;
revoke all on function public.claim_gift(text) from public, anon;
revoke all on function public.my_gift_keys() from public, anon;
revoke all on function public.unlock_gift(text) from public, anon;
grant execute on function public.my_gifts() to authenticated;
grant execute on function public.claim_gift(text) to authenticated;
grant execute on function public.my_gift_keys() to authenticated;
grant execute on function public.unlock_gift(text) to authenticated;
