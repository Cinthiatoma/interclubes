# AGENTS.md — Meus Jogos (`jogos/`)

Instruções específicas para assistentes de IA (OpenCode, Claude Code e outros) que alterarem o app **Meus Jogos**.
Leia também o `AGENTS.md` da raiz do repositório (regras gerais) e o `CONTEXTO_PARA_IA.md`.

## O que é

PWA em HTML/CSS/JS puro para acompanhar torneios de tênis (ITF Masters, FPT e Superliga/Letzplay): torneios, chaves, jogos, programação por quadra e horário, resultados e importação de PDFs. O login é pelo Supabase Auth (mesmo projeto do Interclubes); edição só para quem está em `jg_admins`.

## Estrutura do app

Tudo fica em `jogos/index.html` (sem build, sem bundler, sem `node_modules`). Para se localizar, use os marcadores:

- `<style>` … `</style>`: CSS do app (tema claro, fonte Archivo via Google Fonts).
- `<body>`: HTML mínimo do app (`#app`, `#bar`, `#tabs`).
- Primeiro `<script>` inline: dados de exemplo (`TOURNAMENTS`, `SEED_OPS` — hoje vazios).
- Segundo `<script>` inline: leitura de PDFs da ITF, FPT e Letzplay (`parseOP`, `parseLetzDraw`, `parseLetzSchedule`, `parseFPTDraw`, `detectFile`).
- Terceiro `<script>` inline: o app em si — helpers, `store` (localStorage), `DB` (Supabase), estado `S`, views (`vHoje`, `vJogo`, `vQuem`, `vTorneio`, `vChaves`, `vImport`, `vConta`…) e eventos.

O Supabase JS vem de CDN; o pdf.js é carregado sob demanda em `loadPdfJs()`.

## Dados e backend

- Supabase (mesmo projeto do Interclubes, `https://yvicepvgbooqmdjtrbuv.supabase.co`): tabelas `jg_torneios`, `jg_chaves`, `jg_jogos_chave`, `jg_programacoes`, `jg_jogos`, `jg_admins`, `jg_auto_cfg`, `jg_auto_log`, `jg_letz_cred`, `jg_letz_paginas`. Schema, funções e RLS em `../supabase/meus_jogos_schema.sql`.
- Edge functions em `../supabase/functions/`: `jg-itf` (importa ITF Masters), `jg-letz` (login cifrado e leitura do Letzplay), `jg-auto` (atualização automática ao meio-dia e à meia-noite via pg_cron).
- No aparelho: `localStorage` com prefixo `mj:` (favoritos, "sou eu", filtros, cache de torneios e programação). `DB.sync()` envia as mudanças ao Supabase quando o usuário é admin.

## Regras

- Todo texto de interface, mensagem e documentação em **português (pt-BR)**.
- Mantenha o estilo do app: HTML/CSS/JS puros, uma única página, sem framework nem dependência nova.
- Só a chave publishable/anon pode aparecer no código (ela é pública). `service role key`, `LETZ_KEY` e a senha do Letzplay ficam nas variáveis de ambiente do Supabase.
- Mudança de schema: crie um `.sql` novo e idempotente em `supabase/`, sem apagar dados existentes.
- O app é servido na pasta `jogos/` (GitHub Pages e servidor local): mantenha caminhos relativos de ícones, manifest e imagens funcionando.
- `jogos/index.html` é o código-fonte (não há template nem build). Ao alterá-lo, rode `python3 scripts/nova-versao.py` (na raiz) antes do commit: isso muda `const APPV` e faz o app aberto nos celulares recarregar sozinho.
- Antes de alterar: `git pull`. Depois: commit + push conforme a seção "Sincronização" do `AGENTS.md` da raiz (`main` publica o app; rascunho vai em branch).

## Testar

```bash
python3 -m http.server 8000
```

Abra `http://localhost:8000/jogos/`. Não há testes automatizados: teste manualmente login, abertura de torneio, chave, programação e importação de PDF.
