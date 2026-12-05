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
- `scripts/nova-versao.py` — marca versão nova do Meus Jogos (ver abaixo).
- `docs/manual_do_app.md` — manual do Interclubes (perfis, telas, regras).
- `COMO_SINCRONIZAR.md` — passo a passo da sincronização para a Cinthia.

## Sincronização (Claude ⇄ OpenCode)

A Cinthia altera este repositório por dois caminhos: o **OpenCode** no computador dela e o **Claude** (projetos "Interclubes" e "Meus jogos" no claude.ai, que clonam este repositório). O GitHub é a **única fonte da verdade**: nenhum dos dois guarda código só para si.

- **Antes de qualquer alteração:** `git pull` (no branch em que for trabalhar). Se houver conflito, pare e explique à Cinthia antes de resolver.
- **Depois de cada alteração aprovada:** `git add` + `git commit` (mensagem curta em português) + `git push`. O que não foi enviado com push o outro lado não vê.
- **`main` = site no ar.** O GitHub Pages publica o `main` (Interclubes em https://cinthiatoma.github.io/interclubes/ e Meus Jogos em https://cinthiatoma.github.io/interclubes/jogos/). Push no `main` só com o OK da Cinthia para publicar. **Quando ela diz "aplicar" (ou "pode"), isso já é o OK para publicar no `main`.**
- **Trabalho ainda não aprovado:** use um branch (ex.: `rascunho/telas-novas`) e dê push nele. O outro lado vê com `git fetch` + `git switch <branch>`. Para publicar, junte no `main` (merge) com o OK da Cinthia.
- **Meus Jogos:** o código-fonte é o próprio `jogos/index.html` (não há template nem build). Ao alterá-lo, rode `python3 scripts/nova-versao.py` antes do commit, para o app aberto nos celulares recarregar sozinho.
- **Repositório público:** nada de dados pessoais de jogadoras (nomes reais, telefone, CPF, e-mail, datas de nascimento) nem cargas de dados (`privado/`, `carga_*.sql`, já no `.gitignore`). Esses dados ficam só no Supabase.
- **Nada de código fora do repositório:** não deixe código só na pasta de arquivos do projeto do Claude (`/mnt/project-files`) nem só no computador. Prints, mockups e rascunhos podem ficar fora; HTML, JS, SQL e funções ficam aqui.

## Regras

- **Idioma:** todo texto de interface, mensagem, documentação e commit em português (pt-BR). Respostas ao usuário também em português.
- **Sem build:** HTML/CSS/JS puros, sem framework nem bundler. Não introduza dependências novas sem o usuário pedir.
- **Segredos:** nunca coloque chaves no repositório. `service role key`, `anon key` e `LETZ_KEY` ficam nas variáveis de ambiente do Supabase.
- **SQL:** os arquivos `supabase_*.sql` são aplicados manualmente no SQL Editor do Supabase. Mudanças de schema devem vir em arquivo novo (ou seção idempotente), sem apagar dados existentes.
- **Git:** mensagens de commit curtas, em português (ex.: "Jogadora: editar só dados pessoais"). Commit e push seguem a seção "Sincronização" acima: ao terminar uma alteração, pergunte se pode enviar (e se vai para o `main`, que publica, ou para um branch).
- **Teste manual:** rode `python3 -m http.server 8000` e abra `http://localhost:8000` (Interclubes) e `http://localhost:8000/jogos/` (Meus Jogos). Não há suíte de testes automatizados.

## Ao terminar uma alteração

1. Atualize `README.md` ou `PROJETO.md` se o comportamento ou a estrutura mudar.
2. Se mexeu em `jogos/index.html`, rode `python3 scripts/nova-versao.py`.
3. Rode `git status`, resuma o que mudou para o usuário e faça commit + push conforme a seção "Sincronização".
