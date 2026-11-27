// Importa chaves do site da FPT (Tênis Integrado).
// Usa a mesma API que o site público da FPT usa para mostrar as chaves.
// Atenção: é uma API interna, sem documentação; pode mudar sem aviso.
const FPT_API = 'https://api.tennistool.tenisintegrado.com/';
const FPT_HOST = 'fpt.tenisintegrado.com.br';
let fptTok = null;

async function fptPost(path, body){
  const r = await fetch(FPT_API + path, {method:'POST', body:new URLSearchParams(body)});
  if (!r.ok) throw new Error('FPT respondeu ' + r.status);
  return r.json();
}
async function fptBase(tid){
  if (!fptTok) fptTok = (await fptPost('token/index', {language:'pt-BR', host:FPT_HOST, system:'2'})).token;
  if (!fptTok) throw new Error('Não consegui acessar o site da FPT');
  return {language:'pt-BR', host:FPT_HOST, token:fptTok, system:'2', tournamentId:String(tid)};
}

// "https://fpt.tenisintegrado.com.br/classes/tournament/23473/draws/762" -> "23473"
export function fptTournamentId(link){
  const m = String(link||'').match(/tournament\/(\d+)/) || String(link||'').match(/^\s*(\d+)\s*$/);
  return m ? m[1] : null;
}

