-- Mercante in Fiera: partite condivise tra chi conduce, la TV e i telefoni.
--
-- Da eseguire nel SQL Editor di Supabase (vedi SUPABASE.md). Usa solo tabelle e funzioni sue
-- (mercante_…): non legge e non modifica niente di quello che serve alla Bestia.
--
-- Modello: come per la Bestia, la partita è la sequenza dei suoi eventi. In più:
--  - l'ordine dei mazzi e la grandezza dei lotti stanno in mercante_secrets, che legge solo chi
--    conduce: un telefono non può sapere in anticipo cosa c'è in un lotto o quali carte vincono;
--  - chi ha preso posto dal telefono può aggiungere solo offerte e scambi, sempre a nome suo.

-- ---------------------------------------------------------------- tabelle

create table if not exists public.mercante_games (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null check (char_length(title) between 1 and 60),
  master_id uuid not null references auth.users on delete cascade,
  event_count int not null default 1,
  ended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mercante_games_master_idx on public.mercante_games (master_id, updated_at desc);

create table if not exists public.mercante_events (
  game_id uuid not null references public.mercante_games on delete cascade,
  seq int not null check (seq >= 1),
  event jsonb not null,
  at timestamptz not null default now(),
  primary key (game_id, seq)
);

create table if not exists public.mercante_secrets (
  game_id uuid primary key references public.mercante_games on delete cascade,
  secret jsonb not null
);

-- "Sono io": un telefono per giocatore, un giocatore per telefono.
create table if not exists public.mercante_seats (
  game_id uuid not null references public.mercante_games on delete cascade,
  player_id text not null check (char_length(player_id) between 1 and 40),
  profile_id uuid not null default auth.uid() references auth.users on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key (game_id, player_id),
  unique (game_id, profile_id)
);

-- Chi ha aperto la partita con il codice (TV, telefoni).
create table if not exists public.mercante_viewers (
  game_id uuid not null references public.mercante_games on delete cascade,
  profile_id uuid not null references auth.users on delete cascade,
  primary key (game_id, profile_id)
);

-- ---------------------------------------------------------------- sicurezza (RLS)

create or replace function public.mercante_is_master(p_game uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mercante_games where id = p_game and master_id = auth.uid());
$$;

create or replace function public.mercante_can_read(p_game uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.mercante_is_master(p_game)
      or exists (select 1 from public.mercante_viewers where game_id = p_game and profile_id = auth.uid());
$$;

alter table public.mercante_games enable row level security;
alter table public.mercante_events enable row level security;
alter table public.mercante_secrets enable row level security;
alter table public.mercante_seats enable row level security;
alter table public.mercante_viewers enable row level security;

create policy "mercante: partite di chi le vede" on public.mercante_games for select to authenticated
  using (master_id = auth.uid() or public.mercante_can_read(id));
create policy "mercante: cancella chi conduce" on public.mercante_games for delete to authenticated using (master_id = auth.uid());
create policy "mercante: eventi di chi vede la partita" on public.mercante_events for select to authenticated using (public.mercante_can_read(game_id));
create policy "mercante: segreti solo a chi conduce" on public.mercante_secrets for select to authenticated using (public.mercante_is_master(game_id));
create policy "mercante: posti di chi vede la partita" on public.mercante_seats for select to authenticated using (public.mercante_can_read(game_id));
create policy "mercante: prendo il mio posto" on public.mercante_seats for insert to authenticated
  with check (profile_id = auth.uid() and public.mercante_can_read(game_id));
create policy "mercante: lascio il mio, o lo libera chi conduce" on public.mercante_seats for delete to authenticated
  using (profile_id = auth.uid() or public.mercante_is_master(game_id));
-- mercante_viewers: nessuna regola, ci scrive solo mercante_open.

grant select, delete on public.mercante_games to authenticated;
grant select on public.mercante_events, public.mercante_secrets to authenticated;
grant select, insert, delete on public.mercante_seats to authenticated;

-- ---------------------------------------------------------------- funzioni

create or replace function public.mercante_create(p_title text, p_event jsonb, p_secret jsonb)
returns public.mercante_games
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- niente 0/O, 1/I
  v_code text;
  v_game public.mercante_games;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_event->>'type' is distinct from 'started' or p_secret is null then raise exception 'bad_event'; end if;
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.mercante_games where code = v_code);
  end loop;
  insert into public.mercante_games (code, title, master_id) values (v_code, p_title, auth.uid()) returning * into v_game;
  insert into public.mercante_events (game_id, seq, event) values (v_game.id, 1, p_event);
  insert into public.mercante_secrets (game_id, secret) values (v_game.id, p_secret);
  return v_game;
end $$;

-- Apre una partita dal codice: da lì in poi chi l'ha aperta la legge. null se non esiste.
create or replace function public.mercante_open(p_code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select id into v_id from public.mercante_games where code = upper(trim(p_code));
  if v_id is null then return null; end if;
  insert into public.mercante_viewers (game_id, profile_id) values (v_id, auth.uid()) on conflict do nothing;
  return v_id;
end $$;

-- Azioni di chi conduce, una o più insieme. p_expected: quanti eventi vedeva; se nel frattempo
-- ne sono arrivati altri (un'offerta all'ultimo secondo) si rifiuta con 'conflict'.
create or replace function public.mercante_append(p_game uuid, p_events jsonb, p_expected int, p_ended boolean)
returns void
language plpgsql security definer set search_path = public as $$
declare v_count int; v_n int;
begin
  select event_count into v_count from public.mercante_games where id = p_game and master_id = auth.uid() for update;
  if v_count is null then raise exception 'not_master'; end if;
  if p_expected is distinct from v_count then raise exception 'conflict'; end if;
  insert into public.mercante_events (game_id, seq, event)
    select p_game, v_count + t.n, t.e from jsonb_array_elements(p_events) with ordinality as t(e, n);
  get diagnostics v_n = row_count;
  update public.mercante_games set event_count = v_count + v_n, ended = p_ended, updated_at = now() where id = p_game;
end $$;

-- Offerte e scambi dal telefono: il giocatore è sempre quello del posto preso, qualunque cosa
-- ci sia scritta nell'evento. Il motore ignora quelli arrivati tardi o non più possibili.
create or replace function public.mercante_play(p_game uuid, p_event jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare v_count int; v_ended boolean; v_player text;
begin
  select player_id into v_player from public.mercante_seats where game_id = p_game and profile_id = auth.uid();
  if v_player is null then raise exception 'not_seated'; end if;
  if coalesce(p_event->>'type', '') not in ('bid', 'trade_offered', 'trade_accepted', 'trade_closed') or octet_length(p_event::text) > 2000 then
    raise exception 'bad_event';
  end if;
  select event_count, ended into v_count, v_ended from public.mercante_games where id = p_game for update;
  if v_ended then raise exception 'ended'; end if;
  insert into public.mercante_events (game_id, seq, event) values (p_game, v_count + 1, p_event || jsonb_build_object('playerId', v_player));
  update public.mercante_games set event_count = v_count + 1, updated_at = now() where id = p_game;
end $$;

-- Annulla: tiene i primi p_keep eventi (mai meno dell'avvio).
create or replace function public.mercante_undo(p_game uuid, p_keep int, p_expected int)
returns void
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  select event_count into v_count from public.mercante_games where id = p_game and master_id = auth.uid() for update;
  if v_count is null then raise exception 'not_master'; end if;
  if p_expected is distinct from v_count then raise exception 'conflict'; end if;
  if p_keep is null or p_keep < 1 or p_keep >= v_count then return; end if;
  delete from public.mercante_events where game_id = p_game and seq > p_keep;
  update public.mercante_games set event_count = p_keep, ended = false, updated_at = now() where id = p_game;
end $$;

revoke all on function public.mercante_is_master(uuid), public.mercante_can_read(uuid), public.mercante_create(text, jsonb, jsonb),
  public.mercante_open(text), public.mercante_append(uuid, jsonb, int, boolean), public.mercante_play(uuid, jsonb),
  public.mercante_undo(uuid, int, int) from public, anon;
grant execute on function public.mercante_is_master(uuid), public.mercante_can_read(uuid), public.mercante_create(text, jsonb, jsonb),
  public.mercante_open(text), public.mercante_append(uuid, jsonb, int, boolean), public.mercante_play(uuid, jsonb),
  public.mercante_undo(uuid, int, int) to authenticated;

-- ---------------------------------------------------------------- tempo reale

alter publication supabase_realtime add table public.mercante_games, public.mercante_seats;
