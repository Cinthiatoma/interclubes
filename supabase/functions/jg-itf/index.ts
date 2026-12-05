// Busca as chaves de um torneio no site da ITF Masters (tournamentsoftware) e devolve no formato do app Meus jogos.
const BASE = 'https://itfmasters.tournamentsoftware.com';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const COOKIE = 'st=l=1046&exp=46754.5&c=1&cp=31';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const ent = (s: string) => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();

async function get(path: string, xhr = false) {
  const r = await fetch(BASE + path, { headers: { 'User-Agent': UA, 'Cookie': COOKIE, 'Accept-Language': 'en', ...(xhr ? { 'X-Requested-With': 'XMLHttpRequest' } : {}) }, redirect: 'follow' });
  const t = await r.text();
  if (!r.ok) throw new Error(`ITF respondeu ${r.status} em ${path}`);
  if (/cookiewall/i.test(r.url)) throw new Error('O site da ITF pediu confirmação de cookies.');
  return t;
}

function parseBracket(html: string) {
  const heads = [...html.matchAll(/js-subheading">([^<]*)</g)].map(m => ent(m[1]));
  const slides = html.split(/<swiper-slide\b/).slice(1);
  const rows: unknown[] = [];
  slides.forEach((slide, i) => {
    const round = heads[i] || `Round ${i + 1}`;
    for (const block of slide.split('<div class="match">').slice(1)) {
      const cut = block.indexOf('match__result');
      const top = cut >= 0 ? block.slice(0, cut) : block;
      const sides = top.split(/<div class="match__row[ "]/).slice(1, 3);
      if (sides.length < 2) continue;
      const names = sides.map(s => [...s.matchAll(/match__row-title-value-content">[\s\S]*?nav-link__value">([^<]*)</g)].map(m => ent(m[1])).filter(n => n && !/^bye$/i.test(n)));
      if (!names[0].length && !names[1].length) continue;
      const w = sides[0].startsWith('has-won') ? 1 : sides[1].startsWith('has-won') ? 2 : 0;
      const msg = (top.match(/match__message">([^<]*)</) || [])[1];
      const rest = cut >= 0 ? block.slice(cut) : '';
      const sets = [...rest.matchAll(/<ul class="points">([\s\S]*?)<\/ul>/g)].map(m => [...m[1].matchAll(/<li[^>]*>\s*(\d+)/g)].map(x => x[1])).filter(s => s.length >= 2);
      const score = sets.map(s => `${s[0]}-${s[1]}`).join(' ');
      const foot = block.indexOf('match__footer');
      const date = foot >= 0 ? ((block.slice(foot).match(/nav-link__value">([^<]*)</) || [])[1] || '') : '';
      rows.push([round, names[0], names[1], w, score, msg ? ent(msg) : '', ent(date), '']);
    }
  });
  return rows;
}

function parseMatchList(html: string) {
  const rows: unknown[] = [];
  for (const block of html.split('<div class="match">').slice(1)) {
    const hb = block.indexOf('match__body'); const head = hb >= 0 ? block.slice(0, hb) : '';
    const round = ent((head.match(/nav-link__value">([^<]*)</) || [])[1] || '');
    const r = parseBracket('<swiper-slide>' + '<div class="match">' + (hb >= 0 ? block.slice(hb) : block));
    for (const x of r as unknown[][]) { x[0] = round; rows.push(x); }
  }
  return rows;
}

// ---------- busca pelo nome (ex.: "MT400 São Paulo") ----------
const iso = (d: Date) => d.toISOString().slice(0, 10);
async function search(q: string) {
  const now = new Date(); const from = new Date(now.getTime() - 150 * 864e5), to = new Date(now.getTime() + 300 * 864e5);
  const body = new URLSearchParams({ 'Page': '1', 'TournamentFilter.Q': q, 'TournamentFilter.DateFilterType': '0', 'TournamentFilter.StartDate': iso(from), 'TournamentFilter.EndDate': iso(to) });
  const r = await fetch(BASE + '/find/tournament/DoSearch', { method: 'POST', body, headers: { 'User-Agent': UA, 'Cookie': COOKIE, 'Accept-Language': 'en', 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/x-www-form-urlencoded' } });
  const h = await r.text(); if (!r.ok) throw new Error(`ITF respondeu ${r.status} na busca`);
  const out: { id: string; name: string; local: string; start: string; end: string; cat: string }[] = []; const seen = new Set<string>();
  for (const b of h.split('<li class="list__item">').slice(1)) {
    const id = (b.match(/tournament\?id=([0-9A-F-]{36})/i) || [])[1]; if (!id || seen.has(id.toUpperCase())) continue; seen.add(id.toUpperCase());
    const name = ent((b.match(/media__title[\s\S]*?nav-link__value">([^<]*)</) || [])[1] || '');
    const local = ent(((b.match(/media__subheading">[\s\S]*?nav-link__value">([\s\S]*?)<\/span>/) || [])[1] || '').replace(/<[^>]+>/g, ''));
    const ds = [...b.matchAll(/<time datetime="(\d{4}-\d{2}-\d{2})/g)].map(x => x[1]);
    const cat = ent((b.match(/tag tag--soft">([^<]*)</) || [])[1] || '');
    out.push({ id: id.toUpperCase(), name, local, start: ds[0] || '', end: ds[1] || ds[0] || '', cat });
  }
  return out;
}
// escolhe o torneio: o que está acontecendo, senão o próximo, senão o mais recente
function pick(list: { start: string; end: string }[]) {
  const today = iso(new Date());
  return list.find(t => t.start <= today && t.end >= today)
    || [...list].filter(t => t.start > today).sort((a, b) => a.start.localeCompare(b.start))[0]
    || [...list].sort((a, b) => b.end.localeCompare(a.end))[0];
}

// ---------- aba Matches: a programação do dia (o mesmo que o PDF do OP) ----------
function parseDay(html: string) {
  const RD = (r: string) => { const m = r.match(/^Round of (\d+)$/i); if (m) return 'R' + m[1]; const g = r.match(/^Round (\d+)$/i); if (g) return 'RR' + g[1]; return ({ 'Semi final': 'SF', 'Quarter final': 'QF', 'Final': 'Final' } as Record<string, string>)[r] || r; };
  const out: unknown[] = [];
  for (const c of html.split(/<h5 class="[^"]*match-group__header[^"]*">/).slice(1)) {
    const court = ent(c.slice(0, c.indexOf('<')));
    for (const it of c.split('match-group__subheader').slice(1)) {
      const sub = ent((it.match(/<time[^>]*>([^<]*)<\/time>/) || it.match(/nav-link__value">([^<]*)</) || [])[1] || '');
      const order = +((sub.match(/^(\d+)\./) || [])[1] || 0) || null;
      const time = (sub.match(/(\d{1,2}:\d{2})/) || [])[1] || '';
      const kind = /not before/i.test(sub) ? 'not before' : /starting at/i.test(sub) || (time && !/follow|after/i.test(sub)) ? 'starting at' : 'followed by';
      const mi = it.indexOf('class="match '); if (mi < 0) continue;
      const m = it.slice(mi); const bi = m.indexOf('match__body');
      const heads = [...m.slice(0, bi).matchAll(/nav-link__value">([^<]*)</g)].map(x => ent(x[1]));
      const draw = heads[0] || '';
      const rows = m.slice(bi).split(/<div class="match__row[ "]/).slice(1, 3);
      const side = (r: string) => [...r.matchAll(/match__row-title-value-content">[\s\S]*?nav-link__value">([^<]*)</g)].map(x => ent(x[1]));
      const A = side(rows[0] || ''), B = side(rows[1] || '');
      const seed = (s: string[]) => { const x = (s[0] || '').match(/\[(\d+)/); return x ? +x[1] : null; };
      const strip = (s: string[]) => s.map(n => n.replace(/\s*\[[^\]]*\]\s*/g, '').trim()).filter(n => n && !/^bye$/i.test(n));
      out.push({ event: draw.split(' - ')[0].trim(), draw, num: null, round: RD(heads[1] || ''), court, kind, time, order, a: strip(A), b: strip(B), seedA: seed(A), seedB: seed(B), note: /after rest/i.test(sub) ? sub.replace(/^\d+\.\s*/, '') : '' });
    }
  }
  return out;
}
async function matches(id: string) {
  const lid = id.toLowerCase();
  const first = await get(`/tournament/${lid}/Matches`);
  const days = [...new Set([...first.matchAll(/\/matches\/(\d{8})/gi)].map(x => x[1]))].sort();
  const ops: { date: string; matches: unknown[] }[] = [];
  await Promise.all(days.map(async d => {
    try { const ms = parseDay(await get(`/tournament/${lid}/matches/${d}`)); if (ms.length) ops.push({ date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, matches: ms }); } catch (_) { /* dia sem jogos */ }
  }));
  return ops.sort((a, b) => a.date.localeCompare(b.date));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const u = new URL(req.url);
    let id = u.searchParams.get('id') || ''; let q = u.searchParams.get('q') || ''; let found: unknown = null; let candidatos: unknown[] = [];
    if (req.method === 'POST') { try { const b = await req.json(); id = b.id || id; q = b.q || q; } catch (_) { /* sem corpo */ } }
    id = (String(id || q).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i) || [])[0] || '';
    if (!id && q) {
      const q2 = String(q).replace(/\bMT\s+(\d{3,4})\b/i, 'MT$1').trim();
      let list = await search(q2); if (!list.length && q2 !== q) list = await search(q);
      if (!list.length) return json({ error: `Não achei nenhum torneio "${q2}" no site da ITF.` }, 404);
      const t = pick(list) as { id: string }; id = t.id; found = t; candidatos = list;
    }
    if (!id) return json({ error: 'Informe o nome do torneio na ITF (ex.: MT400 São Paulo).' }, 400);
    const list = await get(`/sport/draws.aspx?id=${id}`);
    const name = ent((list.match(/<h2[^>]*>\s*([^<]+?)\s*<\/h2>/) || [])[1] || '');
    const draws = list.split('<tr').map(tr => { const m = tr.match(/href="draw\.aspx\?id=[^"&]+&(?:amp;)?draw=(\d+)"[^>]*>([^<]+)</); return m ? { n: m[1], key: ent(m[2]), rr: /Round Robin/i.test(tr) } : null; }).filter(Boolean) as { n: string; key: string; rr: boolean }[];
    const out: Record<string, unknown[]> = {}; const fail: string[] = [];
    const ops = matches(id).catch(() => [] as { date: string; matches: unknown[] }[]);
    for (let i = 0; i < draws.length; i += 8) {
      await Promise.all(draws.slice(i, i + 8).map(async d => {
        try {
          const path = `/tournament/${id.toLowerCase()}/Draw/${d.n}/${d.rr ? 'GetMatchesContent' : 'GetDrawContent'}?tabindex=1`;
          const html = await get(path, true);
          const rows = d.rr ? parseMatchList(html) : parseBracket(html);
          if (rows.length) out[d.key] = rows;
        }
        catch (_) { fail.push(d.key); }
      }));
    }
    const order = draws.map(d => d.key).filter(k => out[k]);
    const sorted: Record<string, unknown[]> = {}; for (const k of order) sorted[k] = out[k];
    if (!order.length && !(await ops).length) return json({ error: 'Não achei chaves nem jogos nesse torneio.' }, 404);
    return json({ id, name, torneio: found, candidatos, total: draws.length, draws: sorted, ops: await ops, failed: fail, at: new Date().toISOString() });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 502);
  }
});
