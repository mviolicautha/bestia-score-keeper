-- Bestia v2 — regalo per l'arrivo degli scambi, e scambi più economici.
-- Da eseguire nel SQL Editor di Supabase DOPO 0016_scambi.sql (vedi SUPABASE.md).
--
-- Fino a 0015 i doppioni diventavano subito gettoni, quindi chi giocava da prima non ne ha
-- potuti tenere per gli scambi. Per farci perdonare, chi ha già un account trova al prossimo
-- accesso un popup che spiega gli scambi e gli fa riscattare una bustina d'oro più 60 gettoni per il
-- primo annuncio (una sola volta).
-- I regali stanno in public.gifts: lo riceve chi aveva l'account prima che il regalo nascesse.
-- Il testo del popup è nell'app (src/lib/gifts.ts), legato all'id del regalo.
--
-- Un annuncio di scambio ora costa 60 gettoni invece di 100.
-- Il prezzo deve restare allineato con src/lib/avatar/trades.ts (i test lo controllano).

create table if not exists public.gifts (
  id text primary key,
  pack text check (pack in ('classica', 'oro')),
  coins int not null default 0 check (coins >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.gift_claims (
  profile_id uuid not null references auth.users on delete cascade,
  gift_id text not null references public.gifts on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (profile_id, gift_id)
);

alter table public.gifts enable row level security;
alter table public.gift_claims enable row level security;
revoke all on public.gifts from authenticated, anon;
revoke all on public.gift_claims from authenticated, anon;

insert into public.gifts (id, pack, coins) values ('scambi-2026-12', 'oro', 60) on conflict (id) do nothing;

-- I regali che mi spettano e non ho ancora riscattato.
create or replace function public.my_gifts()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(g.id order by g.created_at), '[]'::jsonb)
  from public.gifts g
  join auth.users u on u.id = auth.uid()
  where u.created_at < g.created_at
    and not exists (select 1 from public.gift_claims c where c.profile_id = auth.uid() and c.gift_id = g.id);
$$;

-- Come in 0016, più i regali da riscattare.
create or replace function public.my_collection()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_rewards jsonb;
  w public.wallets;
begin
  perform public.require_account();
  perform public.ensure_wallet();
  v_rewards := public.claim_game_rewards();
  select * into w from public.wallets where profile_id = auth.uid();
  return jsonb_build_object(
    'coins', w.coins,
    'welcome', not w.welcome_opened,
    'daily', w.last_daily is distinct from public.rome_today(),
    'items', coalesce((select jsonb_agg(item_id order by obtained_at) from public.owned_items where profile_id = auth.uid()), '[]'::jsonb),
    'rewards', v_rewards,
    'packs', jsonb_build_object('classica', w.pack_classica, 'oro', w.pack_oro),
    'goals_ready', public.goals_ready(),
    'advent_ready', public.advent_ready(),
    'duplicates', public.my_duplicates(),
    'trades_news', public.trades_news(),
    'gifts', public.my_gifts()
  );
end $$;

-- Riscatta un regalo: i gettoni arrivano subito, la bustina finisce tra quelle vinte.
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
  if not found or not exists (select 1 from auth.users where id = auth.uid() and created_at < g.created_at) then
    raise exception 'no_gift';
  end if;
  perform 1 from public.wallets where profile_id = auth.uid() for update;
  insert into public.gift_claims (profile_id, gift_id) values (auth.uid(), g.id) on conflict do nothing;
  if not found then raise exception 'gift_claimed'; end if;
  update public.wallets set
    coins = coins + g.coins,
    pack_classica = pack_classica + case when g.pack = 'classica' then 1 else 0 end,
    pack_oro = pack_oro + case when g.pack = 'oro' then 1 else 0 end
  where profile_id = auth.uid()
  returning * into w;
  return jsonb_build_object('coins', w.coins, 'packs', jsonb_build_object('classica', w.pack_classica, 'oro', w.pack_oro));
end $$;

-- Nuovo annuncio: cerco p_wanted, offro i doppioni p_dups (da 1 a 3, pezzi diversi). 60 gettoni.
create or replace function public.create_trade_offer(p_group uuid, p_wanted text, p_dups bigint[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  w public.wallets;
  v_ids bigint[] := coalesce(p_dups, '{}');
  v_found int;
  v_items int;
  v_offer bigint;
begin
  perform public.require_account();
  perform public.ensure_wallet();
  if not public.is_group_member(p_group) then raise exception 'not_member'; end if;
  if not exists (select 1 from public.avatar_items where id = p_wanted) then raise exception 'invalid_item'; end if;
  if exists (select 1 from public.owned_items where profile_id = auth.uid() and item_id = p_wanted) then raise exception 'already_owned'; end if;
  if cardinality(v_ids) not between 1 and 3 then raise exception 'bad_options'; end if;

  select * into w from public.wallets where profile_id = auth.uid() for update;
  if (select count(*) from public.trade_offers where profile_id = auth.uid() and status = 'open') >= 3 then
    raise exception 'too_many_offers';
  end if;
  if w.coins < 60 then raise exception 'not_enough_coins'; end if;

  -- i doppioni devono essere miei, liberi e di pezzi diversi
  select count(*), count(distinct item_id) into v_found, v_items
  from public.stored_duplicates
  where id = any (v_ids) and profile_id = auth.uid() and offer_id is null;
  if v_found <> cardinality(v_ids) or v_items <> v_found then raise exception 'bad_options'; end if;

  update public.wallets set coins = coins - 60 where profile_id = auth.uid() returning * into w;
  insert into public.trade_offers (group_id, profile_id, wanted_item) values (p_group, auth.uid(), p_wanted) returning id into v_offer;
  update public.stored_duplicates set offer_id = v_offer where id = any (v_ids);
  return jsonb_build_object('id', v_offer, 'coins', w.coins);
end $$;

revoke all on function public.my_gifts() from public, anon, authenticated;
revoke all on function public.my_collection() from public, anon;
revoke all on function public.claim_gift(text) from public, anon;
revoke all on function public.create_trade_offer(uuid, text, bigint[]) from public, anon;
grant execute on function public.my_collection() to authenticated;
grant execute on function public.claim_gift(text) to authenticated;
grant execute on function public.create_trade_offer(uuid, text, bigint[]) to authenticated;
