# Proposta: fontes e atualizações do Meus Jogos

Documento para avaliação. Não altera nada ainda. Estado atual em 05/12/2026.

## Resumo da recomendação

**Sim, vale "cadastrar em banco e buscar só o atual"** — mas com uma distinção:

- **Identidade, login e configuração da fonte**: guardar no banco (em parte já está) e nunca redescobrir a cada atualização.
- **Chaves e programação**: manter o snapshot no banco (é o histórico), mas **buscar só o que está ativo**, só os dias atuais/futuros da programação e **gravar apenas o que mudou**.
- **Não parar de atualizar durante o torneio**: chave e resultado mudam todo dia. "Pegar só o atual" deve significar "buscar menos e melhor", não "buscar uma vez só".

Hoje o dado já mora no banco; o que falta é (a) o app parar de baixar tudo, (b) a atualização não reescrever tudo, e (c) guardar sessão em vez de refazer login.

## O que já está no banco

| Informação | Onde | Situação |
|---|---|---|
| ID da ITF, ID e categorias da FPT, link do Letzplay | `jg_torneios.extra` | já guardado |
| Login do Letzplay (usuário + senha cifrada) | `jg_letz_cred` | já guardado |
| Chaves e resultados | `jg_chaves` / `jg_jogos_chave` | snapshot completo |
| Programação (quadra, hora, ordem) | `jg_programacoes` / `jg_jogos` | snapshot completo |
| Páginas cruas do Letzplay (debug) | `jg_letz_paginas` | sem limite de retenção |
| Log das atualizações | `jg_auto_log` | sem limite de retenção |

## Por site

### ITF Masters (`jg-itf`)

**Hoje:** busca o torneio pelo nome (janela -150/+300 dias), escolhe o que está acontecendo, baixa todas as chaves e a aba Matches de **todos os dias**; grava substituindo o snapshot. Cookie e User-Agent fixos no código.

**Proposta:**
- Guardar o `itf_id` uma vez (link ou escolha da busca) e nunca mais buscar por nome para atualizar. Se precisar reencontrar, usa a busca só quando o ID falhar.
- Na atualização automática: baixar a lista de chaves + Matches **de hoje até o fim** do torneio. Dias passados já estão na chave (resultado) e na programação gravada.
- Comparar um hash do conteúdo antes de regravar; se nada mudou, não mexe no banco.
- Cookie da ITF vira segredo (`ITF_COOKIE`) nas variáveis do Supabase, com procedimento para renovar; hoje ele está fixo no código e pode expirar sem aviso.
- Se o site responder erro/cookie wall, **não apagar** o que já está salvo; só registrar o aviso e tentar de novo depois.

### FPT (API pública, app e `jg-auto`)

**Hoje:** token obtido a cada execução; atualiza só as categorias importadas; baixa a chave inteira de cada categoria e grava a programação de todos os dias. A API é pública e barata.

**Proposta:**
- Manter `fptTid` + `fptCats` no banco (já está) e continuar atualizando só essas categorias.
- Chave: baixar inteira (é pequena) e regravar só se o hash mudou.
- Programação: gravar só jogos de **hoje em diante**; o passado já está no banco e o resultado está na chave.
- Se `getGame` falhar ou vier vazio, manter a última programação boa (hoje uma lista vazia apaga o que existia).
- Opcional: guardar o token em memória já basta, não precisa ir ao banco.

### Superliga / Letzplay (`jg-letz`)

**Hoje:** faz login a cada chamada com a senha cifrada, abre até 6 páginas de chave + horários, e grava. Se cair em captcha, para e salva as páginas para debug. O `jg-auto` atualiza cada torneio pelo `url`, usando o login salvo mais recente.

**Proposta:**
- Guardar também a **sessão (cookies)** cifrada em `jg_letz_cred` e reaproveitar até expirar; só refazer login quando o site der 401/redirect. Isso reduz o risco de "não sou um robô".
- Buscar chaves só das categorias visíveis na primeira página; abrir as páginas extras apenas quando existirem jogos da usuária nelas.
- Horários: gravar só de hoje em diante.
- Vincular o login ao torneio (ou a uma admin dona), em vez de "o login mais recente".
- Retenção: `jg_letz_paginas` guardar no máximo 30 dias ou as 50 últimas páginas por torneio.

### PDF / manual

