-- Meus Jogos: estrutura do banco (tabelas jg_*), exportada do Supabase em 05/12/2026.
-- Estas tabelas ficam no mesmo projeto Supabase do Interclubes e não estavam nos arquivos .sql do repositório.

create table public.jg_admins (
  user_id uuid not null,
  constraint jg_admins_pkey PRIMARY KEY (user_id),
  constraint jg_admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.jg_admins enable row level security;

create table public.jg_auto_cfg (
  id integer default 1 not null,
  chave text default encode(gen_random_bytes(24), 'hex'::text) not null,
  ativo boolean default true not null,
  constraint jg_auto_cfg_pkey PRIMARY KEY (id),
  constraint jg_auto_cfg_id_check CHECK ((id = 1))
);
alter table public.jg_auto_cfg enable row level security;

create table public.jg_auto_log (
  id bigserial not null,
  quando timestamp with time zone default now() not null,
  resumo jsonb,
  constraint jg_auto_log_pkey PRIMARY KEY (id)
);
alter table public.jg_auto_log enable row level security;

create table public.jg_torneios (
  id text not null,
  nome text not null,
  cidade text,
  datas text,
  inicio date,
  fim date,
  url text,
  itf_id text,
  atualizado text,
  criado_em timestamp with time zone default now(),
  extra jsonb default '{}'::jsonb not null,
  constraint jg_torneios_pkey PRIMARY KEY (id)
);
alter table public.jg_torneios enable row level security;

create table public.jg_chaves (
  id bigserial not null,
  torneio_id text not null,
  nome text not null,
  constraint jg_chaves_torneio_id_nome_key UNIQUE (torneio_id, nome),
  constraint jg_chaves_pkey PRIMARY KEY (id),
  constraint jg_chaves_torneio_id_fkey FOREIGN KEY (torneio_id) REFERENCES jg_torneios(id) ON DELETE CASCADE
);
alter table public.jg_chaves enable row level security;

create table public.jg_jogos_chave (
  id bigserial not null,
  chave_id bigint not null,
  posicao integer not null,
  rodada text,
  lado_a text[],
  lado_b text[],
  vencedor integer,
  placar text,
  aviso text,
  data text,
  hora text,
  constraint jg_jogos_chave_pkey PRIMARY KEY (id),
  constraint jg_jogos_chave_chave_id_fkey FOREIGN KEY (chave_id) REFERENCES jg_chaves(id) ON DELETE CASCADE
);
alter table public.jg_jogos_chave enable row level security;

create table public.jg_programacoes (
  id bigserial not null,
  torneio_id text not null,
  arquivo text,
  data date,
  publicada text,
  enviada_em timestamp with time zone default now(),
  escopo text,
  oculta boolean default false not null,
  manual boolean default false not null,
  da_chave boolean default false not null,
  constraint jg_programacoes_pkey PRIMARY KEY (id),
  constraint jg_programacoes_torneio_id_fkey FOREIGN KEY (torneio_id) REFERENCES jg_torneios(id) ON DELETE CASCADE
);
alter table public.jg_programacoes enable row level security;

create table public.jg_jogos (
  id bigserial not null,
  programacao_id bigint not null,
  categoria text,
  numero integer,
  rodada text,
  quadra text,
  tipo text,
  hora text,
  ordem integer,
  lado_a text[],
  lado_b text[],
  cabeca_a integer,
  cabeca_b integer,
  obs text,
  constraint jg_jogos_pkey PRIMARY KEY (id),
  constraint jg_jogos_programacao_id_fkey FOREIGN KEY (programacao_id) REFERENCES jg_programacoes(id) ON DELETE CASCADE
);
alter table public.jg_jogos enable row level security;

-- Login do Letzplay (Superliga). Senha cifrada com AES-GCM pela edge function jg-letz; só o service role acessa.
create table public.jg_letz_cred (
  user_id uuid not null,
  usuario text not null,
  senha_cifrada text not null,
  iv text not null,
  atualizado_em timestamp with time zone default now() not null,
  constraint jg_letz_cred_pkey PRIMARY KEY (user_id),
  constraint jg_letz_cred_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.jg_letz_cred enable row level security;

-- Última cópia das páginas do Letzplay lidas pela jg-letz, para ajustar a leitura. Só service role.
create table public.jg_letz_paginas (
  id bigint generated always as identity not null,
  torneio text not null,
  pagina text not null,
  url text,
  html text,
  lida_em timestamp with time zone default now() not null,
  constraint jg_letz_paginas_pkey PRIMARY KEY (id)
);
alter table public.jg_letz_paginas enable row level security;

-- Funções
CREATE OR REPLACE FUNCTION public.jg_eh_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select exists (select 1 from jg_admins where user_id = auth.uid()) $function$;

CREATE OR REPLACE FUNCTION public.jg_auto_ativo(v boolean DEFAULT NULL::boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r boolean;
begin
  if not public.jg_eh_admin() then raise exception 'não autorizado'; end if;
  if v is not null then update public.jg_auto_cfg set ativo = v where id = 1; end if;
  select ativo into r from public.jg_auto_cfg where id = 1;
  return coalesce(r, true);
end $function$;

-- Políticas (RLS): leitura pública; edição só para admins (jg_admins)
create policy "eu" on public.jg_admins for SELECT to authenticated using ((user_id = (SELECT auth.uid())));

create policy "ler" on public.jg_torneios for SELECT to public using (true);
create policy "ler" on public.jg_chaves for SELECT to public using (true);
create policy "ler" on public.jg_jogos_chave for SELECT to public using (true);
create policy "ler" on public.jg_programacoes for SELECT to public using (true);
create policy "ler" on public.jg_jogos for SELECT to public using (true);

create policy "editar_ins" on public.jg_torneios for INSERT to authenticated with check ((SELECT jg_eh_admin()));
create policy "editar_ins" on public.jg_chaves for INSERT to authenticated with check ((SELECT jg_eh_admin()));
create policy "editar_ins" on public.jg_jogos_chave for INSERT to authenticated with check ((SELECT jg_eh_admin()));
create policy "editar_ins" on public.jg_programacoes for INSERT to authenticated with check ((SELECT jg_eh_admin()));
create policy "editar_ins" on public.jg_jogos for INSERT to authenticated with check ((SELECT jg_eh_admin()));

create policy "editar_upd" on public.jg_torneios for UPDATE to authenticated using ((SELECT jg_eh_admin())) with check ((SELECT jg_eh_admin()));
create policy "editar_upd" on public.jg_chaves for UPDATE to authenticated using ((SELECT jg_eh_admin())) with check ((SELECT jg_eh_admin()));
create policy "editar_upd" on public.jg_jogos_chave for UPDATE to authenticated using ((SELECT jg_eh_admin())) with check ((SELECT jg_eh_admin()));
create policy "editar_upd" on public.jg_programacoes for UPDATE to authenticated using ((SELECT jg_eh_admin())) with check ((SELECT jg_eh_admin()));
create policy "editar_upd" on public.jg_jogos for UPDATE to authenticated using ((SELECT jg_eh_admin())) with check ((SELECT jg_eh_admin()));

create policy "editar_del" on public.jg_torneios for DELETE to authenticated using ((SELECT jg_eh_admin()));
create policy "editar_del" on public.jg_chaves for DELETE to authenticated using ((SELECT jg_eh_admin()));
create policy "editar_del" on public.jg_jogos_chave for DELETE to authenticated using ((SELECT jg_eh_admin()));
create policy "editar_del" on public.jg_programacoes for DELETE to authenticated using ((SELECT jg_eh_admin()));
create policy "editar_del" on public.jg_jogos for DELETE to authenticated using ((SELECT jg_eh_admin()));

-- Atualização automática: pg_cron chama a edge function jg-auto ao meio-dia e à meia-noite (Brasília).
select cron.schedule('jg-auto-atualiza', '0 3,15 * * *', $$
  select net.http_post(
    url := 'https://yvicepvgbooqmdjtrbuv.supabase.co/functions/v1/jg-auto',
    headers := jsonb_build_object('Content-Type','application/json','x-auto-key',(select chave from public.jg_auto_cfg where id=1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000)
  where coalesce((select ativo from public.jg_auto_cfg where id=1), true)
$$);