// "Principiante Feminino de 35 a 49 anos" + duplas -> "PF2D"
export function fptMapCat(desc, duplas){
  const d = String(desc||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  let cls = null;
  const m = d.match(/(\d)\D{0,3}classe/);
  if (m) cls = m[1] + 'F';
  else if (/principiante/.test(d)) cls = 'PF';
  else if (/especial/.test(d)) cls = 'EF';
  if (!cls) return null;
  let age = '';
  if (cls !== 'EF'){
    if (/60/.test(d)) age = '4';
    else if (/\b50\b/.test(d)) age = '3';
    else if (/\b35\b/.test(d)) age = '2';
    else if (/\b11\b|infantil/.test(d)) age = null;
    else if (/\b13\b/.test(d)) age = '1';
    if (age === null) return null;
  }
  return cls + age + (duplas ? 'D' : '');
}

// lista as categorias femininas do torneio
export async function fptTournament(tid){
  const base = await fptBase(tid);
  const t = await fptPost('tournaments/tournament/getTournament', {...base, departmentType:'1'});
  const reg = t.registers || {};
  const name = (reg.detail && reg.detail.nome_torneio) || '';
  const duplas = /dupla/i.test(name);
  const cats = (reg.category || []).filter(c => c.tipo_sexo !== '1' && /femin/i.test(c.descricao||''))
    .map(c => ({id:c.id_categoria, desc:String(c.descricao||'').replace(/\s+/g,' ').trim(), entries:+c.qtd_confirmada || +c.qtd_inscritos || null,
      cat: fptMapCat(c.descricao, duplas), url:`https://${FPT_HOST}/classes/tournament/${tid}/draws/${c.id_categoria}`}));
  return {tid:String(tid), name, duplas, cats};
}

const up = s => String(s||'').replace(/\s*-\s*/g,'-').toUpperCase().trim();
const pad2 = n => String(n).padStart(2,'0');

// converte a chave da FPT no mesmo formato que a leitura do PDF devolve
export async function fptDraw(tid, catId, clubRe, entries){
  const base = await fptBase(tid);
  const g = await fptPost('tournaments/tournament_game/getGame', {...base, categoryId:String(catId)});
  const rg = (g.registers || [])[0];
  if (!rg || !rg.caixas || !rg.caixas.length) return null;
  const cols = rg.caixas[0].dados_caixa || [];
  const R = cols.length; if (!R) return null;
  const isClub = s => !!s && (clubRe.test(s) || /^CAC\b/.test(s));
  const group = R===1 && (cols[0].dados_sub_caixa||[]).length>1;
  const roundName = r => { if (group) return 'Jogos'; const d=R-r; return d===0?'Final':d===1?'Semifinal':d===2?'Quartas':d===3?'Oitavas':r+'ª rodada'; };
  // nomes de cada lado; lados vazios herdam do jogo anterior
  const M = cols.map(c => c.dados_sub_caixa || []);
  const side = (m, s) => { const p = (m.participantes||{})[s] || []; const n = p.map(x=>up(x.nome)).filter(Boolean).join('/'); return n || null; };
  const winnerOf = m => m && m.lado_vencedor ? side(m, String(m.lado_vencedor)) : null;
  const label = (r, k, s) => { // r: rodada (1..R), k: jogo, s: '1'|'2'
    const m = M[r-1][k]; const n = m && side(m, s);
    if (n) return n;
    if (r === 1) return null;
    const pk = 2*k + (s === '1' ? 0 : 1); const pm = M[r-2][pk]; if (!pm) return null;
    if (pm.jogo_com_bye) return side(pm,'1') && side(pm,'1')!=='BYE' ? side(pm,'1') : side(pm,'2');
    const w = winnerOf(pm); if (w) return w;
    const a = label(r-1, pk, '1'), b = label(r-1, pk, '2');
    if (!a || !b || a==='BYE' || b==='BYE') return a && a!=='BYE' ? a : b && b!=='BYE' ? b : null;
    if (a.includes(' ou ') || b.includes(' ou ') || a==='A definir' || b==='A definir') return 'A definir';
    return a + ' ou ' + b;
  };
  const dateOf = m => { if (m.date_iso) { const [y,mo,d]=m.date_iso.split('-'); return {day:+d, month:+mo}; }
    const x = String(m.dt_jogo||'').match(/^(\d{1,2})\/(\d{1,2})/); return x ? {day:+x[1], month:+x[2]} : null; };
  const timeOf = m => (m.time_iso || m.hr_jogo || '').slice(0,5) || null;
  const scoreOf = m => { const r = m.resultado || {}; return m.lado_vencedor && (r['1']!=null || r['2']!=null) ? `${r['1']}x${r['2']}` : null; };
  const matches = [];
  for (let r=1; r<=R; r++) M[r-1].forEach((m, k) => {
    if (m.jogo_com_bye) return;
    const a = label(r,k,'1'), b = label(r,k,'2'); if (!a || !b || a==='BYE' || b==='BYE') return;
    const dt = dateOf(m);
    const mine = isClub(a) || (a.split(' ou ').some(isClub)) ? 'a' : isClub(b) || b.split(' ou ').some(isClub) ? 'b' : null;
    matches.push({r, round:roundName(r), a, b, date: dt ? pad2(dt.day)+'/'+pad2(dt.month) : null, time: timeOf(m), venue:'',
      winner: winnerOf(m), score: scoreOf(m), mine, host: m.local_mandante==1||m.local_mandante=='1' ? 'a' : m.local_mandante==2||m.local_mandante=='2' ? 'b' : null});
  });
  const names = new Set(); matches.forEach(m => [m.a, m.b].forEach(x => x.split(' ou ').forEach(y => { if (y!=='A definir') names.add(y); })));
  const club = [...names].find(isClub) || null;
  const out = {title: rg.categoria || '', entries: entries || names.size, rounds:R, club, games:[], matches, source:'fpt'};
  if (!club || group) return out;
  // jogos do Cooper, rodada a rodada, até perder
  for (let r=1; r<=R; r++){
    const k = M[r-1].findIndex((m, kk) => { const a=label(r,kk,'1'), b=label(r,kk,'2'); return [a,b].some(x => x && x.split(' ou ').some(isClub)); });
    if (k < 0) continue;
    const m = M[r-1][k]; if (m.jogo_com_bye) continue;
    const a = label(r,k,'1'), b = label(r,k,'2'); if (!a || !b || a==='BYE' || b==='BYE') continue;
    const mySide = a.split(' ou ').some(isClub) ? '1' : '2';
    if ((mySide==='1' ? a : b) !== club) { // ainda depende de outro jogo
      out.games.push({round_no:r, round:roundName(r), slot:slotOf(m), opp: mySide==='1'?b:a, home: homeOf(m, mySide), score:null, won:null});
      break;
    }
    const won = m.lado_vencedor ? String(m.lado_vencedor) === mySide : null;
    const r1 = (m.resultado||{})[mySide], r2 = (m.resultado||{})[mySide==='1'?'2':'1'];
    out.games.push({round_no:r, round:roundName(r), slot:slotOf(m), opp: mySide==='1'?b:a, home: homeOf(m, mySide),
      score: m.lado_vencedor ? `${r1}x${r2}` : null, won});
    if (won === false) break;
  }
  function slotOf(m){ const d = dateOf(m); return d ? {day:d.day, month:d.month, time:timeOf(m)||'', venue:''} : null; }
  function homeOf(m, s){ const lm = m.local_mandante; return lm ? String(lm) === s : null; }
  // próximo confronto de cada jogo
  out.games.forEach((gm, i) => { const n = out.games[i+1];
    gm.next = n ? [n.slot ? pad2(n.slot.day)+'/'+pad2(n.slot.month) : null, n.opp].filter(Boolean).join(' · ')
      : gm.won && gm.round_no < R ? 'Aguarda próxima rodada' : ''; });
  return out;
}
