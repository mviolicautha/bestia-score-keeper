-- Bestia: i doppioni si conservano nell'armadietto (per scambiarli) o si scartano per gettoni.
--
-- Da eseguire nel SQL Editor di Supabase DOPO 0011_calendario.sql (vedi SUPABASE.md), e dopo che il sito
-- pubblicato ha la versione dell'app che conosce i doppioni.
--
-- Prima un doppione uscito da una bustina diventava subito gettoni. Ora finisce nell'armadietto
-- (stored_duplicates, una riga per copia): durante lo sbusto, o quando si vuole dall'armadietto, si
-- può scartare e vale gli stessi gettoni di prima (10 / 25 / 60 / 150 secondo la rarità). Chi non
-- sceglie niente lo tiene.
-- I numeri delle bustine devono restare allineati con src/lib/avatar/packs.ts (i test lo controllano).

-- ---------------------------------------------------------------- tabelle

create table if not exists public.stored_duplicates (
  id bigint generated always as identity primary key,
  profile_id uuid not null references auth.users on delete cascade,
  item_id text not null references public.avatar_items on delete cascade,
  obtained_at timestamptz not null default now()
);
create index if not exists stored_duplicates_profile on public.stored_duplicates (profile_id, item_id);

alter table public.stored_duplicates enable row level security;
drop policy if exists "doppioni: i miei" on public.stored_duplicates;
create policy "doppioni: i miei" on public.stored_duplicates for select to authenticated using (profile_id = auth.uid());
revoke insert, update, delete on public.stored_duplicates from authenticated, anon;

-- ---------------------------------------------------------------- funzioni di servizio

-- Gettoni che vale un doppione scartato.
create or replace function public.duplicate_value(p_rarity text)
returns int
language sql immutable set search_path = public as $$
  select case p_rarity when 'leggendaria' then 150 when 'epica' then 60 when 'rara' then 25 else 10 end;
$$;

-- I miei doppioni, dal più vecchio.
create or replace function public.my_duplicates()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'item', d.item_id) order by d.obtained_at, d.id), '[]'::jsonb)
  from public.stored_duplicates d where d.profile_id = auth.uid();
$$;

-- ---------------------------------------------------------------- funzioni per l'app

-- Come in 0011, più i doppioni nell'armadietto.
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
    'duplicates', public.my_duplicates()
  );
end $$;

