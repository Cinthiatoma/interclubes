-- Interclubes: cole TUDO no Supabase em SQL Editor > New query e clique em Run, sem nada selecionado.
-- Não precisa editar nada aqui. O seu e-mail de administradora entra depois, num comando de uma linha.

create extension if not exists pgcrypto;

-- ===== Administradoras =====
create table if not exists admins (email text primary key);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where email = lower(coalesce(auth.jwt()->>'email','')));
$$;

-- ===== Tabelas =====
create table if not exists editions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  year int,
  club text not null default 'Cooper',
  cats text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  reg text,            -- Registro FPT (usado como senha simples para votar; não é público)
  tid text,            -- ID Tênis Integrado
  name text not null,
  cls text,            -- Classe FPT (ex. PF2, 3F3)
  created_at timestamptz not null default now()
);
create unique index if not exists players_reg_uq on players(reg) where reg is not null and reg <> '';

create table if not exists roster (
  edition_id uuid not null references editions(id) on delete cascade,
  cat text not null,
  player_id uuid not null references players(id) on delete cascade,
  primary key (edition_id, cat, player_id)
);

create table if not exists categories (
  edition_id uuid not null references editions(id) on delete cascade,
  cat text not null,
  draw_url text,
  notes text,
  primary key (edition_id, cat)
);

