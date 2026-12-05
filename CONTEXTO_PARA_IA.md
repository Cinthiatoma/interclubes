# Interclubes + Meus Jogos: contexto para a IA

Este pacote tem o código-fonte completo de dois apps da Cinthia que usam o **mesmo projeto Supabase** (região us-east-2):

## Interclubes (raiz da pasta)
App web (HTML/JS puro, instalável como PWA) para gerenciar a equipe de tênis do clube Cooper em torneios interclubes:
edições, categorias, jogadores e elenco, jogos (adversário, rodada, local, resultado), enquete de presença (sim/não/talvez),
controle de taxas pagas e contas de acesso.
- `index.html`, `config.js`, `draw.js`, `fpt.js`, `desktop.css`: o app.
- `supabase_*.sql`: estrutura do banco do Interclubes (tabelas editions, players, roster, categories, games, votes, fees, accounts…).
- `supabase/functions/ic-auto`: função de atualização automática do Interclubes.

## Meus Jogos (pasta `jogos/`)
App para acompanhar torneios de tênis: chaves, programação por quadra e horário e resultados, com importação
do site da ITF Masters, da FPT (Federação Paulista de Tênis) e da Superliga (Letzplay).
- `jogos/index.html`: o app.
- `supabase/meus_jogos_schema.sql`: tabelas `jg_*`, políticas de acesso (RLS), funções e o agendamento pg_cron.
- `supabase/functions/jg-itf`: lê chaves e programação da ITF.
- `supabase/functions/jg-letz`: login cifrado no Letzplay e leitura das chaves e horários.
- `supabase/functions/jg-auto`: atualização automática ao meio-dia e à meia-noite, mais um modo de simulação para testes.

> As três funções `jg-*` e o schema `jg_*` estavam publicados só no Supabase, fora do GitHub. Foram exportados em 05/12/2026.

## Hospedagem
- Código no GitHub: github.com/Cinthiatoma/interclubes (público).
- Banco e funções: Supabase, plano grátis.
- Segredos (service role key, anon key, LETZ_KEY) ficam nas variáveis de ambiente do Supabase e **não** estão neste pacote.
