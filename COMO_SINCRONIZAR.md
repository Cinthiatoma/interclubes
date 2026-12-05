# Como manter o Claude e o OpenCode sincronizados

O GitHub (este repositório) é o lugar oficial do código. O Claude (claude.ai) e o OpenCode (no seu computador) leem e gravam aqui. O que um envia com **push**, o outro recebe com **pull**.

## Uma vez só: preparar o computador

1. Abra o Terminal e vá até a pasta onde quer guardar o projeto (ex.: `cd ~/Documentos`).
2. Se ainda não tem a pasta do projeto: `git clone https://github.com/Cinthiatoma/interclubes.git`
3. Entre nela: `cd interclubes` e abra o OpenCode aí dentro (`opencode`).

Se você já tinha uma pasta antiga com o código, confira com `git remote -v` que ela aponta para `Cinthiatoma/interclubes`. Se não for um clone (sem `.git`), clone de novo como no passo 2 e use a pasta nova.

## Toda vez que for usar o OpenCode

1. **Começo:** peça ao OpenCode "faça git pull" (ou rode `git pull`). Assim você recebe o que o Claude mudou.
2. Faça as alterações normalmente.
3. **Fim:** peça "faça commit e push no main" (publica no site) ou "faça push num branch de rascunho" (para revisar antes).

O arquivo `AGENTS.md` já diz isso ao OpenCode, então ele deve lembrar sozinho; os passos acima são para conferir.

## Do lado do Claude

As conversas do Claude sempre começam com `git pull` e terminam com commit e push. Então, depois que o Claude disser que publicou, basta um `git pull` no OpenCode para ver a mudança.

## Se der conflito

Acontece quando os dois mexeram no mesmo trecho ao mesmo tempo. Não apague nada: peça ao OpenCode "explique o conflito e me mostre as duas versões", ou peça ao Claude para resolver.

## Para ver o que mudou

- No site do GitHub: https://github.com/Cinthiatoma/interclubes/commits/main
- No terminal: `git log --oneline -10`
