# AGENTS.md

Instruções para assistentes de IA (OpenCode, Claude Code e outros) que forem alterar este repositório.
Leia também `PROJETO.md` (visão geral e pendências) e `CONTEXTO_PARA_IA.md` (contexto detalhado do pacote).

## O que é

Dois apps da Cinthia que compartilham o mesmo projeto Supabase (região us-east-2, plano grátis):

- **Interclubes** (raiz): app da equipe de tênis do clube Cooper para torneios interclubes — edições, categorias, jogadores e elenco, jogos, enquete de presença (sim/não/talvez), taxas pagas e contas de acesso. PWA em HTML/JS puro.
- **Meus Jogos** (`jogos/`): acompanhamento de torneios (ITF Masters, FPT e Superliga/Letzplay) — chaves, programação por quadra e horário, resultados.

## Estrutura

- `index.html`, `config.js`, `draw.js`, `fpt.js`, `desktop.css` — Interclubes.
- `jogos/index.html` — Meus Jogos; instruções específicas do app em `jogos/AGENTS.md` (o `jogos/CLAUDE.md` importa esse arquivo).
- `supabase_*.sql` — banco do Interclubes; `supabase/meus_jogos_schema.sql` — tabelas `jg_*` e RLS.
- `supabase/functions/ic-auto` — atualização automática do Interclubes.
- `supabase/functions/jg-itf`, `jg-letz`, `jg-auto` — importação e atualização do Meus Jogos.
- `.opencode/skills/` — skills do OpenCode (ex.: `frontend-design`, trazida do projeto Tabi).

## Regras

- **Idioma:** todo texto de interface, mensagem, documentação e commit em português (pt-BR). Respostas ao usuário também em português.
- **Sem build:** HTML/CSS/JS puros, sem framework nem bundler. Não introduza dependências novas sem o usuário pedir.
- **Segredos:** nunca coloque chaves no repositório. `service role key`, `anon key` e `LETZ_KEY` ficam nas variáveis de ambiente do Supabase.
- **SQL:** os arquivos `supabase_*.sql` são aplicados manualmente no SQL Editor do Supabase. Mudanças de schema devem vir em arquivo novo (ou seção idempotente), sem apagar dados existentes.
- **Git:** mensagens de commit curtas, em português (ex.: "Jogadora: editar só dados pessoais"). Não faça commit a menos que o usuário peça.
- **Teste manual:** rode `python3 -m http.server 8000` e abra `http://localhost:8000` (Interclubes) e `http://localhost:8000/jogos/` (Meus Jogos). Não há suíte de testes automatizados.

## Ao terminar uma alteração

1. Atualize `README.md` ou `PROJETO.md` se o comportamento ou a estrutura mudar.
2. Rode `git status` e resuma o que mudou para o usuário.
