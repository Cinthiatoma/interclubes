# Interclubes

App da equipe para o Interclubes da FPT: calendário de jogos, listas de jogadoras por categoria, busca por nome e enquete de presença por jogo.

- Site estático (index.html + config.js), publicado no GitHub Pages.
- Dados no Supabase. As jogadoras não precisam de conta: escolhem o nome e confirmam com o Registro FPT.
- Só administradoras (e-mails na tabela `admins`) criam e editam edições, jogos e listas.

## Configuração
1. No Supabase, rode `supabase_setup.sql` em SQL Editor (trocando SEU_EMAIL_AQUI pelo seu e-mail).
2. Em Authentication > URL Configuration, coloque o endereço do site em Site URL.
3. Preencha `config.js` com a Project URL e a anon public key.
