-- Mercante in Fiera: se chi conduceva elimina l'account, la partita resta a chi ci ha giocato
-- (e nelle sue statistiche), come già succede nella Bestia. Prima spariva per tutti.
-- Da eseguire dopo 0022_mercante.sql; si può rieseguire senza danni.
alter table public.mercante_games alter column master_id drop not null;
alter table public.mercante_games drop constraint if exists mercante_games_master_id_fkey;
alter table public.mercante_games
  add constraint mercante_games_master_id_fkey foreign key (master_id) references auth.users on delete set null;
