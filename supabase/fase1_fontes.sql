-- Fase 1 da proposta das fontes (PROPOSTA_FONTES.md): índices e retenção.
-- Rode uma vez no SQL Editor do Supabase. É idempotente: pode rodar de novo sem apagar dados.

-- 1) Índices nas chaves estrangeiras (Postgres não cria sozinho).
create index if not exists jg_torneios_datas_idx on public.jg_torneios (inicio, fim);
create index if not exists jg_chaves_torneio_idx on public.jg_chaves (torneio_id);
create index if not exists jg_jogos_chave_chave_idx on public.jg_jogos_chave (chave_id);
create index if not exists jg_programacoes_torneio_idx on public.jg_programacoes (torneio_id);
create index if not exists jg_jogos_programacao_idx on public.jg_jogos (programacao_id);

-- 2) Retenção: páginas cruas do Letzplay (30 dias) e log da atualização automática (90 dias).
--    Roda todo dia às 06:30 UTC (03:30 de Brasília).
do $$ begin
  if exists (select 1 from cron.job where jobname = 'jg-limpeza') then perform cron.unschedule('jg-limpeza'); end if;
end $$;
select cron.schedule('jg-limpeza', '30 6 * * *', $$
  delete from public.jg_letz_paginas where lida_em < now() - interval '30 days';
  delete from public.jg_auto_log where quando < now() - interval '90 days';
$$);
