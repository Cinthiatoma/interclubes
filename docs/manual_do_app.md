# Interclubes · Cooper Tênis

Aplicativo do time feminino do Cooper para o Campeonato Paulista Interclubes da FPT. Mostra o calendário de jogos, a enquete de presença, as categorias, as chaves e o cadastro das jogadoras.

- **Endereço:** https://cinthiatoma.github.io/interclubes/
- **Código:** repositório `Cinthiatoma/interclubes` (GitHub Pages, branch `main`)
- **Dados:** Supabase (projeto `yvicepvgbooqmdjtrbuv`)

---

## 1. Acesso e perfis

**Login com usuário e senha.** O usuário segue o padrão `nome.sobrenome`. A administração cria o acesso com uma senha provisória, e a jogadora troca a senha no primeiro login. O app lembra o login no celular.

| | Jogadora | Admin |
|---|---|---|
| Calendário e enquete | Responde a própria presença nos jogos das suas categorias | Também marca a resposta de qualquer jogadora, fecha ou reabre a enquete, copia a lista para o WhatsApp e edita o jogo |
| Categorias | Consulta categorias, chaves e jogadoras | Igual |
| Cadastro | Só a lista de jogadoras (busca e ficha em modo consulta) | Abas Jogadoras, Categorias e Chaves, com tudo editável |

---

## 2. Telas

### Calendário
- Mostra os próximos jogos agrupados por dia, com o filtro "Todos" ou "Só minhas categorias".
- Em "Ver jogos anteriores", os jogos que já passaram aparecem mais claros, com a data em cinza.
- **Cartão do jogo, em 3 blocos:**
  - **Esquerda:** bloco azul com o dia da semana, o dia, o mês e o horário.
  - **Meio:** a categoria, a ★ (se for categoria sua) e a rodada. Embaixo, "Cooper vs Adversário", com o 📍 na frente do clube que sedia.
  - **Direita:** o status (Responder, ✓ Você vai, Talvez, Não vou, Vitória ou Derrota) e a seta.
  - **Faixa de baixo:** "Próximo: data · adversário".

### Tela do jogo (enquete)
- Tem os botões Vou, Talvez e Não vou, que aparecem só para quem é da categoria e só com a enquete aberta.
- As listas são Vão, Talvez, Não vão e Sem resposta. Em cada grupo, primeiro vêm as jogadoras com ★ naquela categoria. Depois vêm as demais, pela ordem da categoria prioritária delas.
- Antes do nome aparece a sigla colorida da categoria prioritária: EF verde-azulado, 1F azul-claro, 2F azul, 3F magenta, 4F laranja, PF verde e as de idade em amarelo.
- **Só para admin:** tocar num nome marca a resposta de quem respondeu fora do app. Também há os botões Copiar lista para o WhatsApp, Fechar ou Reabrir enquete e Editar jogo.

### Categorias
- **Favoritas:** cada usuária pode favoritar categorias com o ♡. As favoritas sobem para uma seção "Favoritas" no topo. Os favoritos ficam salvos por login, no próprio celular.
- **Separação:** depois das favoritas vêm "Por classe" e "Por idade", com títulos com barrinha laranja e a contagem de categorias.
- **Categoria aberta:** mostra primeiro a chave (e o botão para ver no site da FPT ou o PDF) e depois as jogadoras, com ★ nas prioritárias.
- **Ao tocar numa jogadora:** abre o detalhe dela, com as categorias por classe e por idade e os jogos que ela pode jogar.
- As categorias sempre abrem fechadas, exceto ao voltar do detalhe de uma jogadora.

### Cadastro · Jogadoras
- Tem busca por nome, código FPT ou ID Tênis Integrado.
- A lista mostra o nome, a idade e o status Ativo (anuidade paga) ou Inativo (pendente).
- Admin tem o filtro "Sem categoria" e o botão "+ Nova jogadora".
- **Ficha da jogadora (admin):**
  - Dados: nome, data de nascimento (com idade), código FPT, ID Tênis Integrado e anuidade (Paga ou Pendente).
  - **Categorias em chips do mesmo tamanho, por classe e por idade:**
    - Branco: não joga.
    - Branco com borda azul: joga.
    - Azul com ★: prioritária.
    - Tocar no nome inclui ou tira a categoria. Tocar na estrela marca como prioritária. Pode haver mais de uma prioritária.
  - **Acesso ao app:** criar usuário, definir uma nova senha provisória, marcar como administradora e remover o acesso.
  - Excluir jogadora.
- **Ficha em modo consulta (jogadora):** idade, código FPT, ID Tênis Integrado, anuidade e categorias.

### Cadastro · Categorias (admin)
- Mostra as categorias por classe e por idade, que abrem e fecham. Fechada, a categoria mostra o número de jogadoras e de ★. Aberta, lista as jogadoras e tem os botões "+ Jogadora" e "Editar categoria".
- **Editar categoria:** renomear a sigla, deixar ativa ou fora da edição e excluir (só se não tiver jogos). Mudar a ★ de uma jogadora é feito só na ficha dela.
- **Adicionar jogadoras:** é possível adicionar várias de uma vez, "Com ★" ou "Sem ★".
- **Edições:**
  - Troca de edição, por exemplo Interclubes 2026.
  - Criar a edição do ano seguinte: copia as categorias e as jogadoras de cada uma. Anuidades e jogos começam do zero.
