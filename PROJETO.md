# Interclubes + Meus Jogos — projeto

**Status:** ativos, em manutenção. Dois apps no mesmo projeto Supabase (us-east-2, plano grátis).

- **Interclubes:** app da equipe de tênis do clube Cooper para torneios interclubes — edições, categorias, jogadores e elenco, jogos, enquete de presença (sim/não/talvez), taxas pagas e contas de acesso. PWA em HTML/JS puro.
- **Meus Jogos:** acompanhamento de torneios (ITF Masters, FPT e Superliga/Letzplay) — chaves, programação por quadra e horário, resultados. Fica em `jogos/`.

## Estrutura

- `index.html`, `config.js`, `draw.js`, `fpt.js`, `desktop.css` — Interclubes.
- `jogos/index.html` — Meus Jogos. Instruções para assistentes de IA em `AGENTS.md` / `CLAUDE.md` (raiz e `jogos/`).
- `supabase_*.sql` — banco do Interclubes; `supabase/meus_jogos_schema.sql` — tabelas `jg_*` e RLS.
- `supabase/functions/ic-auto` — atualização automática do Interclubes.
- `supabase/functions/jg-itf`, `jg-letz`, `jg-auto` — importação e atualização do Meus Jogos.

## Rodar localmente

```bash
python3 -m http.server 8000
```
Abra `http://localhost:8000` (Interclubes) e `http://localhost:8000/jogos/` (Meus Jogos).

## Pendências

1. Melhorar UX/UI com visual moderno usando IA (avaliados: Google Stitch e Lovable).
2. Decidir entre Supabase Pro e hospedagem mais barata para os três apps.
3. Revisar RLS e rotacionar chaves se necessário.

## Observações

- As funções `jg-*` e o schema `jg_*` estavam só no Supabase e foram exportados em 05/12/2026 — agora estão neste repositório, ainda sem commit.
- Segredos (`service role key`, `anon key`, `LETZ_KEY`) ficam nas variáveis do Supabase e não estão aqui.