create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references editions(id) on delete cascade,
  cat text not null,
  date date not null,
  time text,
  place text,
  opp text,
  next text,
  round text,
  result text,
  notes text,
  poll_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists votes (
  game_id uuid not null references games(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  answer text not null check (answer in ('sim','nao','talvez')),
  updated_at timestamptz not null default now(),
  primary key (game_id, player_id)
);

-- Lista pública de jogadoras, sem o Registro FPT
create or replace view players_public as select id, tid, name, cls from players;
grant select on players_public to anon, authenticated;

-- ===== Segurança (RLS) =====
alter table admins enable row level security;
alter table editions enable row level security;
alter table players enable row level security;
alter table roster enable row level security;
alter table categories enable row level security;
alter table games enable row level security;
alter table votes enable row level security;

do $$
declare t text;
begin
  foreach t in array array['editions','roster','categories','games','votes'] loop
    execute format('drop policy if exists "leitura publica" on %I', t);
    execute format('create policy "leitura publica" on %I for select using (true)', t);
  end loop;
  foreach t in array array['editions','players','roster','categories','games','votes'] loop
    execute format('drop policy if exists "admin escreve" on %I', t);
    execute format('create policy "admin escreve" on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;
drop policy if exists "admin le" on admins;
create policy "admin le" on admins for select to authenticated using (is_admin());

-- ===== Voto da jogadora (sem conta): confere o Registro FPT =====
create or replace function cast_vote(p_game uuid, p_player uuid, p_reg text, p_answer text)
returns text language plpgsql security definer set search_path = public as $$
declare g games;
begin
  select * into g from games where id = p_game;
  if not found then raise exception 'Jogo não encontrado'; end if;
  if not g.poll_open then raise exception 'A enquete deste jogo está fechada'; end if;
  if not exists (
    select 1 from players
    where id = p_player and coalesce(reg,'') <> ''
      and regexp_replace(reg, '\D', '', 'g') = regexp_replace(coalesce(p_reg,''), '\D', '', 'g')
  ) then raise exception 'Registro FPT não confere'; end if;
  if not exists (select 1 from roster where edition_id = g.edition_id and cat = g.cat and player_id = p_player)
  then raise exception 'Jogadora não está na lista desta categoria'; end if;
  if p_answer is null or p_answer = '' then
    delete from votes where game_id = p_game and player_id = p_player;
  else
    insert into votes(game_id, player_id, answer, updated_at) values (p_game, p_player, p_answer, now())
    on conflict (game_id, player_id) do update set answer = excluded.answer, updated_at = now();
  end if;
  return 'ok';
end $$;
grant execute on function cast_vote(uuid, uuid, text, text) to anon, authenticated;

-- ===== Permissões do site =====
-- libera o acesso do site às tabelas (projetos novos do Supabase exigem isso).
grant usage on schema public to anon, authenticated;
grant select on editions, roster, categories, games, votes to anon;
grant select, insert, update, delete on editions, players, roster, categories, games, votes, admins to authenticated;
grant select on players_public to anon, authenticated;
grant execute on function is_admin() to anon, authenticated;
grant execute on function cast_vote(uuid, uuid, text, text) to anon, authenticated;

-- ===== Exemplo: Interclubes 2026 =====
do $$
declare e uuid;
begin
  if exists (select 1 from editions where year = 2026) then return; end if;

  insert into editions(name, year, club, cats)
  values ('Interclubes 2026', 2026, 'Cooper',
          array['PF2D','PF2','PF3','1F2D','1F2','2F2D','2F3D','2F3','3F2D','4F2D','4F3D'])
  returning id into e;

  insert into players(reg, tid, name, cls) values
    ('54273','484107','Fernanda de O. Possi','2F2'),
    ('57522','51905','Eliana Yumi Nakamura','2F2'),
    ('32502','489365','Lizete Nakano','2F2'),
    ('29787','506286','Viviane Hamamura','2F2'),
    ('54454','484988','Maki T. Sakamoto','2F3'),
    ('72873','488421','Lumi Ishida','2F3'),
    ('42561','490493','Renata Fonseca','2F3'),
    ('53506','485766','Suely Wu','2F3'),
    ('32526','485742','Silvia Ayumi Morioka','3F2'),
    ('76452','483661','Cynthia Hira','3F3'),
    ('9838','489359','Lilian Yuri Takahashi','3F3'),
    ('70639','484803','Kae Lih Su','4F2'),
    ('7099','483892','Eloisa Sinzato','4F3'),
    ('61920','488345','Junko Sunago','4F3'),
    ('60610','488483','Márcia Marui','4F3'),
    ('85303','484568','Ingrid Vieira Sato','PF2'),
    ('41805','490468','Juliana Yanaze','PF2'),
    ('76754','489682','Michele Brito','PF2'),
    ('85608','483465','Cinthia Toma','PF2'),
    ('86888','709978','Cláudia Furini','PF3'),
    ('84345','492258','Elizete Otsuka','PF3'),
    ('70635','489056','Sandra Tajtebaum','PF3'),
    ('86247','490469','Simone Yoda','PF3')
  on conflict do nothing;

  insert into roster(edition_id, cat, player_id)
  select e, '2F2D', id from players where reg in
    ('54273','57522','32502','29787','54454','72873','42561','53506','32526','76452','9838')
  on conflict do nothing;
  insert into roster(edition_id, cat, player_id)
  select e, '4F2D', id from players where reg in
    ('70639','7099','61920','60610','85303','41805','76754','85608','86888','84345','70635','86247')
  on conflict do nothing;

  insert into games(edition_id, cat, date, time, place, opp, next) values
    (e,'PF2D','2026-11-13','19:30','CAP','CAP-B','21/11 - NCC-B x CCP'),
    (e,'3F2D','2026-11-13','19:30','CAML','CAML','20/11 - ???'),
    (e,'4F3D','2026-11-14','14:00','Cooper','NCC','15/11 - ANTC x AP'),
    (e,'PF2','2026-11-14','14:00','Paulistano','Paulistano','20/11 - Cooper (contra TCS)'),
    (e,'2F2D','2026-11-14','14:00','Pinheiros','ECP','22/11 - ???'),
    (e,'2F3','2026-11-15','14:00','Cooper','Ipê','FINAL'),
    (e,'1F2D','2026-11-15','16:00','Cooper','Helvetia','21/11 - Cooper (contra TCC)'),
    (e,'2F3D','2026-11-16','19:30','Círculo','CMSP','28/11 - ???'),
    (e,'PF3','2026-11-28','14:00','Cooper','SPF','FINAL'),
    (e,'1F2','2026-11-29','14:00','Harmonia','SHT','FINAL');
end $$;
