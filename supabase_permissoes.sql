-- Interclubes: libera o acesso do site às tabelas (projetos novos do Supabase exigem isso).
grant usage on schema public to anon, authenticated;
grant select on editions, roster, categories, games, votes to anon;
grant select, insert, update, delete on editions, players, roster, categories, games, votes, admins to authenticated;
grant select on players_public to anon, authenticated;
grant execute on function is_admin() to anon, authenticated;
grant execute on function cast_vote(uuid, uuid, text, text) to anon, authenticated;
