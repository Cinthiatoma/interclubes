// Interclubes · atualização automática das chaves da FPT (meio-dia e meia-noite, horário de Brasília).
// Chamada pelo pg_cron com o cabeçalho x-auto-key (guardado em ic_auto_cfg) ou pelo botão "Atualizar agora" (admin).
// Faz o mesmo que o botão "Importar" da tela Chaves: para cada categoria feminina dos torneios configurados
// que existe na edição atual e tem o Cooper, grava a chave inteira e os jogos do Cooper.
import { createClient } from 'npm:@supabase/supabase-js@2';
// @ts-ignore módulo JS do próprio app
import { fptTournamentId, fptTournament, fptDraw } from './fpt.js';

const URL_SB = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const db = createClient(URL_SB, SRK, { auth: { persistSession: false } });
const CLUB = 'Cooper', CLUB_RE = /coopercotia|cooper\b/i;
const pad = (n: number) => String(n).padStart(2, '0');
const rotulo = (auto: boolean) => { const n = new Date(Date.now() - 3 * 3600e3); return `${pad(n.getUTCDate())}/${pad(n.getUTCMonth() + 1)} às ${pad(n.getUTCHours())}:${pad(n.getUTCMinutes())}` + (auto ? ' (automático)' : ''); };
async function ck<T>(p: PromiseLike<{ data: T; error: unknown }>) { const r = await p; if (r.error) throw r.error; return r.data; }
// deno-lint-ignore no-explicit-any
const oppPlace = (g: any) => { const opp = String(g.opp || '').split(' ou ')[0]; return g.home === true ? CLUB : g.home === false && !/ ou /.test(g.opp) ? opp.replace(/-[A-Z]$/, '') : ''; };

async function roda() {
  const cfg = await ck(db.from('ic_auto_cfg').select('links').eq('id', 1).single()) as { links: string[] };
  const ed = await ck(db.from('editions').select('id, year, cats').order('year', { ascending: false }).limit(1).single()) as { id: string; year: number; cats: string[] };
  const old = await ck(db.from('games').select('cat, round_no, place').eq('edition_id', ed.id)) as { cat: string; round_no: number; place: string }[];
  const ids = [...new Set((cfg.links || []).map(fptTournamentId).filter(Boolean))] as string[];
  const res: Record<string, unknown> = {};
  for (const tid of ids) {
    const t = await fptTournament(tid);
    for (const c of t.cats) {
      if (!c.cat || !(ed.cats || []).includes(c.cat)) continue;
      try {
        const d = await fptDraw(tid, c.id, CLUB_RE, c.entries);
        if (!d || !d.club) continue;
        const bracket = { title: d.title, entries: d.entries, rounds: d.rounds, matches: d.matches, source: 'fpt' };
        await ck(db.from('categories').upsert({ edition_id: ed.id, cat: c.cat, draw_url: c.url, draw_name: 'Site da FPT', draw_at: new Date().toISOString(), notes: JSON.stringify({ bracket }) }));
        // deno-lint-ignore no-explicit-any
        const rows = d.games.map((g: any) => { if (!g.slot || !g.slot.day) return null;
          const o = old.find(x => x.cat === c.cat && x.round_no === g.round_no);
          return { edition_id: ed.id, cat: c.cat, round_no: g.round_no, round: g.round, date: `${ed.year}-${pad(g.slot.month)}-${pad(g.slot.day)}`, time: g.slot.time || '', opp: g.opp, next: g.next || '', venue: '',
            place: (o && o.place) || oppPlace(g), result: g.score ? (g.won ? 'Vitória ' : 'Derrota ') + g.score : null }; }).filter(Boolean);
        if (rows.length) await ck(db.from('games').upsert(rows, { onConflict: 'edition_id,cat,round_no' }));
        res[c.cat] = rows.length;
      } catch (e) { res[c.cat] = 'erro: ' + String((e as Error).message || e); }
    }
  }
  return res;
}

async function ehAdmin(req: Request) {
  const auth = req.headers.get('Authorization') || ''; if (!auth) return false;
  const c = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u } = await c.auth.getUser(); if (!u?.user) return false;
  const { data } = await c.rpc('is_admin'); return data === true;
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const resp = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { data: cfg } = await db.from('ic_auto_cfg').select('chave').eq('id', 1).single();
    const cron = !!cfg && req.headers.get('x-auto-key') === cfg.chave;
    if (!cron && !(await ehAdmin(req))) return resp({ error: 'não autorizado' }, 401);
    const cats = await roda();
    const atualizado = rotulo(cron);
    await db.from('ic_auto_cfg').update({ atualizado, resumo: { cats, por: cron ? 'agendado' : 'botão' } }).eq('id', 1);
    return resp({ atualizado, cats });
  } catch (e) {
    return resp({ error: String((e as Error).message || e) }, 500);
  }
});
