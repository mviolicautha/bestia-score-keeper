-- Bestia: scambi di doppioni dentro la compagnia.
--
-- Da eseguire nel SQL Editor di Supabase DOPO 0015_doppioni.sql (vedi SUPABASE.md).
--
-- Un annuncio (trade_offers) sta in una compagnia e lo vedono tutti i suoi membri. Chi lo crea
-- dice quale pezzo cerca (uno che non ha) e mette da 1 a 3 suoi doppioni tra cui scegliere; costa
-- 100 gettoni, che non tornano indietro. I doppioni offerti restano bloccati (stored_duplicates.offer_id)
-- finché l'annuncio è aperto: non si scartano e non si offrono altrove. Al massimo 3 annunci aperti
-- per persona, in tutto.
-- Chi ha il pezzo cercato come doppione sceglie uno dei doppioni offerti e lo scambio avviene subito,
-- senza un secondo sì di chi ha creato l'annuncio. Si scambiano solo doppioni e non si riceve un
-- pezzo che si ha già. L'annuncio si può annullare quando si vuole: i doppioni tornano liberi.
-- Prezzo e limiti devono restare allineati con src/lib/avatar/trades.ts (i test lo controllano).

-- ---------------------------------------------------------------- tabelle

create table if not exists public.trade_offers (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups on delete cascade,
  profile_id uuid not null references auth.users on delete cascade,
  wanted_item text not null references public.avatar_items on delete cascade,
  status text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  -- a scambio fatto: chi l'ha preso, quale doppione ha scelto e se chi l'ha creato l'ha già visto
  taker_id uuid references auth.users on delete set null,
  given_item text references public.avatar_items on delete set null,
  seen boolean not null default false,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists trade_offers_group on public.trade_offers (group_id, status, created_at desc);
create index if not exists trade_offers_profile on public.trade_offers (profile_id, status);

alter table public.stored_duplicates add column if not exists offer_id bigint references public.trade_offers on delete set null;
create index if not exists stored_duplicates_offer on public.stored_duplicates (offer_id) where offer_id is not null;

-- Si leggono e si scrivono solo con le funzioni qui sotto.
alter table public.trade_offers enable row level security;
revoke all on public.trade_offers from authenticated, anon;

-- ---------------------------------------------------------------- funzioni di servizio

-- Nome e personaggio di un account dentro una compagnia (il nome è quello del membro).
create or replace function public.trade_person(p_group uuid, p_profile uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'name', coalesce(m.name, p.display_name, p.username, '?'),
    'character', coalesce(p.character, m.character)
  )
  from (select 1) x
  left join public.group_members m on m.group_id = p_group and m.profile_id = p_profile
  left join public.profiles p on p.id = p_profile;
$$;

-- Un annuncio come lo mostra l'app.
create or replace function public.trade_json(t public.trade_offers)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', t.id,
    'group_id', t.group_id,
    'group_name', (select name from public.groups where id = t.group_id),
    'mine', t.profile_id = auth.uid(),
    'author', public.trade_person(t.group_id, t.profile_id),
    'wanted', t.wanted_item,
    'options', coalesce((select jsonb_agg(d.item_id order by d.item_id) from public.stored_duplicates d where d.offer_id = t.id), '[]'::jsonb),
    'status', t.status,
    'taker', case when t.taker_id is null then null else public.trade_person(t.group_id, t.taker_id) end,
    'given', t.given_item,
    'created_at', t.created_at,
    'closed_at', t.closed_at
  );
$$;

-- I miei doppioni: come in 0015, più l'annuncio in cui sono bloccati.
create or replace function public.my_duplicates()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'item', d.item_id, 'offer', d.offer_id) order by d.obtained_at, d.id), '[]'::jsonb)
  from public.stored_duplicates d where d.profile_id = auth.uid();
$$;

-- Scambi fatti sui miei annunci che non ho ancora visto.
create or replace function public.trades_news()
returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.trade_offers where profile_id = auth.uid() and status = 'done' and not seen;
$$;

