-- Interclubes · a jogadora atualiza o próprio cadastro
-- Rodar uma vez no SQL Editor do Supabase.
-- Ela só muda: nome, data de nascimento, código FPT, ID Tênis Integrado e anuidade da edição.
-- Categorias, acesso e exclusão continuam só com a administração.

create or replace function public.update_my_player(
  p_edition uuid, p_name text, p_birth date, p_reg text, p_tid text, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select player_id into pid from accounts where user_id = auth.uid();
  if pid is null then raise exception 'Seu usuário não está ligado a uma jogadora'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Informe o nome'; end if;
  update players set name = trim(p_name), birth_date = p_birth,
    reg = nullif(trim(coalesce(p_reg, '')), ''), tid = nullif(trim(coalesce(p_tid, '')), '')
  where id = pid;
  if p_edition is not null and p_paid is not null then
    insert into fees (edition_id, player_id, paid) values (p_edition, pid, p_paid)
    on conflict (edition_id, player_id) do update set paid = excluded.paid;
  end if;
end $$;

revoke all on function public.update_my_player(uuid, text, date, text, text, boolean) from public, anon;
grant execute on function public.update_my_player(uuid, text, date, text, text, boolean) to authenticated;
