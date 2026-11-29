-- Interclubes · atualização automática das chaves da FPT (12h e 00h, horário de Brasília)
-- AINDA NÃO USADO: por enquanto a atualização é só pelo botão "Atualizar agora" no app.
-- Para ativar o automático: rodar uma vez no SQL Editor do Supabase e publicar a função ic-auto (pasta supabase/functions/ic-auto).

create table if not exists public.ic_auto_cfg (
  id int primary key default 1 check (id = 1),
  chave text not null default encode(gen_random_bytes(24), 'hex'),
  links jsonb not null default '["https://fpt.tenisintegrado.com.br/classes/tournament/23189/draws/762","https://fpt.tenisintegrado.com.br/classes/tournament/23473/draws/762"]'::jsonb,
  atualizado text,
  resumo jsonb,
  ativo boolean not null default true
);
alter table public.ic_auto_cfg enable row level security;
insert into public.ic_auto_cfg (id) values (1) on conflict do nothing;

-- o app lê a data da última atualização e os links (a chave nunca sai do banco)
create or replace function public.ic_auto_info() returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('atualizado', atualizado, 'links', links, 'ativo', ativo, 'resumo', resumo)
  from ic_auto_cfg where id = 1 and auth.uid() is not null;
$$;
-- a administração salva os links dos torneios
create or replace function public.ic_auto_links(p_links jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Só a administração pode mudar'; end if;
  update ic_auto_cfg set links = p_links where id = 1;
end $$;
revoke all on function public.ic_auto_info() from public, anon;
revoke all on function public.ic_auto_links(jsonb) from public, anon;
grant execute on function public.ic_auto_info() to authenticated;
grant execute on function public.ic_auto_links(jsonb) to authenticated;

-- 15h e 3h UTC = 12h e 0h em Brasília
select cron.schedule('ic-auto-fpt', '0 3,15 * * *', $c$
  select net.http_post(
    url := 'https://yvicepvgbooqmdjtrbuv.supabase.co/functions/v1/ic-auto',
    headers := jsonb_build_object('Content-Type','application/json','x-auto-key',(select chave from public.ic_auto_cfg where id=1)),
    body := '{}'::jsonb, timeout_milliseconds := 300000)
  where coalesce((select ativo from public.ic_auto_cfg where id=1), false);
$c$);

-- para desligar: update public.ic_auto_cfg set ativo = false where id = 1;
-- para remover o agendamento: select cron.unschedule('ic-auto-fpt');
