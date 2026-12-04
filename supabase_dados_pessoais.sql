-- Interclubes · dados pessoais das jogadoras (e-mail, RG, CPF, veículo)
-- Rodar uma vez no SQL Editor do Supabase.
-- Ficam numa tabela separada: só a administração vê todas; cada jogadora vê e edita só a própria linha.
-- A lista pública de jogadoras (players_public) NÃO inclui esses dados.

create table if not exists public.player_private (
  player_id uuid primary key references public.players(id) on delete cascade,
  email text,
  rg text,
  cpf text,
  car_model text,
  car_plate text,
  updated_at timestamptz not null default now()
);
alter table public.player_private enable row level security;

create or replace function public.my_player_id() returns uuid
language sql stable security definer set search_path = public as $$
  select player_id from accounts where user_id = auth.uid()
$$;
revoke all on function public.my_player_id() from public, anon;
grant execute on function public.my_player_id() to authenticated;

drop policy if exists "admin tudo" on public.player_private;
drop policy if exists "propria le" on public.player_private;
drop policy if exists "propria cria" on public.player_private;
drop policy if exists "propria edita" on public.player_private;
create policy "admin tudo" on public.player_private for all to authenticated using (is_admin()) with check (is_admin());
create policy "propria le" on public.player_private for select to authenticated using (player_id = my_player_id());
create policy "propria cria" on public.player_private for insert to authenticated with check (player_id = my_player_id());
create policy "propria edita" on public.player_private for update to authenticated using (player_id = my_player_id()) with check (player_id = my_player_id());

revoke all on public.player_private from anon;
grant select, insert, update, delete on public.player_private to authenticated;
