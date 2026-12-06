// Atualização automática (meio-dia e meia-noite, horário de Brasília) dos torneios ativos,
// seja qual for a fonte: ITF (chaves + aba Matches), FPT (chaves das categorias importadas) e Superliga (Letzplay).
// Chamada pelo pg_cron com o cabeçalho x-auto-key (guardado em jg_auto_cfg).
import { createClient } from 'npm:@supabase/supabase-js@2';
const URL_SB = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(URL_SB, SRK, { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
type Row = [string, string[], string[], number, string, string, string, string];
type Op = { event: string; num: number | null; round: string; court: string; kind: string; time: string; order: number | null; a: string[]; b: string[]; seedA?: number | null; seedB?: number | null; note?: string };

// ---------- datas em Brasília ----------
const hojeSP = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const diaAntes = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const pad = (n: number) => String(n).padStart(2, '0');
const rotulo = () => { const n = new Date(Date.now() - 3 * 3600e3); return `${pad(n.getUTCDate())}/${pad(n.getUTCMonth() + 1)} às ${pad(n.getUTCHours())}:${pad(n.getUTCMinutes())} (automático)`; };

// ---------- gravação no banco (o mesmo formato que o app grava) ----------
async function ck<T>(p: PromiseLike<{ data: T; error: unknown }>) { const r = await p; if (r.error) throw r.error; return r.data; }
async function gravaChaves(tid: string, draws: Record<string, Row[]>) {
  for (const [nome, rows] of Object.entries(draws)) {
    await ck(db.from('jg_chaves').delete().eq('torneio_id', tid).eq('nome', nome));
    const c = await ck(db.from('jg_chaves').insert({ torneio_id: tid, nome }).select('id').single()) as { id: number };
    const linhas = rows.map((r, i) => ({ chave_id: c.id, posicao: i, rodada: r[0] || null, lado_a: r[1] || [], lado_b: r[2] || [], vencedor: Number(r[3]) || 0, placar: r[4] || null, aviso: r[5] || null, data: r[6] || null, hora: r[7] || null }));
    for (let i = 0; i < linhas.length; i += 500) await ck(db.from('jg_jogos_chave').insert(linhas.slice(i, i + 500)));
  }
}
// troca as programações daquela fonte (mesmo arquivo + escopo) pelas novas, uma por dia
async function gravaOps(tid: string, file: string, scope: string | null, daChave: boolean, dias: { date: string; matches: Op[] }[]) {
  const total = dias.reduce((n, d) => n + d.matches.length, 0);
  if (!total) return 0; // veio vazio: não apaga a programação que já está salva
  let q = db.from('jg_programacoes').delete().eq('torneio_id', tid).eq('arquivo', file);
  q = scope ? q.eq('escopo', scope) : q.is('escopo', null);
  await ck(q);
  const agora = new Date().toISOString(); let n = 0;
  for (const d of dias) {
    if (!d.matches.length) continue;
    const p = await ck(db.from('jg_programacoes').insert({ torneio_id: tid, arquivo: file, data: d.date, publicada: agora, enviada_em: agora, escopo: scope, oculta: false, manual: false, da_chave: daChave }).select('id').single()) as { id: number };
    await ck(db.from('jg_jogos').insert(d.matches.map(m => ({ programacao_id: p.id, categoria: m.event || null, numero: m.num ?? null, rodada: m.round || null, quadra: m.court || null, tipo: m.kind || null, hora: m.time || null, ordem: m.order ?? null, lado_a: m.a || [], lado_b: m.b || [], cabeca_a: m.seedA ?? null, cabeca_b: m.seedB ?? null, obs: m.note || null }))));
    n += d.matches.length;
  }
  return n;
}
// jogos com data e hora vindos da chave (FPT e Superliga) → uma programação por dia, como o putOps do app
const ROUNDS: Record<string, string> = { 'Round of 128': '1ª rodada', 'Round of 64': '1ª rodada', 'Round of 32': '2ª rodada', 'Round of 16': 'Oitavas', 'Quarter final': 'Quartas', 'Semi final': 'Semi', 'Final': 'Final' };
function porDia(list: { event: string; date: string; time: string; court?: string; round: string; a: string[]; b: string[] }[]) {
  const by: Record<string, Op[]> = {};
  list.forEach((m, i) => { if (m.date && m.time) (by[m.date] = by[m.date] || []).push({ event: m.event, num: null, round: ROUNDS[m.round] || m.round, court: m.court || '', kind: 'starting at', time: m.time, order: i, a: m.a, b: m.b, note: '' }); });
  return Object.entries(by).map(([date, matches]) => ({ date, matches }));
}

// ---------- chamadas às outras funções (jg-itf, jg-letz) ----------
async function fn(name: string, body: unknown) {
  const r = await fetch(`${URL_SB}/functions/v1/${name}`, { method: 'POST', headers: { Authorization: `Bearer ${SRK}`, apikey: SRK, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || `${name} respondeu ${r.status}`);
  return j;
}

// ---------- FPT (mesma API pública que o app usa) ----------
const FPT_API = 'https://api.tennistool.tenisintegrado.com/', FPT_HOST = 'fpt.tenisintegrado.com.br';
let fptTok = '';
async function fptPost(path: string, body: Record<string, string>) { const r = await fetch(FPT_API + path, { method: 'POST', body: new URLSearchParams(body) }); if (!r.ok) throw new Error('a FPT respondeu ' + r.status); return r.json(); }
async function fptBase(tid: string) {
  if (!fptTok) fptTok = (await fptPost('token/index', { language: 'pt-BR', host: FPT_HOST, system: '2' })).token;
  return { language: 'pt-BR', host: FPT_HOST, token: fptTok, system: '2', tournamentId: String(tid) };
}
const normD = (s: string) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');
// mesma convenção de siglas do Interclubes (fptMapCat em fpt.js):
// classe/principiante/especial + idade (1: 13–34, 2: 35–49, 3: 50–59, 4: 60+) + D de duplas
function fptCode(desc: string) {
  const d = normD(desc); const dup = /dupla/.test(d) ? 'D' : '';
  const m = d.match(/(\d)\D{0,3}classe/); let cls = m ? m[1] + 'F' : /principiante/.test(d) ? 'PF' : /especial/.test(d) ? 'EF' : null;
  if (!cls) return String(desc || '').replace(/\s+/g, ' ').trim();
  if (/masc/.test(d)) cls = cls.replace('F', 'M'); else if (/mista/.test(d)) cls = cls.replace('F', 'X');
  let age = '';
  if (!cls.startsWith('E')) {
    if (/60/.test(d)) age = '4';
    else if (/\b50\b/.test(d)) age = '3';
    else if (/\b35\b/.test(d)) age = '2';
    else if (/\b11\b|infantil/.test(d)) age = '';
    else if (/\b13\b/.test(d)) age = '1';
  }
  return cls + age + dup;
}
async function fptCats(tid: string) {
  const base = await fptBase(tid); let reg: Record<string, unknown> = {};
  for (const dt of ['1', '2', '3', '4', '5']) { const t = await fptPost('tournaments/tournament/getTournament', { ...base, departmentType: dt }); reg = t.registers || {}; if (((reg.category as unknown[]) || []).length) break; }
  return ((reg.category as { id_categoria: string; descricao: string }[]) || []).map(c => ({ id: String(c.id_categoria), desc: String(c.descricao || '').replace(/\s+/g, ' ').trim() }));
}
// deno-lint-ignore no-explicit-any
async function fptDraw(tid: string, cat: { id: string; desc: string }): Promise<{ code: string; rows: Row[]; games: any[] } | null> {
  const g = await fptPost('tournaments/tournament_game/getGame', { ...(await fptBase(tid)), categoryId: String(cat.id) });
  const rg = (g.registers || [])[0]; if (!rg || !rg.caixas || !rg.caixas.length) return null;
  // deno-lint-ignore no-explicit-any
  const rows: Row[] = [], games: any[] = [], code = fptCode(cat.desc);
  // deno-lint-ignore no-explicit-any
  const names = (side: any[]) => (side || []).map(p => String(p.nome || '').replace(/\s+/g, ' ').trim()).filter(n => n && !/^bye$/i.test(n));
  for (const cx of rg.caixas) {
    const cols = cx.dados_caixa || []; const R = cols.length;
    // deno-lint-ignore no-explicit-any
    cols.forEach((col: any, ci: number) => (col.dados_sub_caixa || []).forEach((m: any) => {
      const rr = /round.?robin|grupo/i.test(m.descricao_rodada || '') || rg.caixas.length > 1 && R === 1;
      const left = R - 1 - ci;
      const round = rr ? (cx.titulo_caixa ? 'Grupo ' + cx.titulo_caixa : 'Grupo') : ['Final', 'Semi final', 'Quarter final', 'Round of 16', 'Round of 32', 'Round of 64'][left] || 'Round of 128';
      const P = m.participantes || {}; const a = names(P['1']), b = names(P['2']);
      if (m.jogo_com_bye && !(a.length && b.length)) { rows.push([round, a, b, a.length ? 1 : b.length ? 2 : 0, '', '', '', '']); return; }
      const sd = m.seeds || {}; const tag = (s: string[], k: string) => s.length && sd[k] ? [s[0] + ` [${sd[k]}]`, ...s.slice(1)] : s;
      const w = m.lado_vencedor == 1 ? 1 : m.lado_vencedor == 2 ? 2 : 0;
      const det = m.resultado_detalhado || {}; const sets = Object.keys(det['1'] || {}).filter(k => /^\d+$/.test(k)).sort((x, y) => +x - +y);
      const score = w ? sets.map(k => `${((det['1'][k] || [])[0] || {}).resultado ?? ''}-${(((det['2'] || {})[k] || [])[0] || {}).resultado ?? ''}`).join(' ') || (m.resultado ? `${m.resultado['1']}-${m.resultado['2']}` : '') : '';
      const iso = m.date_iso || (/^\d{2}\/\d{2}/.test(m.dt_jogo || '') ? `${(m.dt_limite || '').slice(6, 10) || new Date().getFullYear()}-${m.dt_jogo.slice(3, 5)}-${m.dt_jogo.slice(0, 2)}` : '');
      const time = String(m.time_iso || m.hr_jogo || '').slice(0, 5);
      const court = [m.local && (m.local.nome_local_abreviado || m.local.nome_local), m.court].filter(Boolean).join(' · ');
      rows.push([round, tag(a, '1'), tag(b, '2'), w, score, /w\.?o/i.test(m.status || '') ? 'Walkover' : '', iso ? iso.split('-').reverse().join('/') : '', time]);
      if (iso && time && a.length && b.length) games.push({ event: code, date: iso, time, court, round, a, b });
    }));
  }
  return { code, rows, games };
}


// ---------- SIMULAÇÃO (torneios de teste com extra.sim) ----------
// Semeia 3 torneios (ITF, FPT, Superliga) com chaves completas e datas planejadas; cada atualização
// "joga" o próximo dia de jogos de todos os simulados juntos (o dia mais cedo que ainda tem jogo aberto).
const ME = { itf: 'Cinthia TOMA', fpt: 'Cinthia Toma', letz: 'Cinthia Sayuri Toma' };
const POOL = ['Ana PAULA', 'Beatriz LIMA', 'Carla SOUZA', 'Daniela ROCHA', 'Elisa MOURA', 'Fernanda CRUZ', 'Gabriela NUNES', 'Helena PRADO', 'Isabel COSTA', 'Juliana REIS', 'Karina MELO', 'Luciana PINTO', 'Marina ALVES', 'Natalia GOMES', 'Olivia RAMOS', 'Patricia DIAS', 'Renata LOPES', 'Sabrina VAZ', 'Tatiana LEAL', 'Vanessa BRITO', 'Adriana SILVA', 'Bianca TORRES', 'Camila FARIA', 'Denise CAMPOS', 'Erica MATOS', 'Flavia PIRES', 'Gisele ARAUJO', 'Ingrid BARROS'];
const MEN = ['Marcelo CORSINI', 'Paulo DE MORAES', 'Andre NOGUEIRA', 'Lucas DIAZ', 'Felipe TORELLI', 'Rafael MOTA', 'Bruno SALES', 'Diego FARIAS', 'Eduardo LEMOS', 'Gustavo PRADO', 'Henrique BASTOS', 'Igor TAVARES', 'Joao VIEIRA', 'Leonardo CUNHA', 'Mauricio GUEDES', 'Rodrigo PAUL'];
const RNAME = (n: number) => n === 2 ? 'Final' : n === 4 ? 'Semi final' : n === 8 ? 'Quarter final' : 'Round of ' + n;
const cap = (s: string) => s.split(' ').map(w => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');
let seedN = 7; const rnd = () => { seedN = (seedN * 9301 + 49297) % 233280; return seedN / 233280; };
const pickN = (arr: string[], n: number, skip: string[] = []) => { const a = arr.filter(x => !skip.includes(x)); const out: string[] = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return out; };
const br = (iso: string) => iso.split('-').reverse().join('/');
const hm = (base: string, add: number) => { const [h, m] = base.split(':').map(Number); const t = h * 60 + m + add; return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
// cat: { key, code, size, dupla, eu (participa?), parceiro, rodadas: [[data ISO, hora base], ...] }
// deno-lint-ignore no-explicit-any
function montaChave(c: any, fonte: 'itf' | 'fpt' | 'letz') {
  const fmt = (s: string) => fonte === 'itf' ? s : cap(s);
  const nTeams = c.size; const used: string[] = [];
  const teams: string[][] = [];
  for (let i = 0; i < nTeams; i++) {
    if (i === 0 && c.eu) { teams.push(c.dupla ? [ME[fonte], fmt(c.parceiro)] : [ME[fonte]]); continue; }
    const p = pickN(c.mista ? MEN : POOL, 1, used); used.push(...p);
    if (c.dupla) { const q = pickN(c.mista ? POOL : POOL, 1, used); used.push(...q); teams.push(c.mista ? [fmt(q[0]), fmt(p[0])] : [fmt(p[0]), fmt(q[0])]); }
    else teams.push([fmt(p[0])]);
  }
  const rows: Row[] = []; let n = nTeams, r = 0;
  while (n >= 2) {
    const [d, base] = c.rodadas[r] || c.rodadas[c.rodadas.length - 1];
    for (let i = 0; i < n / 2; i++) {
      const a = r === 0 ? teams[2 * i] : [], b = r === 0 ? teams[2 * i + 1] : [];
      rows.push([RNAME(n), a, b, 0, '', '', br(d), hm(base, i * 90)]);
    }
    n /= 2; r++;
  }
  return rows;
}
function semeiaDados() {
  seedN = 7;
  const itf = { id: 'sim-itf', nome: 'MT400 Santos (simulado)', cidade: 'Santos, Brazil', inicio: '2026-11-30', fim: '2026-12-05', itf_id: null, url: null, extra: { fonte: 'itf', sim: true, itfNome: 'MT400 Santos (simulado)' },
    cats: [
      { key: 'WS45 - Singles Main Draw', code: 'WS45', size: 8, eu: true, rodadas: [['2026-11-30', '10:00'], ['2026-12-02', '10:00'], ['2026-12-05', '11:00']] },
      { key: 'WD45 - Doubles Main Draw', code: 'WD45', size: 8, eu: true, dupla: true, parceiro: 'Simone UEKI', rodadas: [['2026-12-01', '15:00'], ['2026-12-03', '15:00'], ['2026-12-05', '16:00']] },
      { key: 'XD45 - Doubles Main Draw', code: 'XD45', size: 8, eu: true, dupla: true, mista: true, parceiro: 'Marcelo CORSINI', rodadas: [['2026-12-01', '18:00'], ['2026-12-04', '17:00'], ['2026-12-05', '18:00']] },
      { key: 'MS45 - Singles Main Draw', code: 'MS45', size: 8, eu: false, mista: true, rodadas: [['2026-11-30', '13:00'], ['2026-12-02', '13:00'], ['2026-12-05', '14:00']] },
    ] };
  const fpt = { id: 'sim-fpt', nome: 'Torneio de Classes FPT (simulado)', cidade: 'São Paulo - SP', inicio: '2026-11-28', fim: '2026-12-13', itf_id: null, url: null, extra: { fonte: 'fpt', sim: true },
    cats: [
      { key: '3F2 - 3ª Classe Feminina de 35 a 49 anos', code: '3F2', size: 16, eu: true, rodadas: [['2026-11-29', '09:00'], ['2026-12-02', '10:00'], ['2026-12-05', '11:00'], ['2026-12-13', '10:00']] },
      { key: '3F2D - 3ª Classe Feminina Duplas 35+', code: '3F2D', size: 8, eu: true, dupla: true, parceiro: 'Simone UEKI', rodadas: [['2026-11-29', '14:00'], ['2026-12-06', '09:00'], ['2026-12-13', '14:00']] },
      { key: 'PF2 - Principiante Feminino de 35 a 49 anos', code: 'PF2', size: 8, eu: false, rodadas: [['2026-11-29', '11:00'], ['2026-12-06', '11:00'], ['2026-12-13', '12:00']] },
    ] };
  const letz = { id: 'sim-letz', nome: 'Superliga Girassol (simulado)', cidade: 'Girassol Tênis', inicio: '2026-12-01', fim: '2026-12-12', itf_id: null, url: null, extra: { fonte: 'letz', sim: true },
    cats: [
      { key: 'B - Chave', code: 'B', size: 8, eu: true, rodadas: [['2026-12-01', '19:00'], ['2026-12-04', '19:00'], ['2026-12-12', '10:00']] },
      { key: 'DUPLA B - Chave', code: 'DUPLA B', size: 8, eu: true, dupla: true, parceiro: 'Juliana REIS', rodadas: [['2026-12-02', '19:00'], ['2026-12-05', '15:30'], ['2026-12-12', '14:00']] },
      { key: 'C - Chave', code: 'C', size: 8, eu: false, rodadas: [['2026-12-01', '20:30'], ['2026-12-04', '20:30'], ['2026-12-12', '12:00']] },
    ] };
  return [itf, fpt, letz];
}
// arquivo e escopo das programações de cada fonte (iguais aos das importações reais)
const OPS_DE: Record<string, [string, string | null]> = { itf: ['site da ITF', null], fpt: ['site da FPT', 'fpt:sim'], letz: ['Letzplay', 'letz'] };
async function gravaSimulado(t: { id: string; extra: { fonte: string } }, draws: Record<string, Row[]>) {
  await gravaChaves(t.id, draws);
  const list = Object.entries(draws).flatMap(([k, rows]) => rows.filter(r => r[6] && r[7] && r[1].length && r[2].length).map(r => ({ event: k.split(' - ')[0], date: r[6].split('/').reverse().join('-'), time: r[7], court: 'Quadra ' + (1 + Math.floor(rnd() * 4)), round: r[0], a: r[1].map(n => n.replace(/\s*\[\d+\]$/, '')), b: r[2].map(n => n.replace(/\s*\[\d+\]$/, '')) })));
  list.sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
  const [file, scope] = OPS_DE[t.extra.fonte];
  const dias = porDia(list).map(d => ({ date: d.date, matches: d.matches.map(m => ({ ...m, kind: t.extra.fonte === 'itf' ? 'not before' : 'starting at' })) }));
  return gravaOps(t.id, file, scope, t.extra.fonte !== 'itf', dias);
}
async function semear() {
  // limpa a base de torneios (chaves, programações e jogos vão junto); logins ficam
  await ck(db.from('jg_torneios').delete().neq('id', ''));
  await db.from('jg_letz_paginas').delete().neq('id', 0);
  const out: Record<string, unknown> = {};
  for (const t of semeiaDados()) {
    const draws: Record<string, Row[]> = {}; for (const c of t.cats) draws[c.key] = montaChave(c, t.extra.fonte as 'itf' | 'fpt' | 'letz');
    await ck(db.from('jg_torneios').insert({ id: t.id, nome: t.nome, cidade: t.cidade, inicio: t.inicio, fim: t.fim, itf_id: null, url: null, atualizado: rotulo(), extra: t.extra }));
    out[t.id] = { chaves: Object.keys(draws).length, jogos: await gravaSimulado(t, draws) };
  }
  return out;
}
const placar = () => { const sets = [[6, 3], [6, 4], [7, 5], [6, 2], [7, 6]]; const a = sets[Math.floor(rnd() * sets.length)], b = sets[Math.floor(rnd() * sets.length)]; if (rnd() < 0.25) return `${a[0]}-${a[1]} ${b[1]}-${b[0]} 10-${Math.floor(rnd() * 8) + 2}`; return `${a[0]}-${a[1]} ${b[0]}-${b[1]}`; };
const souEu = (side: string[]) => side.some(n => /cinthia/i.test(n) && /toma/i.test(n));
// joga o próximo dia: o dia mais cedo com jogo aberto (dois lados definidos, sem vencedor) entre todos os simulados
// deno-lint-ignore no-explicit-any
async function avancaSimulados(ts: any[]) {
  const all: { t: any; draws: Record<string, Row[]> }[] = [];
  for (const t of ts) {
    const cs = await ck(db.from('jg_chaves').select('id, nome').eq('torneio_id', t.id)) as { id: number; nome: string }[];
    const draws: Record<string, Row[]> = {};
    for (const c of cs) { const js = await ck(db.from('jg_jogos_chave').select('posicao, rodada, lado_a, lado_b, vencedor, placar, aviso, data, hora').eq('chave_id', c.id).order('posicao')) as any[]; draws[c.nome] = js.map(j => [j.rodada || '', j.lado_a || [], j.lado_b || [], j.vencedor || 0, j.placar || '', j.aviso || '', j.data || '', j.hora || '']); }
    all.push({ t, draws });
  }
  const iso = (d: string) => d.split('/').reverse().join('-');
  const abertos = all.flatMap(x => Object.values(x.draws).flatMap(rows => rows.filter(r => !r[3] && r[1].length && r[2].length && r[6]).map(r => iso(r[6]))));
  if (!abertos.length) return { dia: null, jogos: 0 };
  const dia = abertos.sort()[0]; let n = 0;
  seedN = (Date.now() % 233280);
  const res: Record<string, unknown> = {};
  for (const x of all) {
    let mexeu = false;
    for (const rows of Object.values(x.draws)) {
      // rodadas na ordem em que aparecem; o jogo i da rodada seguinte recebe os vencedores de 2i e 2i+1
      const rounds: Row[][] = []; let cur = ''; for (const r of rows) { if (r[0] !== cur) { rounds.push([]); cur = r[0]; } rounds[rounds.length - 1].push(r); }
      rounds.forEach((rd, ri) => rd.forEach((r, i) => {
        if (r[3] || !r[1].length || !r[2].length || iso(r[6]) !== dia) return;
        const pA = souEu(r[1]) ? 0.7 : souEu(r[2]) ? 0.3 : 0.5;
        r[3] = rnd() < pA ? 1 : 2; r[4] = placar(); n++; mexeu = true;
        const nx = rounds[ri + 1]; if (nx) { const alvo = nx[Math.floor(i / 2)]; if (i % 2 === 0) alvo[1] = r[r[3] as 1 | 2] as string[]; else alvo[2] = r[r[3] as 1 | 2] as string[]; }
      }));
    }
    if (mexeu) { res[x.t.id] = { jogos: await gravaSimulado(x.t, x.draws) }; await ck(db.from('jg_torneios').update({ atualizado: rotulo() }).eq('id', x.t.id)); }
  }
  return { dia, jogos: n, torneios: res };
}

// ---------- atualização de um torneio ----------
// deno-lint-ignore no-explicit-any
async function atualiza(t: any) {
  const ex = t.extra || {};
  const fonte = ex.fonte || (t.itf_id ? 'itf' : /^fpt-/.test(t.id) ? 'fpt' : /^lz-/.test(t.id) ? 'letz' : 'manual');
  if (fonte === 'itf' && t.itf_id) {
    const r = await fn('jg-itf', { id: t.itf_id });
    const draws = r.draws || {};
    if (Object.keys(draws).length) await gravaChaves(t.id, draws);
    const n = await gravaOps(t.id, 'site da ITF', null, false, r.ops || []);
    return { fonte, chaves: Object.keys(draws).length, jogos: n };
  }
  if (fonte === 'fpt' && ex.fptTid) {
    const tid = String(ex.fptTid); const want = (ex.fptCats || []).map(String);
    const cats = (await fptCats(tid)).filter(c => want.includes(c.id));
    const draws: Record<string, Row[]> = {}; let n = 0;
    for (const c of cats) {
      const d = await fptDraw(tid, c); if (!d) continue;
      draws[d.code + ' - ' + (d.code === c.desc || c.desc.length > 40 ? 'Chave' : c.desc)] = d.rows;
      n += await gravaOps(t.id, 'site da FPT', 'fpt:' + c.id, true, porDia(d.games));
    }
    if (Object.keys(draws).length) await gravaChaves(t.id, draws);
    return { fonte, chaves: Object.keys(draws).length, jogos: n };
  }
  if (fonte === 'letz' && t.url) {
    const { data: cr } = await db.from('jg_letz_cred').select('user_id').order('atualizado_em', { ascending: false }).limit(1).maybeSingle();
    if (!cr) return { fonte, erro: 'sem login do Letzplay salvo' };
    const r = await fn('jg-letz', { acao: 'buscar', url: t.url, user_id: cr.user_id });
    const draws = r.draws || {};
    if (Object.keys(draws).length) await gravaChaves(t.id, draws);
    const n = await gravaOps(t.id, 'Letzplay', 'letz', true, porDia(r.jogos || []));
    return { fonte, chaves: Object.keys(draws).length, jogos: n };
  }
  return { fonte, pulado: 'sem origem para atualizar' };
}

const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
async function ehAdmin(req: Request) {
  const auth = req.headers.get('Authorization') || ''; if (!auth) return false;
  const c = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u } = await c.auth.getUser(); if (!u?.user) return false;
  const { data } = await c.rpc('jg_eh_admin'); return data === true;
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const resp = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { data: cfg } = await db.from('jg_auto_cfg').select('chave').eq('id', 1).single();
    const cron = !!cfg && req.headers.get('x-auto-key') === cfg.chave;
    if (!cron && !(await ehAdmin(req))) return resp({ error: 'não autorizado' }, 401);
    let b: Record<string, string> = {}; try { b = await req.json(); } catch (_) { /* sem corpo */ }
    if (b.acao === 'semear') { if (!cron) return resp({ error: 'não autorizado' }, 401); return resp({ semeado: await semear() }); }
    const so = b.torneio || '';
    const hoje = hojeSP();
    // ativo: já começou e termina hoje ou terminou ontem (a rodada da meia-noite pega o último dia)
    let q = db.from('jg_torneios').select('id, nome, inicio, fim, url, itf_id, extra');
    q = so ? q.eq('id', so) : q.lte('inicio', hoje).gte('fim', diaAntes(hoje));
    // deno-lint-ignore no-explicit-any
    const ts = await ck(q) as any[];
    const res: Record<string, unknown> = {};
    for (const t of ts.filter(t => !(t.extra || {}).sim)) {
      try { res[t.id] = await atualiza(t); await ck(db.from('jg_torneios').update({ atualizado: rotulo() }).eq('id', t.id)); }
      catch (e) { res[t.id] = { erro: String((e as Error).message || e) }; }
    }
    // simulados: todos juntos, mesmo os que ainda não começaram (é um teste)
    // deno-lint-ignore no-explicit-any
    const sims = await ck(db.from('jg_torneios').select('id, nome, extra').eq('extra->>sim', 'true')) as any[];
    const simulacao = sims.length ? await avancaSimulados(sims) : null;
    await db.from('jg_auto_log').insert({ resumo: { hoje, torneios: res, simulacao, por: cron ? 'agendado' : 'botão' } });
    return resp({ hoje, torneios: res, simulacao });
  } catch (e) {
    return resp({ error: String((e as Error).message || e) }, 500);
  }
});
