-- Interclubes v2: login por usuário e senha, ficha completa, categorias, chaves em PDF.
-- Cole TUDO no Supabase em SQL Editor > New query e clique em Run, sem nada selecionado.
-- Pode rodar mais de uma vez: não apaga jogadoras, jogos nem respostas.

create extension if not exists pgcrypto with schema extensions;

-- ===== Colunas novas =====
alter table players add column if not exists birth_date date;
alter table roster add column if not exists main boolean not null default false;
create unique index if not exists roster_main_uq on roster(edition_id, player_id) where main;
alter table categories add column if not exists draw_name text;
alter table categories add column if not exists draw_at timestamptz;
alter table games add column if not exists round_no int;
alter table games add column if not exists venue text;   -- código de local da FPT, ex. "#L2 LM1"
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'games_round_uq') then
    alter table games add constraint games_round_uq unique (edition_id, cat, round_no);
  end if;
end $$;

-- Anuidade por edição
create table if not exists fees (
  edition_id uuid not null references editions(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  paid boolean not null default false,
  primary key (edition_id, player_id)
);

-- Acesso ao app: um usuário por jogadora
create table if not exists accounts (
  user_id uuid primary key,
  player_id uuid unique references players(id) on delete cascade,
  username text not null unique,
  is_admin boolean not null default false,
  must_change boolean not null default true,
  created_at timestamptz not null default now()
);

-- ===== Funções =====
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from accounts where user_id = auth.uid() and is_admin)
      or exists (select 1 from admins where email = lower(coalesce(auth.jwt()->>'email','')));
$$;

create or replace function my_player() returns uuid
language sql stable security definer set search_path = public as $$
  select player_id from accounts where user_id = auth.uid();
$$;

-- Domínio interno dos usuários (ninguém recebe e-mail nele)
create or replace function login_email(p_username text) returns text
language sql immutable as $$ select lower(trim(p_username)) || '@interclubes.local' $$;

-- Cria o usuário de login (uso interno)
create or replace function _make_login(p_player uuid, p_username text, p_password text, p_admin boolean)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := gen_random_uuid(); u text := lower(trim(p_username));
begin
  if u !~ '^[a-z0-9._-]{3,40}$' then raise exception 'Usuário inválido: use letras, números, ponto ou hífen'; end if;
  if length(coalesce(p_password,'')) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres'; end if;
  if exists (select 1 from accounts where username = u) or exists (select 1 from auth.users where email = login_email(u))
  then raise exception 'Esse usuário já existe'; end if;
  if p_player is not null and exists (select 1 from accounts where player_id = p_player)
  then raise exception 'Essa jogadora já tem acesso'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', login_email(u),
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('username', u), now(), now(),
    '', '', '', '', '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (uid::text, uid, jsonb_build_object('sub', uid::text, 'email', login_email(u), 'email_verified', true),
    'email', now(), now(), now());
  insert into accounts (user_id, player_id, username, is_admin, must_change) values (uid, p_player, u, coalesce(p_admin,false), true);
  return uid;
end $$;
revoke all on function _make_login(uuid, text, text, boolean) from public, anon, authenticated;

create or replace function admin_create_login(p_player uuid, p_username text, p_password text, p_admin boolean default false)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só a administração pode criar acessos'; end if;
  perform _make_login(p_player, p_username, p_password, p_admin);
  return lower(trim(p_username));
end $$;