- **Siglas:**
  - Classe + faixa + D para duplas, por exemplo PF2D.
  - Faixas: 1 = 13 a 34 anos, 2 = 35 a 49, 3 = 50 a 59, 4 = 60 ou mais.
  - Especial: EF ou EFD.
  - Idade: 29FA, 40FB, DF40A e similares.
  - Ordem das classes: EF, 1F, 2F, 3F, 4F, PF, com simples e duplas juntas.

### Cadastro · Chaves (admin)
1. **Importar do site da FPT (principal)**
   - Cole os links dos torneios (simples e duplas) e toque em "Buscar chaves". Os links ficam guardados.
   - O app lista as categorias femininas. O filtro "Só com o Cooper" vem ligado por padrão, e "Todas" mostra as demais.
   - Marque as categorias e toque em "Importar".
   - **O que entra:** a chave inteira (todas as rodadas, clubes, datas, horários e resultados, com 📍 em quem sedia) e os jogos do Cooper no Calendário (rodada, data, horário, adversário, local casa ou fora, resultado e próximo confronto).
   - Rodar de novo atualiza as chaves e os resultados.
   - Categorias que não existem no app ficam de fora, por exemplo 2F4D, 4F1D, PF1D, 2F1, 2F4, 3F1, 4F1, 4F4 e PF1.
2. **Enviar o PDF (alternativa)**
   - Envie o PDF da chave de uma categoria. O app lê o PDF no navegador.
   - Na tela "Conferir chave", escolha a categoria e toque em "Confirmar e publicar".
3. **Lista de chaves:** cada chave mostra uma linha de resumo do Cooper, a chave toda e o botão "Jogos, PDF e nova versão", onde dá para adicionar um jogo à mão.

---

## 3. Funcionamento geral

- **Atualização automática:**
  - A cada minuto, e ao voltar para o app, ele confere se há versão nova e recarrega. O GitHub Pages pode levar até cerca de 10 minutos para publicar uma versão nova.
  - Os dados (votos, jogos e jogadoras) também se atualizam.
  - Nada recarrega enquanto alguém está editando, digitando ou com uma categoria aberta.
- **Visual:**
  - Paleta: azul #2A66BF, azul-claro #1399D7, magenta #901D78, laranja #F47009, verde-azulado #248C95 e cinzas.
  - Fontes: Poppins nos títulos, Roboto no texto e Montserrat no logo.
  - A ★ laranja indica categoria prioritária e o ♡ indica favorita.
  - A tela de login tem o logo Cooper Tênis, e a espiral do logo aparece bem clara no fundo das telas.

---

## 4. Técnico

### Arquivos
| Arquivo | Função |
|---|---|
| `index.html` | App inteiro (HTML, CSS e JS) |
| `draw.js` | Leitura da chave em PDF (`parseDraw`) |
| `fpt.js` | Importação das chaves pelo site da FPT |
| `config.js` | URL e chave pública do Supabase |
| `logo.png`, `espiral.png`, `icone.png` | Imagens |
| `supabase_setup.sql`, `supabase_permissoes.sql`, `supabase_v2.sql` | Banco (já aplicados) |
| `jogos/` | App separado "Meus jogos" (tabelas `jg_*`) |

### Banco (Supabase)
- **Tabelas:**
  - `editions`: edição e lista de categorias.
  - `players`: jogadoras, com código FPT (`reg`), ID Tênis Integrado (`tid`), classe e data de nascimento.
  - `roster`: jogadora por categoria, com `main` = prioritária.
  - `categories`: chave publicada (`draw_url`, `draw_name` e `notes.bracket`).
  - `games`: jogos do Cooper, únicos por edição + categoria + rodada.
  - `votes`: respostas da enquete.
  - `fees`: anuidade.
  - `accounts`: usuário, vínculo com a jogadora, admin e troca de senha pendente.
  - `admins`.
- **Funções:** `vote`, `admin_create_login`, `admin_set_password`, `password_changed`, `bootstrap_admin`, `rename_cat`, `is_admin`, `my_player`.
- **Segurança e arquivos:**
  - Leitura só para quem está logado (RLS).
  - Escrita só para admin, exceto o próprio voto.
  - Os PDFs das chaves ficam no bucket público `chaves`.

### Importação FPT
- Usa a mesma API que o site público da FPT usa para mostrar as chaves (`api.tennistool.tenisintegrado.com`), com o token anônimo do próprio site:
  - `token/index`
  - `tournaments/tournament/getTournament` (com `departmentType=1`)
  - `tournaments/tournament_game/getGame` (por `categoryId`)
- O lado mandante vem de `local_mandante` (1 = clube de cima, 2 = de baixo).
- **Atenção:** é uma API interna, sem documentação. Pode mudar ou ser bloqueada sem aviso. Nesse caso, use o envio por PDF.
- **Torneios 2026:**
  - Simples: https://fpt.tenisintegrado.com.br/classes/tournament/23189/draws/762
  - Duplas: https://fpt.tenisintegrado.com.br/classes/tournament/23473/draws/762

### Publicar mudanças
Faça o commit no branch `main` do repositório. O GitHub Pages publica, e os celulares atualizam sozinhos.
