-- Biliardo (palla 8): partite condivise tra i telefoni dei giocatori e la TV, da soli o in compagnia.
--
-- Da eseguire nel SQL Editor di Supabase (vedi SUPABASE.md). Usa solo tabelle e funzioni sue (biliardo_…): compagnie e
-- profili si leggono soltanto, e niente di quello che serve alla Bestia o al Mercante cambia.
--
-- Modello: come negli altri giochi, la partita è la sequenza dei suoi eventi. Qui non c'è chi conduce: ogni giocatore
-- aggiunge i suoi tiri dal telefono, e chi ha creato la partita anche quelli di chi non ne ha uno.

-- ---------------------------------------------------------------- tabelle

create table if not exists public.biliardo_games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null check (char_length(title) between 1 and 60),
  -- null se chi l'ha creata ha eliminato l'account: la partita resta a chi ci ha giocato
  master_id uuid references auth.users on delete set null,
  group_id uuid references public.groups on delete set null,
  event_count int not null default 1,
  ended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists biliardo_games_master_idx on public.biliardo_games (master_id, updated_at desc);
create index if not exists biliardo_games_group_idx on public.biliardo_games (group_id, updated_at desc) where group_id is not null;

create table if not exists public.biliardo_events (
  game_id uuid not null references public.biliardo_games on delete cascade,
  seq int not null check (seq >= 1),
  event jsonb not null,
  at timestamptz not null default now(),
  primary key (game_id, seq)
);

-- "Sono io": un telefono per giocatore, un giocatore per telefono.
create table if not exists public.biliardo_seats (
  game_id uuid not null references public.biliardo_games on delete cascade,
  player_id text not null check (char_length(player_id) between 1 and 40),
  profile_id uuid not null default auth.uid() references auth.users on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (game_id, player_id),
  unique (game_id, profile_id)
);

-- Quale membro della compagnia è ogni giocatore. Chi non c'è gioca solo con il nome.
create table if not exists public.biliardo_players (
  game_id uuid not null references public.biliardo_games on delete cascade,
  player_id text not null check (char_length(player_id) between 1 and 40),
  member_id uuid references public.group_members on delete set null,
  primary key (game_id, player_id)
);
create unique index if not exists biliardo_players_member_key on public.biliardo_players (game_id, member_id) where member_id is not null;

-- Chi ha aperto la partita con il codice (TV, telefoni).
create table if not exists public.biliardo_viewers (
  game_id uuid not null references public.biliardo_games on delete cascade,
  profile_id uuid not null references auth.users on delete cascade,
  primary key (game_id, profile_id)
);

-- ---------------------------------------------------------------- sicurezza (RLS)

create or replace function public.biliardo_is_master(p_game uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.biliardo_games where id = p_game and master_id = auth.uid());
$$;

create or replace function public.biliardo_can_read(p_game uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.biliardo_is_master(p_game)
      or exists (select 1 from public.biliardo_viewers where game_id = p_game and profile_id = auth.uid())
      or exists (select 1 from public.biliardo_seats where game_id = p_game and profile_id = auth.uid())
      or exists (select 1 from public.biliardo_games g where g.id = p_game and g.group_id is not null and public.is_group_member(g.group_id));
$$;

alter table public.biliardo_games enable row level security;
alter table public.biliardo_events enable row level security;
alter table public.biliardo_seats enable row level security;
alter table public.biliardo_players enable row level security;
alter table public.biliardo_viewers enable row level security;

drop policy if exists "biliardo: partite di chi le vede" on public.biliardo_games;
create policy "biliardo: partite di chi le vede" on public.biliardo_games for select to authenticated
  using (master_id = auth.uid() or public.biliardo_can_read(id));
drop policy if exists "biliardo: cancella chi l'ha creata" on public.biliardo_games;
create policy "biliardo: cancella chi l'ha creata" on public.biliardo_games for delete to authenticated using (master_id = auth.uid());
drop policy if exists "biliardo: eventi di chi vede la partita" on public.biliardo_events;
create policy "biliardo: eventi di chi vede la partita" on public.biliardo_events for select to authenticated using (public.biliardo_can_read(game_id));
drop policy if exists "biliardo: giocatori di chi vede la partita" on public.biliardo_players;
create policy "biliardo: giocatori di chi vede la partita" on public.biliardo_players for select to authenticated using (public.biliardo_can_read(game_id));
drop policy if exists "biliardo: posti di chi vede la partita" on public.biliardo_seats;
create policy "biliardo: posti di chi vede la partita" on public.biliardo_seats for select to authenticated using (public.biliardo_can_read(game_id));
drop policy if exists "biliardo: prendo il mio posto" on public.biliardo_seats;
create policy "biliardo: prendo il mio posto" on public.biliardo_seats for insert to authenticated
  with check (profile_id = auth.uid() and public.biliardo_can_read(game_id));
drop policy if exists "biliardo: lascio il mio, o lo libera chi l'ha creata" on public.biliardo_seats;
create policy "biliardo: lascio il mio, o lo libera chi l'ha creata" on public.biliardo_seats for delete to authenticated
  using (profile_id = auth.uid() or public.biliardo_is_master(game_id));
-- biliardo_viewers: nessuna regola, ci scrive solo biliardo_open.

grant select, delete on public.biliardo_games to authenticated;
grant select on public.biliardo_events, public.biliardo_players to authenticated;
grant select, insert, delete on public.biliardo_seats to authenticated;

-- ---------------------------------------------------------------- funzioni

-- p_group e p_members ({giocatore: membro}) solo per le partite di una compagnia di cui si fa parte. Chi ha un account
-- ha già il suo posto: apre l'app e trova la partita.
create or replace function public.biliardo_create(p_title text, p_event jsonb, p_group uuid default null, p_members jsonb default '{}')
returns public.biliardo_games
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- niente 0/O, 1/I
  v_code text;
  v_game public.biliardo_games;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_event->>'type' is distinct from 'started' or octet_length(p_event::text) > 20000 then raise exception 'bad_event'; end if;
  if p_group is not null and not public.is_group_member(p_group) then raise exception 'not_member'; end if;
  if p_group is not null and exists (
    select 1 from jsonb_each_text(coalesce(p_members, '{}')) as t(player, member)
    where not exists (select 1 from public.group_members m where m.id::text = t.member and m.group_id = p_group)
       or not exists (select 1 from jsonb_array_elements(p_event->'players') as p where p->>'id' = t.player)
  ) then raise exception 'not_in_group'; end if;
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.biliardo_games where code = v_code);
  end loop;
  insert into public.biliardo_games (code, title, master_id, group_id) values (v_code, p_title, auth.uid(), p_group) returning * into v_game;
  insert into public.biliardo_events (game_id, seq, event) values (v_game.id, 1, p_event);
  if p_group is not null then
    insert into public.biliardo_players (game_id, player_id, member_id)
      select v_game.id, t.player, t.member::uuid from jsonb_each_text(coalesce(p_members, '{}')) as t(player, member);
    insert into public.biliardo_seats (game_id, player_id, profile_id)
      select v_game.id, p.player_id, m.profile_id
      from public.biliardo_players p join public.group_members m on m.id = p.member_id
      where p.game_id = v_game.id and m.profile_id is not null
      on conflict do nothing;
  end if;
  return v_game;