-- ---------------------------------------------------------------- funzioni per l'app

-- Come in 0015, più gli scambi da vedere.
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
    'trades_news', public.trades_news()
  );
end $$;

-- Come in 0015, ma i doppioni bloccati in un annuncio non si scartano.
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
  perform 1 from public.wallets where profile_id = auth.uid() for update;
  with gone as (
    delete from public.stored_duplicates d
    where d.profile_id = auth.uid() and d.id = any (coalesce(p_ids, '{}')) and d.offer_id is null
    returning d.item_id
  )
  select coalesce(sum(public.duplicate_value(a.rarity)), 0), count(*) into v_gain, v_count
  from gone join public.avatar_items a on a.id = gone.item_id;
  update public.wallets set coins = coins + v_gain where profile_id = auth.uid() returning coins into v_coins;
  return jsonb_build_object('gained', v_gain, 'discarded', v_count, 'coins', v_coins);
end $$;

-- La bacheca degli scambi: le mie compagnie, gli annunci aperti (dei membri di quelle compagnie, più
-- i miei ovunque), gli scambi degli ultimi 14 giorni e quelli fatti sui miei annunci da vedere.
create or replace function public.my_trades()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_account();
  return jsonb_build_object(
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) order by g.name)
      from public.groups g where public.is_group_member(g.id)
    ), '[]'::jsonb),
    'open', coalesce((
      select jsonb_agg(public.trade_json(t) order by t.created_at desc)
      from public.trade_offers t
      where t.status = 'open'
        and (t.profile_id = auth.uid()
          or (public.is_group_member(t.group_id)
            and exists (select 1 from public.group_members m where m.group_id = t.group_id and m.profile_id = t.profile_id)))
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(x.j order by x.closed_at desc) from (
        select public.trade_json(t) as j, t.closed_at
        from public.trade_offers t
        where t.status = 'done' and t.closed_at > now() - interval '14 days' and public.is_group_member(t.group_id)
        order by t.closed_at desc limit 20
      ) x
    ), '[]'::jsonb),
    'news', coalesce((
      select jsonb_agg(public.trade_json(t) order by t.closed_at)
      from public.trade_offers t
      where t.profile_id = auth.uid() and t.status = 'done' and not t.seen
    ), '[]'::jsonb)
  );
end $$;

-- Nuovo annuncio: cerco p_wanted, offro i doppioni p_dups (da 1 a 3, pezzi diversi). 100 gettoni.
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
  if w.coins < 100 then raise exception 'not_enough_coins'; end if;

  -- i doppioni devono essere miei, liberi e di pezzi diversi
  select count(*), count(distinct item_id) into v_found, v_items
  from public.stored_duplicates
  where id = any (v_ids) and profile_id = auth.uid() and offer_id is null;
  if v_found <> cardinality(v_ids) or v_items <> v_found then raise exception 'bad_options'; end if;

  update public.wallets set coins = coins - 100 where profile_id = auth.uid() returning * into w;
  insert into public.trade_offers (group_id, profile_id, wanted_item) values (p_group, auth.uid(), p_wanted) returning id into v_offer;
  update public.stored_duplicates set offer_id = v_offer where id = any (v_ids);
  return jsonb_build_object('id', v_offer, 'coins', w.coins);
end $$;

-- Annulla un mio annuncio aperto: i doppioni tornano liberi (i gettoni no).
create or replace function public.cancel_trade_offer(p_offer bigint)
returns void
language plpgsql security definer set search_path = public as $$
declare t public.trade_offers;
begin
  perform public.require_account();
  select * into t from public.trade_offers where id = p_offer and profile_id = auth.uid() for update;
  if t.id is null then raise exception 'offer_not_found'; end if;
  if t.status <> 'open' then raise exception 'offer_closed'; end if;
  update public.trade_offers set status = 'cancelled', closed_at = now() where id = p_offer;
  update public.stored_duplicates set offer_id = null where offer_id = p_offer;