-- Come in 0010, ma un pezzo che si ha già finisce nell'armadietto invece di diventare gettoni: la carta
-- porta l'id del doppione ('dup') e quanto vale scartarlo ('value'); 'coins' (gettoni dati subito)
-- resta 0. Rarità: comune 62%, rara 27%, epica 9%, leggendaria 2%.
create or replace function public.open_pack(p_kind text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ranks constant text[] := array['comune', 'rara', 'epica', 'leggendaria'];
  v_size int;
  v_price int;
  v_min text;
  w public.wallets;
  v_roll float;
  v_rarity text;
  v_item text;
  v_owned boolean;
  v_dup bigint;
  v_picked text[] := '{}';
  v_cards jsonb := '[]'::jsonb;
begin
  perform public.require_account();
  perform public.ensure_wallet();
  case p_kind
    when 'benvenuto' then v_size := 4; v_price := 0; v_min := 'rara';
    when 'giornaliera' then v_size := 2; v_price := 0;
    when 'classica' then v_size := 3; v_price := 120;
    when 'oro' then v_size := 5; v_price := 350; v_min := 'epica';
    else raise exception 'invalid_pack';
  end case;

  select * into w from public.wallets where profile_id = auth.uid() for update;
  if p_kind = 'benvenuto' then
    if w.welcome_opened then raise exception 'already_opened'; end if;
    update public.wallets set welcome_opened = true where profile_id = auth.uid();
  elsif p_kind = 'giornaliera' then
    if w.last_daily = public.rome_today() then raise exception 'daily_used'; end if;
    update public.wallets set last_daily = public.rome_today() where profile_id = auth.uid();
  elsif p_kind = 'classica' and w.pack_classica > 0 then
    update public.wallets set pack_classica = pack_classica - 1 where profile_id = auth.uid();
  elsif p_kind = 'oro' and w.pack_oro > 0 then
    update public.wallets set pack_oro = pack_oro - 1 where profile_id = auth.uid();
  else
    if w.coins < v_price then raise exception 'not_enough_coins'; end if;
    update public.wallets set coins = coins - v_price where profile_id = auth.uid();
  end if;

  for i in 1..v_size loop
    v_roll := random() * 100;
    v_rarity := case when v_roll < 2 then 'leggendaria' when v_roll < 11 then 'epica' when v_roll < 38 then 'rara' else 'comune' end;
    -- ultimo pezzo delle bustine con garanzia: si ritira tra le rarità ammesse, con gli stessi pesi
    if i = v_size and v_min is not null and array_position(ranks, v_rarity) < array_position(ranks, v_min) then
      v_roll := random() * (case v_min when 'rara' then 38 else 11 end);
      v_rarity := case when v_roll < 2 then 'leggendaria' when v_roll < 11 then 'epica' else 'rara' end;
    end if;

    select a.id into v_item from public.avatar_items a
      where a.active and a.rarity = v_rarity and not (a.id = any (v_picked))
      order by random() limit 1;
    -- colpo di fortuna: se lo hai già, si pesca ancora una volta
    if v_item is not null and exists (select 1 from public.owned_items where profile_id = auth.uid() and item_id = v_item) then
      select a.id into v_item from public.avatar_items a
        where a.active and a.rarity = v_rarity and not (a.id = any (v_picked))
        order by random() limit 1;
    end if;
    -- rarità esaurita in questa bustina: un pezzo qualsiasi
    if v_item is null then
      select a.id, a.rarity into v_item, v_rarity from public.avatar_items a
        where a.active and not (a.id = any (v_picked))
        order by random() limit 1;
    end if;
    exit when v_item is null;

    v_owned := exists (select 1 from public.owned_items where profile_id = auth.uid() and item_id = v_item);
    v_dup := null;
    if v_owned then
      insert into public.stored_duplicates (profile_id, item_id) values (auth.uid(), v_item) returning id into v_dup;
    else
      insert into public.owned_items (profile_id, item_id) values (auth.uid(), v_item);
    end if;
    v_picked := v_picked || v_item;
    v_cards := v_cards || jsonb_build_object(
      'id', v_item, 'rarity', v_rarity, 'new', not v_owned, 'coins', 0,
      'dup', v_dup, 'value', case when v_owned then public.duplicate_value(v_rarity) else 0 end
    );
  end loop;

  select * into w from public.wallets where profile_id = auth.uid();
  insert into public.pack_openings (profile_id, kind, cards) values (auth.uid(), p_kind, v_cards);
  return jsonb_build_object('cards', v_cards, 'coins', w.coins, 'packs', jsonb_build_object('classica', w.pack_classica, 'oro', w.pack_oro));
end $$;

-- Scarta dei doppioni dell'armadietto: spariscono e diventano gettoni. Gli id non miei (o già
-- scartati) si ignorano. Restituisce i gettoni presi, il nuovo saldo e quanti ne ha scartati.
create or replace function public.discard_duplicates(p_ids bigint[])
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_gain int;
  v_count int;
  v_coins int;
begin
  perform public.require_account();
  perform public.ensure_wallet();
  -- prima il portafoglio, così due scarti insieme non si pestano i piedi
  perform 1 from public.wallets where profile_id = auth.uid() for update;
  with gone as (
    delete from public.stored_duplicates d
    where d.profile_id = auth.uid() and d.id = any (coalesce(p_ids, '{}'))
    returning d.item_id
  )
  select coalesce(sum(public.duplicate_value(a.rarity)), 0), count(*) into v_gain, v_count
  from gone join public.avatar_items a on a.id = gone.item_id;
  update public.wallets set coins = coins + v_gain where profile_id = auth.uid() returning coins into v_coins;
  return jsonb_build_object('gained', v_gain, 'discarded', v_count, 'coins', v_coins);
end $$;

-- ---------------------------------------------------------------- permessi

revoke all on function public.duplicate_value(text) from public, anon;
revoke all on function public.my_duplicates() from public, anon, authenticated;
revoke all on function public.my_collection() from public, anon;
revoke all on function public.open_pack(text) from public, anon;
revoke all on function public.discard_duplicates(bigint[]) from public, anon;
grant execute on function public.duplicate_value(text) to authenticated;
grant execute on function public.my_collection() to authenticated;
grant execute on function public.open_pack(text) to authenticated;
grant execute on function public.discard_duplicates(bigint[]) to authenticated;