end $$;

-- Apre una partita dal codice: da lì in poi chi l'ha aperta la legge. null se non esiste.
create or replace function public.biliardo_open(p_code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select id into v_id from public.biliardo_games where code = upper(trim(p_code));
  if v_id is null then return null; end if;
  insert into public.biliardo_viewers (game_id, profile_id) values (v_id, auth.uid()) on conflict do nothing;
  return v_id;
end $$;

-- Un tiro, il triangolo nuovo o la resa. Chi ha un posto gioca solo per sé, qualunque cosa ci sia scritta nell'evento; chi
-- ha creato la partita anche per chi non si è collegato. p_expected: quanti eventi vedeva; se nel frattempo ne è
-- arrivato un altro si rifiuta con 'conflict'. Le regole le fa rispettare il motore, che ignora i tiri fuori turno.
create or replace function public.biliardo_play(p_game uuid, p_event jsonb, p_expected int, p_ended boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare v_count int; v_ended boolean; v_master uuid; v_mine text; v_player text := p_event->>'playerId';
begin
  select event_count, ended, master_id into v_count, v_ended, v_master from public.biliardo_games where id = p_game for update;
  if v_count is null then raise exception 'not_seated'; end if;
  select player_id into v_mine from public.biliardo_seats where game_id = p_game and profile_id = auth.uid();
  if v_master = auth.uid() then
    if v_player is null or exists (select 1 from public.biliardo_seats where game_id = p_game and player_id = v_player and profile_id <> auth.uid()) then
      raise exception 'not_yours';
    end if;
  elsif v_mine is null then
    raise exception 'not_seated';
  else
    v_player := v_mine;
  end if;
  if coalesce(p_event->>'type', '') not in ('shot', 'racked', 'resigned') or octet_length(p_event::text) > 4000 then raise exception 'bad_event'; end if;
  if v_ended then raise exception 'ended'; end if;
  if p_expected is distinct from v_count then raise exception 'conflict'; end if;
  insert into public.biliardo_events (game_id, seq, event) values (p_game, v_count + 1, p_event || jsonb_build_object('playerId', v_player));
  update public.biliardo_games set event_count = v_count + 1, ended = coalesce(p_ended, false), updated_at = now() where id = p_game;
end $$;

revoke all on function public.biliardo_is_master(uuid), public.biliardo_can_read(uuid), public.biliardo_create(text, jsonb, uuid, jsonb),
  public.biliardo_open(text), public.biliardo_play(uuid, jsonb, int, boolean) from public, anon;
grant execute on function public.biliardo_is_master(uuid), public.biliardo_can_read(uuid), public.biliardo_create(text, jsonb, uuid, jsonb),
  public.biliardo_open(text), public.biliardo_play(uuid, jsonb, int, boolean) to authenticated;

-- ---------------------------------------------------------------- tempo reale

do $$
declare t text;
begin
  foreach t in array array['biliardo_games', 'biliardo_seats'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
