-- Mercante in Fiera nelle compagnie.
--
-- Le compagnie e i membri sono gli stessi della Bestia (0006_compagnie.sql) e qui si leggono
-- soltanto: tutto quello che si crea o si cambia è del Mercante (mercante_…). Partite, risultati
-- e statistiche dei due giochi restano in tabelle diverse.
--
-- Da eseguire dopo 0022 e 0023. Si può rieseguire senza danni.

alter table public.mercante_games add column if not exists group_id uuid references public.groups on delete set null;
create index if not exists mercante_games_group_idx on public.mercante_games (group_id, updated_at desc) where group_id is not null;

-- Quale membro della compagnia è ogni giocatore. Chi non c'è gioca solo con il nome.
create table if not exists public.mercante_players (
  game_id uuid not null references public.mercante_games on delete cascade,
  player_id text not null check (char_length(player_id) between 1 and 40),
  member_id uuid references public.group_members on delete set null,
  primary key (game_id, player_id)
);
create unique index if not exists mercante_players_member_key on public.mercante_players (game_id, member_id) where member_id is not null;

-- Le partite di una compagnia le vedono tutti i membri, senza codice.
create or replace function public.mercante_can_read(p_game uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.mercante_is_master(p_game)
      or exists (select 1 from public.mercante_viewers where game_id = p_game and profile_id = auth.uid())
      or exists (select 1 from public.mercante_games g where g.id = p_game and g.group_id is not null and public.is_group_member(g.group_id));
$$;

alter table public.mercante_players enable row level security;
drop policy if exists "mercante: giocatori di chi vede la partita" on public.mercante_players;
create policy "mercante: giocatori di chi vede la partita" on public.mercante_players for select to authenticated using (public.mercante_can_read(game_id));
grant select on public.mercante_players to authenticated;

-- Come mercante_create, dentro una compagnia di cui si fa parte. p_members: {giocatore: membro}.
-- Chi ha un account ha già il suo posto: apre l'app e trova le sue carte.
create or replace function public.mercante_create_in_group(p_title text, p_event jsonb, p_secret jsonb, p_group uuid, p_members jsonb)
returns public.mercante_games
language plpgsql security definer set search_path = public as $$
declare v_game public.mercante_games;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_group is null or not public.is_group_member(p_group) then raise exception 'not_member'; end if;
  if exists (
    select 1 from jsonb_each_text(coalesce(p_members, '{}')) as t(player, member)
    where not exists (select 1 from public.group_members m where m.id::text = t.member and m.group_id = p_group)
       or not exists (select 1 from jsonb_array_elements(p_event->'players') as p where p->>'id' = t.player)
  ) then raise exception 'not_in_group'; end if;

  v_game := public.mercante_create(p_title, p_event, p_secret);
  update public.mercante_games set group_id = p_group where id = v_game.id returning * into v_game;
  insert into public.mercante_players (game_id, player_id, member_id)
    select v_game.id, t.player, t.member::uuid from jsonb_each_text(coalesce(p_members, '{}')) as t(player, member);
  insert into public.mercante_seats (game_id, player_id, profile_id)
    select v_game.id, p.player_id, m.profile_id
    from public.mercante_players p join public.group_members m on m.id = p.member_id
    where p.game_id = v_game.id and m.profile_id is not null
    on conflict do nothing;
  return v_game;
end $$;

revoke all on function public.mercante_can_read(uuid), public.mercante_create_in_group(text, jsonb, jsonb, uuid, jsonb) from public, anon;
grant execute on function public.mercante_can_read(uuid), public.mercante_create_in_group(text, jsonb, jsonb, uuid, jsonb) to authenticated;