create or replace function admin_set_password(p_player uuid, p_password text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid;
begin
  if not is_admin() then raise exception 'Só a administração pode trocar senhas'; end if;
  if length(coalesce(p_password,'')) < 6 then raise exception 'A senha precisa ter pelo menos 6 caracteres'; end if;
  select user_id into uid from accounts where player_id = p_player;
  if uid is null then raise exception 'Essa jogadora ainda não tem acesso'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = uid;
  update accounts set must_change = true where user_id = uid;
  return 'ok';
end $$;

-- A jogadora chama depois de trocar a senha provisória
create or replace function password_changed() returns text
language sql security definer set search_path = public as $$
  update accounts set must_change = false where user_id = auth.uid() returning 'ok';
$$;

-- Primeiro acesso de administradora. Rode à parte, uma vez, trocando usuário, senha e nome:
--   select bootstrap_admin('cinthia.toma', 'SenhaProvisoria1', 'Cinthia Toma');
create or replace function bootstrap_admin(p_username text, p_password text, p_player_name text default null)
returns text language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select id into pid from players where lower(name) = lower(trim(coalesce(p_player_name,''))) limit 1;
  if exists (select 1 from accounts where username = lower(trim(p_username))) then
    update accounts set is_admin = true where username = lower(trim(p_username));
    return 'Esse usuário já existia e agora é admin';
  end if;
  perform _make_login(pid, p_username, p_password, true);
  return 'Admin criada: ' || lower(trim(p_username)) || case when pid is null then ' (sem jogadora ligada)' else '' end;
end $$;
revoke all on function bootstrap_admin(text, text, text) from public, anon, authenticated;

-- Apagar o acesso remove também o usuário de login
create or replace function _drop_login() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from auth.users where id = old.user_id;
  return old;
end $$;
drop trigger if exists accounts_drop_login on accounts;
create trigger accounts_drop_login after delete on accounts for each row execute function _drop_login();

-- Resposta da própria jogadora na enquete
create or replace function vote(p_game uuid, p_answer text)
returns text language plpgsql security definer set search_path = public as $$
declare g games; pid uuid := my_player();
begin
  if pid is null then raise exception 'Seu usuário não está ligado a uma jogadora'; end if;
  select * into g from games where id = p_game;
  if not found then raise exception 'Jogo não encontrado'; end if;
  if not g.poll_open then raise exception 'A enquete deste jogo está fechada'; end if;
  if not exists (select 1 from roster where edition_id = g.edition_id and cat = g.cat and player_id = pid)
  then raise exception 'Você não está na lista desta categoria'; end if;
  if p_answer is null or p_answer = '' then
    delete from votes where game_id = p_game and player_id = pid;
  elsif p_answer in ('sim','nao','talvez') then
    insert into votes(game_id, player_id, answer, updated_at) values (p_game, pid, p_answer, now())
    on conflict (game_id, player_id) do update set answer = excluded.answer, updated_at = now();
  else raise exception 'Resposta inválida'; end if;
  return 'ok';
end $$;

-- Trocar a sigla de uma categoria em todas as tabelas da edição
create or replace function rename_cat(p_edition uuid, p_old text, p_new text)
returns text language plpgsql security definer set search_path = public as $$
declare n text := upper(trim(p_new));
begin
  if not is_admin() then raise exception 'Só a administração pode editar categorias'; end if;
  if n = '' then raise exception 'Informe a sigla'; end if;
  if n = p_old then return n; end if;
  if exists (select 1 from editions where id = p_edition and n = any(cats)) then raise exception 'Já existe a categoria %', n; end if;
  update editions set cats = array_replace(cats, p_old, n) where id = p_edition;
  update roster set cat = n where edition_id = p_edition and cat = p_old;
  update categories set cat = n where edition_id = p_edition and cat = p_old;
  update games set cat = n where edition_id = p_edition and cat = p_old;
  return n;
end $$;

-- A senha antiga (Registro FPT) deixa de valer para votar
drop function if exists cast_vote(uuid, uuid, text, text);

-- Lista de jogadoras para quem está logada (sem data de nascimento, só a idade)
create or replace view players_public as
  select id, tid, name, cls, reg,
         case when birth_date is null then null else extract(year from age(birth_date))::int end as age
  from players;

-- ===== Segurança (RLS): agora só quem está logada vê os dados =====
alter table fees enable row level security;
alter table accounts enable row level security;

do $$
declare t text;
begin
  foreach t in array array['editions','roster','categories','games','votes','fees'] loop
    execute format('drop policy if exists "leitura publica" on %I', t);
    execute format('drop policy if exists "leitura logada" on %I', t);
    execute format('create policy "leitura logada" on %I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['editions','players','roster','categories','games','votes','fees'] loop
    execute format('drop policy if exists "admin escreve" on %I', t);
    execute format('create policy "admin escreve" on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;
drop policy if exists "conta propria" on accounts;
create policy "conta propria" on accounts for select to authenticated using (user_id = auth.uid() or is_admin());
drop policy if exists "admin edita contas" on accounts;
create policy "admin edita contas" on accounts for update to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "admin apaga contas" on accounts;
create policy "admin apaga contas" on accounts for delete to authenticated using (is_admin());

-- ===== Permissões =====
revoke select on editions, roster, categories, games, votes from anon;
revoke select on players_public from anon;
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on editions, players, roster, categories, games, votes, fees, admins to authenticated;
grant select, update, delete on accounts to authenticated;
grant select on players_public to authenticated;
grant execute on function is_admin() to anon, authenticated;
grant execute on function my_player() to authenticated;
grant execute on function vote(uuid, text) to authenticated;
grant execute on function admin_create_login(uuid, text, text, boolean) to authenticated;
grant execute on function admin_set_password(uuid, text) to authenticated;
grant execute on function password_changed() to authenticated;
grant execute on function rename_cat(uuid, text, text) to authenticated;
revoke execute on function admin_create_login(uuid, text, text, boolean) from anon;
revoke execute on function admin_set_password(uuid, text) from anon;
revoke execute on function rename_cat(uuid, text, text) from anon;

-- ===== PDFs das chaves =====
insert into storage.buckets (id, name, public) values ('chaves', 'chaves', true)
on conflict (id) do nothing;
drop policy if exists "chaves leitura" on storage.objects;
create policy "chaves leitura" on storage.objects for select using (bucket_id = 'chaves');
drop policy if exists "chaves admin insere" on storage.objects;
create policy "chaves admin insere" on storage.objects for insert to authenticated with check (bucket_id = 'chaves' and public.is_admin());
drop policy if exists "chaves admin altera" on storage.objects;
create policy "chaves admin altera" on storage.objects for update to authenticated using (bucket_id = 'chaves' and public.is_admin());
drop policy if exists "chaves admin apaga" on storage.objects;
create policy "chaves admin apaga" on storage.objects for delete to authenticated using (bucket_id = 'chaves' and public.is_admin());

select 'Pronto: banco atualizado para a versão 2' as resultado;
