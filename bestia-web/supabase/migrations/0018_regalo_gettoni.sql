-- Bestia v2 — il regalo degli scambi dà anche 60 gettoni, giusti per il primo annuncio.
-- Da eseguire nel SQL Editor di Supabase DOPO 0017_regalo_scambi.sql (vedi SUPABASE.md).
--
-- In 0017 il regalo era la sola bustina d'oro. Qui public.gifts prende i gettoni, claim_gift li
-- versa insieme alla bustina, e chi aveva già riscattato riceve ora i 60 gettoni mancanti.
-- Si può rieseguire: i gettoni a chi aveva già riscattato si danno una volta sola.

do $$
declare
  v_old int := 0;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'gifts' and column_name = 'coins') then
    select coins into v_old from public.gifts where id = 'scambi-2026-12';
  else
    alter table public.gifts add column coins int not null default 0 check (coins >= 0);
  end if;
  if coalesce(v_old, 0) < 60 then
    update public.gifts set coins = 60 where id = 'scambi-2026-12';
    -- chi ha già riscattato la sola bustina riceve la differenza
    update public.wallets w set coins = w.coins + (60 - coalesce(v_old, 0))
    from public.gift_claims c
    where c.profile_id = w.profile_id and c.gift_id = 'scambi-2026-12';
  end if;
end $$;

-- Come in 0017, più i gettoni del regalo.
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

revoke all on function public.claim_gift(text) from public, anon;
grant execute on function public.claim_gift(text) to authenticated;
