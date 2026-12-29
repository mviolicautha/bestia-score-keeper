-- Mercante in Fiera: ogni giocatore tiene le sue carte coperte o le mostra a tutti, una per una.
-- Va dopo 0022. Cambia solo mercante_play, che adesso accetta anche "cards_shown"; si può rieseguire.

create or replace function public.mercante_play(p_game uuid, p_event jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare v_count int; v_ended boolean; v_player text;
begin
  select player_id into v_player from public.mercante_seats where game_id = p_game and profile_id = auth.uid();
  if v_player is null then raise exception 'not_seated'; end if;
  if coalesce(p_event->>'type', '') not in ('bid', 'trade_offered', 'trade_accepted', 'trade_closed', 'cards_shown') or octet_length(p_event::text) > 2000 then
    raise exception 'bad_event';
  end if;
  select event_count, ended into v_count, v_ended from public.mercante_games where id = p_game for update;
  if v_ended then raise exception 'ended'; end if;
  insert into public.mercante_events (game_id, seq, event) values (p_game, v_count + 1, p_event || jsonb_build_object('playerId', v_player));
  update public.mercante_games set event_count = v_count + 1, updated_at = now() where id = p_game;
end $$;
