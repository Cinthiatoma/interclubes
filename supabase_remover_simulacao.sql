-- Remove a simulação de chaves (4F3, PF2, 2F2, 45FB, 40FB, DF40B) e devolve as chaves originais.
-- 1) apaga os jogos simulados (e os votos deles)
delete from games where notes = 'SIMULACAO';
-- 2) categorias que já tinham chave: volta a chave original guardada em "orig"
update categories set
  notes     = (notes::jsonb -> 'orig' ->> 'notes'),
  draw_url  = (notes::jsonb -> 'orig' ->> 'draw_url'),
  draw_name = (notes::jsonb -> 'orig' ->> 'draw_name'),
  draw_at   = (notes::jsonb -> 'orig' ->> 'draw_at')::timestamptz
where draw_name = 'Simulação' and notes::jsonb ? 'orig';
-- 3) categorias que não tinham chave: só limpa
update categories set notes = null, draw_url = null, draw_name = null, draw_at = null
where draw_name = 'Simulação';