end $$;

-- Accetto un annuncio: do il mio doppione del pezzo cercato e ricevo il doppione offerto p_item.
create or replace function public.accept_trade_offer(p_offer bigint, p_item text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t public.trade_offers;
  v_mine bigint;
  v_theirs bigint;
begin
  perform public.require_account();
  -- prima l'annuncio: due persone che accettano insieme passano una alla volta
  select * into t from public.trade_offers where id = p_offer for update;
  if t.id is null or not public.is_group_member(t.group_id) then raise exception 'offer_not_found'; end if;
  if t.status <> 'open' then raise exception 'offer_closed'; end if;
  if t.profile_id = auth.uid() then raise exception 'own_offer'; end if;
  if not exists (select 1 from public.group_members where group_id = t.group_id and profile_id = t.profile_id) then
    raise exception 'offer_closed';
  end if;

  select id into v_theirs from public.stored_duplicates where offer_id = p_offer and item_id = p_item limit 1 for update;
  if v_theirs is null then raise exception 'bad_option'; end if;
  if exists (select 1 from public.owned_items where profile_id = auth.uid() and item_id = p_item) then raise exception 'already_owned'; end if;

  select id into v_mine from public.stored_duplicates
    where profile_id = auth.uid() and item_id = t.wanted_item and offer_id is null
    order by obtained_at, id limit 1 for update;
  if v_mine is null then raise exception 'no_duplicate'; end if;

  -- il mio doppione va a chi ha creato l'annuncio (nell'album, o tra i doppioni se nel frattempo l'ha trovato)
  delete from public.stored_duplicates where id = v_mine;
  insert into public.owned_items (profile_id, item_id) values (t.profile_id, t.wanted_item) on conflict do nothing;
  if not found then
    insert into public.stored_duplicates (profile_id, item_id) values (t.profile_id, t.wanted_item);
  end if;
  -- il suo doppione scelto viene a me; gli altri tornano liberi
  delete from public.stored_duplicates where id = v_theirs;
  insert into public.owned_items (profile_id, item_id) values (auth.uid(), p_item);
  update public.stored_duplicates set offer_id = null where offer_id = p_offer;

  update public.trade_offers
    set status = 'done', taker_id = auth.uid(), given_item = p_item, closed_at = now()
    where id = p_offer;
  return jsonb_build_object('received', p_item, 'gave', t.wanted_item);
end $$;

-- Ho visto gli scambi fatti sui miei annunci.
create or replace function public.mark_trades_seen()
returns void
language sql security definer set search_path = public as $$
  update public.trade_offers set seen = true where profile_id = auth.uid() and status = 'done' and not seen;
$$;

-- ---------------------------------------------------------------- permessi

revoke all on function public.trade_person(uuid, uuid) from public, anon, authenticated;
revoke all on function public.trade_json(public.trade_offers) from public, anon, authenticated;
revoke all on function public.my_duplicates() from public, anon, authenticated;
revoke all on function public.trades_news() from public, anon, authenticated;
revoke all on function public.my_collection() from public, anon;
revoke all on function public.discard_duplicates(bigint[]) from public, anon;
revoke all on function public.my_trades() from public, anon;
revoke all on function public.create_trade_offer(uuid, text, bigint[]) from public, anon;
revoke all on function public.cancel_trade_offer(bigint) from public, anon;
revoke all on function public.accept_trade_offer(bigint, text) from public, anon;
revoke all on function public.mark_trades_seen() from public, anon;
grant execute on function public.my_collection() to authenticated;
grant execute on function public.discard_duplicates(bigint[]) to authenticated;
grant execute on function public.my_trades() to authenticated;
grant execute on function public.create_trade_offer(uuid, text, bigint[]) to authenticated;
grant execute on function public.cancel_trade_offer(bigint) to authenticated;
grant execute on function public.accept_trade_offer(bigint, text) to authenticated;
grant execute on function public.mark_trades_seen() to authenticated;