**Hoje:** o arquivo é lido no navegador e o resultado vai para o banco; torneios manuais não têm atualização automática.

**Proposta:** manter como está e adicionar `url`/`fonte` quando possível, para depois migrar um torneio manual para uma fonte automática sem recadastrar.

## Por regra

| # | Regra hoje | Problema | Proposta | Prioridade |
|---|---|---|---|---|
| 1 | Atualiza torneios com `início <= hoje <= fim + 1 dia` | correta | manter | — |
| 2 | Atualiza 2× por dia (meio-dia e meia-noite) | chave/resultado mudam durante o dia | manter 2× como base e permitir "Atualizar agora" quando o usuário pedir; com hash, dá para aumentar a frequência sem custo | média |
| 3 | Substitui o snapshot inteiro a cada atualização | reescreve muito e uma falha no meio pode perder dados | comparar hash e fazer upsert; **nunca apagar quando a nova lista vier vazia** | alta |
| 4 | FPT só das categorias importadas | pode faltar categoria nova | manter; oferecer "importar todas as categorias" quando o usuário quiser | baixa |
| 5 | Letzplay usa o login salvo mais recente | pode ser o login de outra pessoa | vincular ao torneio/admin | média |
| 6 | Torneios simulados (`extra.sim`) rodam junto | risco de sujeira no banco real | manter marcados e limpar por comando | baixa |
| 7 | O app baixa **todas** as linhas de todas as tabelas `jg_*` a cada abertura | cresce para sempre; lento no celular | carregar só torneios "atuais" (ex.: `fim >= hoje - 30`) + favoritos + o que o usuário abrir; histórico sob demanda | **alta** |
| 8 | Ao salvar, o app espelha o estado local e **apaga no servidor** o que não existe no aparelho | um aparelho com cache velho pode apagar dados de outro | apagar só o que foi carregado neste aparelho e removido de propósito; nunca apagar por ausência | **alta** |
| 9 | `jg_letz_paginas` e `jg_auto_log` crescem sem limite | espaço no plano grátis | retenção de 30/90 dias | média |
| 10 | Sem índices nas FKs (`torneio_id`, `chave_id`, `programacao_id`) | consultas por torneio ficam lentas com o tempo | criar índices | alta |
| 11 | Cookie da ITF fixo no código | quebra sem aviso | segredo no Supabase | média |
| 12 | `atualizado` é texto livre ("05/12 às 12:00") | não dá para medir frescor | adicionar `atualizado_em timestamptz` | baixa |

## "Cadastrar em banco as info e pegar só as atuais" vale a pena?

**Vale, com estes limites:**

- **Já é o modelo certo**: o banco é a fonte da verdade e o app é só leitura + edição. Não devemos voltar a depender do site em tempo real.
- **O que ainda falta cadastrar**: sessão da ITF/Letzplay, `atualizado_em`, hash por chave/programação. IDs e links já estão.
- **O que "só as atuais" deve significar**: atualizar apenas torneios ativos; buscar programação só de hoje em diante; carregar no app só o recorte atual; e não regravar o que não mudou.
- **O que não fazer**: guardar só o último jogo (perde chave/resultado), parar de atualizar durante o torneio, ou apagar histórico antigo automaticamente.

**Prós:** menos requisições, menos risco de captcha, app mais rápido, menos chance de perder dados, custo menor no plano grátis.
**Contras:** mais lógica de diff (hash/upsert) para manter; precisa de índices e de uma tela de histórico sob demanda; migração de dados existentes.

## Plano em fases

1. **Fase 1 (baixo risco, sem mudar a interface):** índices; não apagar programação/chave quando a nova lista vier vazia; retenção de `jg_letz_paginas`/`jg_auto_log`; `DB.load` filtrado pelo recorte atual; corrigir os deletes do `DB.sync`.
2. **Fase 2:** hash por chave/programação e upsert; programação só de hoje em diante; coluna `atualizado_em`.
3. **Fase 3:** sessão reaproveitada (Letzplay) e cookie da ITF como segredo; frequência adaptativa.

## Como avaliar depois

- Requisições por atualização (hoje ~todas as páginas de todas as chaves).
- Tempo de abertura do app no celular.
- Tamanho das tabelas e do localStorage.
- Falhas por fonte (cookie ITF, captcha Letz, categoria FPT).
