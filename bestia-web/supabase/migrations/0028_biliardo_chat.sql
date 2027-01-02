-- Biliardo: la chat della partita. La legge chi vede la partita (giocatori, compagnia, chi l'ha aperta con il codice, TV).
--
-- Da eseguire nel SQL Editor di Supabase DOPO 0026_biliardo.sql (vedi SUPABASE.md). Crea solo una tabella e una funzione
-- sue: partite, compagnie e profili si leggono soltanto. I messaggi spariscono insieme alla partita.

create table if not exists public.biliardo_chat (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.biliardo_games on delete cascade,
  -- chi elimina l'account si porta via anche quello che ha scritto
  profile_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 200),
  at timestamptz not null default now()
);
create index if not exists biliardo_chat_game_idx on public.biliardo_chat (game_id, id desc);

alter table public.biliardo_chat enable row level security;
drop policy if exists "biliardo: chat di chi vede la partita" on public.biliardo_chat;
create policy "biliardo: chat di chi vede la partita" on public.biliardo_chat for select to authenticated using (public.biliardo_can_read(game_id));
-- Si scrive solo con biliardo_say: è il database a dire di chi è il messaggio.
revoke all on public.biliardo_chat from anon, authenticated;
grant select on public.biliardo_chat to authenticated;

-- Un messaggio. Il nome è quello al tavolo; per chi guarda, quello nella compagnia o nell'account. Un ospite che guarda e
-- basta non ha un nome, e legge soltanto.
create or replace function public.biliardo_say(p_game uuid, p_text text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_name text; v_text text := trim(left(trim(regexp_replace(coalesce(p_text, ''), '[[:space:][:cntrl:]]+', ' ', 'g')), 200));
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not public.biliardo_can_read(p_game) then raise exception 'not_seated'; end if;
  if v_text = '' then raise exception 'empty_text'; end if;
  select p->>'name' into v_name
    from public.biliardo_seats s
    join public.biliardo_events e on e.game_id = s.game_id and e.seq = 1
    cross join lateral jsonb_array_elements(e.event->'players') as p
    where s.game_id = p_game and s.profile_id = auth.uid() and p->>'id' = s.player_id;
  if v_name is null then
    select m.name into v_name from public.biliardo_games g join public.group_members m on m.group_id = g.group_id and m.profile_id = auth.uid() where g.id = p_game;
  end if;
  if v_name is null then
    select coalesce(nullif(trim(display_name), ''), username) into v_name from public.profiles where id = auth.uid() and username is not null;
  end if;
  if coalesce(trim(v_name), '') = '' then raise exception 'no_name'; end if;
  if (select count(*) from public.biliardo_chat where game_id = p_game and profile_id = auth.uid() and at > now() - interval '10 seconds') >= 6 then raise exception 'too_fast'; end if;
  insert into public.biliardo_chat (game_id, profile_id, name, body) values (p_game, auth.uid(), left(trim(v_name), 40), v_text);
end $$;

revoke all on function public.biliardo_say(uuid, text) from public, anon;
grant execute on function public.biliardo_say(uuid, text) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'biliardo_chat') then
    alter publication supabase_realtime add table public.biliardo_chat;
  end if;
end $$;
