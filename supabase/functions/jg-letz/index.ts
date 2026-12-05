// Superliga (letzplay.me): guarda o login da usuária cifrado e busca chaves e horários de um torneio.
// A senha é cifrada aqui (AES-GCM). A chave fica só no servidor (segredo LETZ_KEY ou, sem ele, derivada da service role key).
import { createClient } from 'npm:@supabase/supabase-js@2';
const BASE = 'https://letzplay.me';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const URL_SB = Deno.env.get('SUPABASE_URL')!, SRK = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const admin = createClient(URL_SB, SRK, { auth: { persistSession: false } });
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

let keyP: Promise<CryptoKey> | null = null;
function key() {
  if (keyP) return keyP;
  keyP = (async () => {
    const raw = Deno.env.get('LETZ_KEY') || SRK;
    const base = await crypto.subtle.importKey('raw', enc.encode(raw), 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('jg-letz'), info: enc.encode('senha-letzplay') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  })();
  return keyP;
}
async function cifra(txt: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), enc.encode(txt))); return { senha_cifrada: b64(c), iv: b64(iv) }; }
async function decifra(c: string, iv: string) { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await key(), unb64(c))); }

// ---------- sessão no Letzplay ----------
class Jar {
  c = new Map<string, string>();
  take(r: Response) { for (const s of r.headers.getSetCookie()) { const [kv] = s.split(';'); const i = kv.indexOf('='); if (i > 0) this.c.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); } }
  get header() { return [...this.c].map(([k, v]) => `${k}=${v}`).join('; '); }
}
async function req(jar: Jar, path: string, init: RequestInit = {}) {
  let url = path.startsWith('http') ? path : BASE + path; let r: Response | null = null;
  for (let i = 0; i < 6; i++) {
    r = await fetch(url, { ...init, redirect: 'manual', headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'pt-BR,pt;q=0.9', 'Cookie': jar.header, ...(init.headers || {}) } });
    jar.take(r);
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) { url = new URL(loc, url).href; init = { method: 'GET' }; await r.body?.cancel(); continue; }
    break;
  }
  return { url, status: r!.status, html: await r!.text() };
}
const attr = (html: string, re: RegExp) => (html.match(re) || [])[1] || '';
function loginForm(html: string) {
  const i = html.search(/<form[^>]+action="[^"]*\/login"/); if (i < 0) return null;
  const f = html.slice(i, html.indexOf('</form>', i));
  return { token: attr(f, /name="authenticity_token"[^>]*value="([^"]*)"/) || attr(f, /value="([^"]*)"[^>]*name="authenticity_token"/),
    form: attr(f, /name="form_token"[^>]*value="([^"]*)"/) || attr(f, /value="([^"]*)"[^>]*name="form_token"/) };
}
const bloqueado = (r: { url: string; html: string }) => /guests\/verification/.test(r.url) && !/user\[password\]/.test(r.html) || /cf-challenge|challenge-platform/.test(r.html) && !/<form[^>]+\/login/.test(r.html);
let ultima = { url: '', html: '' };
async function entrar(usuario: string, senha: string) {
  const jar = new Jar();
  const p = await req(jar, '/login');
  const nota = (h: string, u: string) => admin.from('jg_letz_paginas').insert({ torneio: 'login', pagina: 'login', url: u, html: h.slice(0, 300000) });
  if (bloqueado(p) || !loginForm(p.html)) await nota(p.html, p.url);
  if (bloqueado(p)) throw new Error('O Letzplay pediu a verificação "não sou um robô" e não deixou o servidor entrar.');
  const f = loginForm(p.html); if (!f) throw new Error('Não achei o formulário de login do Letzplay.');
  const body = new URLSearchParams({ authenticity_token: f.token, form_token: f.form, 'user[login]': usuario, 'user[password]': senha, commit: 'Entrar' });
  const r = await req(jar, '/login', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Origin': BASE, 'Referer': BASE + '/login' } });
  if (/name="user\[password\]"/.test(r.html) && /\/login\b/.test(r.url)) await nota(r.html.replace(/value="[^"]*"/g, 'value=""'), r.url);
  if (/name="user\[password\]"/.test(r.html) && /\/login\b/.test(r.url)) throw new Error('O Letzplay não aceitou o usuário e a senha.');
  ultima = { url: r.url, html: r.html };
  return jar;
}

// ---------- leitura das páginas ----------
const ent = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
function torneio(u: string) {
  const m = String(u || '').match(/letzplay\.me\/([^/?#\s]+)\/tournaments\/(\d+)/) || String(u || '').match(/^\s*([\w-]+)\/(\d+)\s*$/);
  return m ? { clube: m[1], id: m[2] } : null;
}
async function pagina(jar: Jar, path: string) {
  const r = await req(jar, path);
  if (bloqueado(r) || /guests\/verification/.test(r.url)) throw new Error('O Letzplay pediu a verificação "não sou um robô" ao abrir ' + path + '.');
  if (r.status >= 400) throw new Error(`O Letzplay respondeu ${r.status} em ${path}.`);
  return r.html;
}

async function usuarioAdmin(req: Request) {
  const auth = req.headers.get('Authorization') || '';
  const c = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u } = await c.auth.getUser(); if (!u?.user) return null;
  const { data } = await c.rpc('jg_eh_admin'); return data === true ? u.user.id : null;
}

Deno.serve(async (r) => {
  if (r.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    let b: Record<string, string> = {}; try { b = await r.json(); } catch (_) { /* sem corpo */ }
    // a atualização automática (jg-auto) chama com a service role e diz de quem é o login
    const servico = (r.headers.get('Authorization') || '') === `Bearer ${SRK}`;
    const uid = servico ? (b.acao === 'buscar' ? b.user_id : null) : await usuarioAdmin(r);
    if (!uid) return json({ error: 'Entre com seu login do app para usar a Superliga.' }, 401);
    const acao = b.acao || 'status';
    if (acao === 'status') {
      const { data } = await admin.from('jg_letz_cred').select('usuario, atualizado_em').eq('user_id', uid).maybeSingle();
      return json({ conectado: !!data, usuario: data?.usuario || '', desde: data?.atualizado_em || null });
    }
    if (acao === 'apagar') { await admin.from('jg_letz_cred').delete().eq('user_id', uid); return json({ ok: true }); }
    if (acao === 'salvar') {
      const usuario = String(b.usuario || '').trim(), senha = String(b.senha || '');
      if (!usuario || !senha) return json({ error: 'Informe usuário e senha do Letzplay.' }, 400);
      await entrar(usuario, senha); // só guarda se o login funcionar
      const c = await cifra(senha);
      const { error } = await admin.from('jg_letz_cred').upsert({ user_id: uid, usuario, ...c, atualizado_em: new Date().toISOString() });
      if (error) throw error;
      return json({ ok: true, usuario });
    }
    if (acao === 'buscar' || acao === 'meus') {
      const { data: cr } = await admin.from('jg_letz_cred').select('*').eq('user_id', uid).maybeSingle();
      if (!cr) return json({ error: 'Informe antes seu usuário e senha do Letzplay.', semLogin: true }, 400);
      const jar = await entrar(cr.usuario, await decifra(cr.senha_cifrada, cr.iv));
      await perfilPessoal(jar);
      if (acao === 'buscar') {
        const t = torneio(b.url); if (!t) return json({ error: 'Cole o link do torneio no Letzplay (letzplay.me/…/tournaments/número).' }, 400);
        return json({ ...(await lerTorneio(jar, t.clube, t.id)), at: new Date().toISOString() });
      }
      // "Meus torneios": abre todos os que não estão concluídos
      const lista = lerMeusTorneios(await pagina(jar, '/u/tournaments'));
      const abertos = lista.filter(x => !x.concluido).slice(0, 8);
      const torneios = [];
      for (const x of abertos) { try { torneios.push(await lerTorneio(jar, x.clube, x.id, x.nome, x.quando)); } catch (e) { torneios.push({ clube: x.clube, id: x.id, name: x.nome, erro: String((e as Error).message || e) }); } }
      return json({ total: lista.length, concluidos: lista.length - lista.filter(x => !x.concluido).length, torneios, at: new Date().toISOString() });
    }
    return json({ error: 'Ação desconhecida.' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 502);
  }
});

// ---------- leitura das páginas do Letzplay ----------
const RD: Record<string, string> = { R128: 'Round of 128', R64: 'Round of 64', R32: 'Round of 32', R16: 'Round of 16', QF: 'Quarter final', SF: 'Semi final', F: 'Final', FINAL: 'Final' };
const RDPT: [RegExp, string][] = [[/oitavas/i, 'Round of 16'], [/quartas/i, 'Quarter final'], [/semi/i, 'Semi final'], [/^final/i, 'Final'], [/32/, 'Round of 32'], [/64/, 'Round of 64']];
const MES: Record<string, string> = { jan: '01', fev: '02', mar: '03', abr: '04', mai: '05', jun: '06', jul: '07', ago: '08', set: '09', out: '10', nov: '11', dez: '12' };
type Jogo = { id: string; num: number; round: string; a: string[]; b: string[]; w: number; score: string; msg: string; date: string; time: string; court: string };

function lado(h: string) {
  const bye = /match-player-info">\s*BYE\s*</.test(h);
  const res = (h.match(/data-original-title='([^']+)'/) || [])[1] || '';
  let names: string[] = [];
  const dbl = h.match(/match-players-double">([\s\S]*?)<\/span>\s*<\/div>/);
  if (dbl) names = dbl[1].split(/<br\s*\/?>/i).map(x => ent(x.replace(/<span class='text-semibold'>\[<small>\d+<\/small>\]<\/span>/g, '')));
  else { const infos = [...h.matchAll(/<div class="match-player-info">([\s\S]*?)<\/div>/g)].map(m => m[1]); const last = infos[infos.length - 1] || ''; names = [ent(last.replace(/<span class='text-semibold'>\[<small>\d+<\/small>\]<\/span>/g, ''))]; }
  names = names.filter(n => n && !/^(bye|x)$/i.test(n));
  if (bye) names = [];
  const seed = (h.match(/\[<small>(\d+)<\/small>\]/) || [])[1];
  if (seed && names.length) names = [names[0] + ` [${seed}]`, ...names.slice(1)];
  const pts = [...h.matchAll(/match-points[^"]*">\s*(?:<strong>)?\s*(\d*)\s*(?:<\/strong>)?\s*(?:<SUB>(\d*)<\/SUB>)?\s*<\/div>/gi)].map(m => ({ p: m[1], tb: m[2] || '' }));
  return { names, res, pts };
}
function lerChave(html: string): Jogo[] {
  const out: Jogo[] = [];
  const blocos = html.split(/<div class="bracket-matches" id="bracket-match-/).slice(1);
  for (const b0 of blocos) {
    const id = (b0.match(/^(\d+)/) || [])[1] || '';
    const fim = b0.indexOf('<div class="bracket-matches"'); const b = fim > 0 ? b0.slice(0, fim) : b0;
    const tit = ent((b.match(/match-title[^"]*">([\s\S]*?)<\/div>/) || [])[1] || '');
    const parts = tit.replace(/^#/, '').split('•').map(s => s.trim());
    const num = parseInt(parts[0]) || 0; const rtok = (parts[1] || '').toUpperCase(); const court = parts.slice(2).join(' · ');
    const round = RD[rtok] || (/^G|GRUPO|GROUP/.test(rtok) ? 'Grupo ' + (parts[1] || '').replace(/^(grupo|group)\s*/i, '') : parts[1] || '');
    const sides = b.split(/<div class="row match-player/).slice(1, 3).map(lado);
    if (sides.length < 2) continue;
    const [A, B] = sides;
    const w = /Venceu/.test(A.res) || /Desistiu|W\.?O/i.test(B.res) && !/Perdeu/.test(A.res) ? 1 : /Venceu/.test(B.res) || /Desistiu|W\.?O/i.test(A.res) ? 2 : 0;
    const sets: string[] = [];
    for (let i = 0; i < Math.max(A.pts.length, B.pts.length); i++) { const x = A.pts[i], y = B.pts[i]; if (!x || !y || x.p === '' || y.p === '' || x.p === '0' && y.p === '0' && !x.tb && !y.tb) continue; const tb = x.tb || y.tb; sets.push(`${x.p}-${y.p}${tb ? `(${tb})` : ''}`); }
    const msg = /Desistiu|Desist/i.test(A.res + B.res) ? 'Retired' : /W\.?O/i.test(A.res + B.res) ? 'Walkover' : '';
    const sch = ent((b.match(/match-\d+-schedule">([\s\S]*?)<\/span>/) || [])[1] || '');
    const dm = sch.match(/(\d{2})\/(\d{2})\/(\d{2,4})/); const tm = sch.match(/(\d{1,2}):(\d{2})/);
    const date = dm ? `${dm[1]}/${dm[2]}/${dm[3].length === 2 ? '20' + dm[3] : dm[3]}` : '';
    out.push({ id, num, round, a: A.names, b: B.names, w: (A.names.length && B.names.length) || w ? w : 0, score: sets.join(' '), msg, date, time: tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : '', court });
  }
  return out;
}
// horários: local de cada jogo (por número) e jogos que não aparecem na chave (grupos)
function lerHorarios(html: string, ano: string) {
  const out: { num: number; round: string; date: string; time: string; court: string; a: string[]; b: string[] }[] = [];
  for (const r of html.split(/<div class="row striped-line">/).slice(1)) {
    const cols = [...r.matchAll(/<div class="col-xs-[^"]*">([\s\S]*?)(?=<div class="col-xs-|$)/g)].map(m => m[1]);
    const t = ent(r);
    const dm = t.match(/(\d{2})\/([A-Za-zç]{3})\.?\s*(?:às)?\s*(\d{1,2}):(\d{2})/i);
    const court = ent((r.match(/às[^<]*<span[^>]*>\s*<br\s*\/?>\s*([^<]+)</) || [])[1] || '');
    const num = parseInt((t.match(/Jogo #(\d+)/) || [])[1] || '0');
    const round = ent((r.match(/Jogo #\d+\s*<span[^>]*>\s*<br\s*\/?>\s*([^<]+)</) || [])[1] || '');
    const nomes = [...r.matchAll(/pad-no"[^>]*>\s*(?:<span class='text-semibold'>\[<small>\d+<\/small>\]<\/span>)?\s*([^<]+?)\s*<small>/g)].map(m => ent(m[1]));
    const half = Math.ceil(nomes.length / 2);
    if (!dm) continue;
    out.push({ num, round: (RDPT.find(([re]) => re.test(round)) || [null, round])[1] as string, date: `${dm[1]}/${MES[dm[2].toLowerCase()] || '01'}/${ano}`, time: `${dm[3].padStart(2, '0')}:${dm[4]}`, court, a: nomes.slice(0, half), b: nomes.slice(half) });
    void cols;
  }
  return out;
}
// "Meus torneios": cada torneio com link, nome e se já terminou
function lerMeusTorneios(html: string) {
  const out: { clube: string; id: string; nome: string; concluido: boolean; quando: string }[] = [];
  for (const m of html.split(/<div class="media-body">/).slice(1)) {
    const a = m.match(/<a class="btn-link text-default text-semibold" href="\/([^"\/]+)\/tournaments\/(\d+)">([\s\S]*?)<\/a>/); if (!a) continue;
    const quando = ent((m.match(/<span class="text-muted">([\s\S]*?)<\/span>/) || [])[1] || '');
    out.push({ clube: a[1], id: a[2], nome: ent(a[3]), concluido: /label-default">\s*Concluído|Terminou em/i.test(m), quando });
  }
  return out;
}

const ORDEM = ['Round of 128', 'Round of 64', 'Round of 32', 'Round of 16', 'Quarter final', 'Semi final', 'Final'];
const ordem = (r: string) => { const i = ORDEM.indexOf(r); return i < 0 ? -1 : i; };
// abre a chave (todas as páginas /draw, /draw/2…) e os horários de um torneio e monta no formato do app
async function lerTorneio(jar: Jar, clube: string, id: string, nomeLista = '', quando = '') {
  const base = `/${clube}/tournaments/${id}`;
  const p1 = await pagina(jar, base + '/draw');
  const jogos = new Map<string, Jogo>(); for (const j of lerChave(p1)) jogos.set(j.id, j);
  const extras = [...new Set([...p1.matchAll(new RegExp(`href="${base.replace(/[/.]/g, '\\$&')}/draw/(\\d+)"`, 'g'))].map(m => m[1]))].slice(0, 6);
  for (const n of extras) { try { for (const j of lerChave(await pagina(jar, `${base}/draw/${n}`))) jogos.set(j.id, j); } catch (_) { /* segue */ } }
  let hor = ''; try { hor = await pagina(jar, base + '/schedules'); } catch (_) { /* sem horários */ }
  const lista = [...jogos.values()];
  const ano = (lista.find(j => j.date) || { date: '' }).date.slice(6, 10) || (quando.match(/(\d{4})/) || [])[1] || String(new Date().getFullYear());
  const sch = hor ? lerHorarios(hor, ano) : [];
  const porNum = new Map(sch.map(s => [s.num, s]));
  for (const j of lista) { const s = porNum.get(j.num); if (s) { if (!j.court) j.court = s.court; if (!j.date) { j.date = s.date; j.time = s.time; } } }
  const titulo = ent((p1.match(/<meta property="og:title"\s+content="([^"]*)"/) || [])[1] || '').replace(/^Chaves do Torneio\s*/i, '');
  const clubeNome = ent((p1.match(new RegExp(`@${clube} - ([^"]+)"`)) || [])[1] || '');
  let nome = nomeLista || titulo; if (!nomeLista && clubeNome && nome.endsWith(' - ' + clubeNome)) nome = nome.slice(0, -(clubeNome.length + 3));
  const partes = nome.split(' - '); const code = (partes.length > 1 ? partes[partes.length - 1] : 'Chave').trim().toUpperCase();
  const torneioNome = partes.length > 1 ? partes.slice(0, -1).join(' - ') : nome;
  // grupos sem chave: monta pelos horários
  if (!lista.length) for (const s of sch) lista.push({ id: 's' + s.num, num: s.num, round: s.round || 'Grupo', a: s.a, b: s.b, w: 0, score: '', msg: '', date: s.date, time: s.time, court: s.court });
  lista.sort((x, y) => ordem(x.round) - ordem(y.round) || x.num - y.num);
  const rows = lista.map(j => [j.round, j.a, j.b, j.w, j.score, j.msg, j.date, j.time]);
  const iso = (d: string) => d ? `${d.slice(6, 10)}-${d.slice(3, 5)}-${d.slice(0, 2)}` : '';
  const agenda = lista.filter(j => j.date && j.time && j.a.length && j.b.length).map(j => ({ event: code, date: iso(j.date), time: j.time, court: j.court, round: j.round, a: j.a.map(n => n.replace(/\s*\[\d+\]$/, '')), b: j.b.map(n => n.replace(/\s*\[\d+\]$/, '')) }));
  const ds = agenda.map(a => a.date).sort();
  if (!lista.length) await admin.from('jg_letz_paginas').insert([{ torneio: id, pagina: 'draw', url: base + '/draw', html: p1 }, { torneio: id, pagina: 'schedules', url: base + '/schedules', html: hor }]);
  return { clube, id, name: torneioNome, nomeCompleto: nome, code, draws: lista.length ? { [code + ' - Chave']: rows } : {}, jogos: agenda, start: ds[0] || null, end: ds[ds.length - 1] || null, aviso: lista.length ? '' : 'Não consegui ler a chave desse torneio.' };
}
// entra no perfil pessoal (o Letzplay pergunta qual perfil usar depois do login)
async function perfilPessoal(jar: Jar) {
  const l = ultima.html.match(/href="(\/u\/change-profile\?destination=[^"]+)"[^>]*>[\s\S]{0,1500}?perfil pessoal/i);
  if (l) await req(jar, l[1].replace(/&amp;/g, '&'));
}
