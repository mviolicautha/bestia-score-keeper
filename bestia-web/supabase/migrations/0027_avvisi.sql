-- Avvisi sul telefono: quando parte una partita della compagnia, chi li ha accesi riceve una notifica per entrare.
--
-- Da eseguire nel SQL Editor di Supabase DOPO 0026_biliardo.sql (vedi SUPABASE.md, anche per il segreto da mettere su
-- Vercel). Crea solo tabelle e funzioni sue: partite, compagnie e profili si leggono soltanto.
--
-- Il database dice chi va avvisato e con che nomi; a mandare gli avvisi è il sito (src/app/api/avvisi). Sta qui anche la
-- regola che conta: avvisa solo chi ha appena creato la partita, e una volta sola.

-- ---------------------------------------------------------------- tabelle

-- Un telefono (o computer) che vuole gli avvisi. L'indirizzo lo dà il browser.
create table if not exists public.push_phones (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) < 1000),
  profile_id uuid not null references auth.users on delete cascade,
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  saved_at timestamptz not null default now()
);
create index if not exists push_phones_profile_idx on public.push_phones (profile_id, saved_at desc);

-- Gli avvisi già mandati.
create table if not exists public.push_calls (
  kind text not null,
  ref text not null,
  caller uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  primary key (kind, ref)
);
create index if not exists push_calls_caller_idx on public.push_calls (caller, at desc);

-- Nessuna regola: ci si arriva solo con le funzioni qui sotto.
alter table public.push_phones enable row level security;
alter table public.push_calls enable row level security;
revoke all on public.push_phones, public.push_calls from anon, authenticated;

-- ---------------------------------------------------------------- il mio telefono

-- Accende gli avvisi qui. Se il telefono era di un altro account, passa a chi lo usa adesso.
create or replace function public.save_push_phone(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_account();
  insert into public.push_phones (endpoint, profile_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set profile_id = excluded.profile_id, p256dh = excluded.p256dh, auth = excluded.auth, saved_at = now();
  -- i più vecchi sono browser dismessi
  delete from public.push_phones where profile_id = auth.uid() and endpoint not in (
    select endpoint from public.push_phones where profile_id = auth.uid() order by saved_at desc limit 10
  );
end $$;

-- Li spegne. L'indirizzo lo conosce solo quel telefono, e chi l'ha appena avvisato e ha saputo che non esiste più.
create or replace function public.forget_push_phone(p_endpoint text)
returns void
language sql security definer set search_path = public as $$
  delete from public.push_phones where endpoint = p_endpoint and auth.uid() is not null;
$$;

-- ---------------------------------------------------------------- chi avvisare

-- I telefoni di tutta la compagnia tranne i miei, e i nomi da scrivere nell'avviso.
create or replace function public.push_people(p_group uuid, p_title text, p_code text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', p_title, 'code', p_code, 'group', (select name from public.groups where id = p_group),
    'from', (select name from public.group_members where group_id = p_group and profile_id = auth.uid()),
    'phones', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth))
      from public.push_phones p join public.group_members m on m.profile_id = p.profile_id
      where m.group_id = p_group and p.profile_id <> auth.uid()
    ), '[]'));
$$;

-- Ho appena creato questa partita in una compagnia: chi avviso? null se non è mia, è vecchia, è al volo o l'ho già detto.
create or replace function public.call_friends(p_kind text, p_game uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_group uuid; v_title text; v_code text; v_since constant timestamptz := now() - interval '10 minutes';
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_kind = 'bestia' then
    select group_id, title, code into v_group, v_title, v_code from public.games where id = p_game and master_id = auth.uid() and created_at > v_since;
  elsif p_kind = 'mercante' then
    select group_id, title, code into v_group, v_title, v_code from public.mercante_games where id = p_game and master_id = auth.uid() and created_at > v_since;
  elsif p_kind = 'biliardo' then
    select group_id, title, code into v_group, v_title, v_code from public.biliardo_games where id = p_game and master_id = auth.uid() and created_at > v_since;
  end if;
  if v_group is null or not public.is_group_member(v_group) then return null; end if;
  insert into public.push_calls (kind, ref, caller) values (p_kind, p_game::text, auth.uid()) on conflict do nothing;
  if not found then return null; end if;
  return public.push_people(v_group, v_title, v_code);
end $$;

-- Le stanze dello sparatutto non stanno nel database: la compagnia la sceglie chi chiama. Una volta per stanza e
-- compagnia, e non più di cinque ogni dieci minuti.
create or replace function public.call_to_square(p_group uuid, p_code text)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_account();
  if p_code !~ '^[A-Z0-9]{5}$' or not public.is_group_member(p_group) then return null; end if;
  delete from public.push_calls where at < now() - interval '30 days';
  if (select count(*) from public.push_calls where caller = auth.uid() and kind = 'sparatutto' and at > now() - interval '10 minutes') >= 5 then return null; end if;
  insert into public.push_calls (kind, ref, caller) values ('sparatutto', p_group || ':' || p_code, auth.uid()) on conflict do nothing;
  if not found then return null; end if;
  return public.push_people(p_group, null, p_code);
end $$;

-- push_people si chiama solo da qui dentro: da sola direbbe gli indirizzi a chiunque.
revoke all on function public.push_people(uuid, text, text) from public, anon, authenticated;
revoke all on function public.save_push_phone(text, text, text), public.forget_push_phone(text), public.call_friends(text, uuid), public.call_to_square(uuid, text) from public, anon;
grant execute on function public.save_push_phone(text, text, text), public.forget_push_phone(text), public.call_friends(text, uuid), public.call_to_square(uuid, text) to authenticated;
