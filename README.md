# Interclubes · Cooper Tênis

App do time para o Interclubes da FPT: calendário de jogos, enquete de presença, busca de jogadoras, categorias, cadastro e chaves em PDF.

- Site estático (index.html, draw.js, config.js e imagens), publicado no GitHub Pages.
- Dados no Supabase. Cada jogadora entra com usuário e senha; a administração cria o acesso com uma senha provisória e ela troca no primeiro login.
- Administradoras (accounts.is_admin) editam cadastro, categorias, jogos e enviam as chaves. O PDF da chave é lido no navegador (pdf.js) e os jogos da Cooper viram jogos no calendário.

## Banco
1. `supabase_setup.sql`: estrutura inicial (já rodado).
2. `supabase_permissoes.sql`: permissões (já rodado).
3. `supabase_v2.sql`: versão 2 (login por usuário, ficha, anuidade, categoria principal, chaves). Rode uma vez no SQL Editor.
4. Primeira administradora, à parte, trocando usuário e senha:
   `select bootstrap_admin('cinthia.toma', 'SenhaProvisoria1', 'Cinthia Toma');`

## Meus jogos (pasta `jogos/`)
App separado para acompanhar chaves e horários de torneios. Usa as tabelas `jg_*` do mesmo Supabase (leitura pública, edição só para quem está em `jg_admins`) e o mesmo login.
