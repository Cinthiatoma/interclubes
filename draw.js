// Lê a chave (PDF da FPT) a partir dos textos com posição {x,y,s}; y cresce para baixo.
function parseDraw(items, clubRe){
  const pad2=n=>String(n).padStart(2,'0');
  const T = items.map(i=>({x:i.x,y:i.y,s:i.s.trim()})).filter(i=>i.s);
  const head = T.find(i=>/^TENISTA$/i.test(i.s));
  const foot = T.find(i=>/Cabe[çc]as de chave|LOCAL DE JOGOS/i.test(i.s));
  const yTop = head ? head.y+4 : 0, yBot = foot ? foot.y-4 : 1e9;
  const nameX = head ? head.x : null;
  const title = T.filter(i=>i.y<yTop-4).map(i=>i.s).join(' · ');
  // posições: número na margem esquerda
  const minX = Math.min(...T.filter(i=>i.y>yTop&&i.y<yBot).map(i=>i.x));
  const posItems = T.filter(i=>i.y>yTop&&i.y<yBot&&Math.abs(i.x-minX)<4&&/^\d+$/.test(i.s));
  const pos = posItems.map(i=>({n:+i.s,y:i.y})).sort((a,b)=>a.n-b.n);
  const N = pos.length; if (N<2) throw new Error('Não encontrei a lista de clubes na chave');
  const R = Math.round(Math.log2(N));
  const entries = pos.map(p=>{
    const it = T.find(i=>Math.abs(i.y-p.y)<3 && (nameX!=null ? Math.abs(i.x-nameX)<8 : i.x>minX+40));
    return it ? it.s : '';
  });
  const gap = N>1 ? (pos[N-1].y-pos[0].y)/(N-1) : 20;
  const lastEntryX = nameX!=null ? nameX : minX+100;
  const isTime = s=>/^(\d{1,2}\/\d{1,2}\s+)?\d{1,2}:\d{2}\b/.test(s);
  const isScore = s=>/^(\d+\s*x\s*\d+|w\.?\s*o\.?)$/i.test(s);
  const bracket = T.filter(i=>i.y>yTop&&i.y<yBot&&i.x>lastEntryX+40);
  // colunas de horário = rodadas
  function clusters(xs){ xs=[...xs].sort((a,b)=>a-b); const c=[]; for(const x of xs){ if(c.length&&x-c[c.length-1].max<15){c[c.length-1].max=x;} else c.push({min:x,max:x}); } return c; }
  const timeIt = bracket.filter(i=>isTime(i.s));
  const otherIt = bracket.filter(i=>!isTime(i.s)&&!/^(#L\d+\s*)?LM\d$/i.test(i.s));
  const tc = clusters(timeIt.map(i=>i.x)), wc = clusters(otherIt.map(i=>i.x));
  const colOf=(c,x)=>c.findIndex(k=>x>=k.min-1&&x<=k.max+1);
  const yRange=(r,k)=>{ const size=2**r, a=k*size, b=a+size-1; return [pos[a].y-gap/2, pos[b].y+gap/2]; };
  const inBlock=(it,r,k)=>{ const [a,b]=yRange(r,k); return it.y>=a&&it.y<b; };
  // horário da partida (rodada r, bloco k)
  function slot(r,k){
    const it = timeIt.filter(i=>colOf(tc,i.x)===r-1 && inBlock(i,r,k));
    if(!it.length) return null;
    const main = it[0];
    const extra = bracket.filter(i=>Math.abs(i.y-main.y)<3 && i.x>main.x && i.x<main.x+60 && /^(#L\d+\s*)?LM\d$/i.test(i.s)).map(i=>i.s);
    const m = (main.s+' '+extra.join(' ')).match(/^(?:(\d{1,2})\/(\d{1,2})\s+)?(\d{1,2}:\d{2})\s*(.*)$/);
    return {day:m[1]?+m[1]:null, month:m[2]?+m[2]:null, time:m[3], venue:(m[4]||'').trim()};
  }
  function result(r,k){ // vencedor e placar do bloco na rodada r (r>=1)
    const it = otherIt.filter(i=>colOf(wc,i.x)===r-1 && inBlock(i,r,k));
    const name = it.find(i=>!isScore(i.s)), score = it.find(i=>isScore(i.s));
    return {name:name?name.s:null, score:score?score.s.replace(/\s+/g,''):null};
  }
  const ab = s=>s.replace(/\s*-\s*/g,'-').toUpperCase();
  function initials(full){
    const [base,suf] = full.split(/\s+-\s+/);
    if (suf && suf.length>2) return suf.toUpperCase();
    const w = base.split(/\s+/).filter(x=>!/^(de|do|da|dos|das|e|d')$/i.test(x));
    return w.map(x=>x[0]).join('').toUpperCase()+(suf?'-'+suf.toUpperCase():'');
  }
  // quem venceu o bloco (r,k); r=0 é a própria posição
  function who(r,k){
    if (r===0){ const e=entries[k]; return (!e||/^BYE$/i.test(e)) ? null : {full:e, short:initials(e), pos:[k]}; }
    const res=result(r,k);
    if (res.name){ const a=who(r-1,2*k), b=who(r-1,2*k+1); const nm=res.name.toLowerCase().replace(/\s/g,'');
      const plain=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
      const subseq=(n,f)=>{ let i=0; for(const ch of f){ if(ch===n[i]) i++; } return i===n.length; };
      const pick=[a,b].find(x=>x&&(x.short.toLowerCase().replace(/-/g,'')===nm.replace(/-/g,'')||x.full.toLowerCase().includes(res.name.toLowerCase())))
        || ([a,b].filter(x=>x&&subseq(plain(res.name),plain(x.full))).length===1 ? [a,b].find(x=>x&&subseq(plain(res.name),plain(x.full))) : null);
      return {full:pick?pick.full:res.name, short:ab(res.name), pos:pick?pick.pos:[]}; }
    const a=who(r-1,2*k), b=who(r-1,2*k+1);
    if (!a&&!b) return null; if (!a) return b; if (!b) return a;
    return null; // indefinido
  }
  function label(r,k){ const w=who(r,k);
    if(w){ if(r===0){ const res=result(1,k>>1), w1=res.name?who(1,k>>1):null; if(w1&&w1.pos.includes(k)) return ab(res.name); } return w.short; }
    if(r===0) return null; const a=label(r-1,2*k), b=label(r-1,2*k+1);
    if(a&&b&&(a.includes(' ou ')||b.includes(' ou ')||a==='A definir'||b==='A definir')) return 'A definir';
    return [a,b].filter(Boolean).join(' ou ')||null; }
  const roundName = r=>{ const d=R-r; return d===0?'Final':d===1?'Semifinal':d===2?'Quartas':d===3?'Oitavas':r+'ª rodada'; };
  const ci = entries.findIndex(e=>clubRe.test(e));
  // chave toda: todas as partidas de todas as rodadas
  const matches=[];
  for (let r=1;r<=R;r++) for (let k=0;k<N/2**r;k++){
    const a=label(r-1,2*k), b=label(r-1,2*k+1); if(!a||!b) continue;
    const s=slot(r,k), res=result(r,k), w=res.name?who(r,k):null;
    const mineSide = ci>=0 ? ((ci>>(r-1))===2*k ? 'a' : (ci>>(r-1))===2*k+1 ? 'b' : null) : null;
    const alive = mineSide && (r===1 || ((who(r-1,ci>>(r-1))||{pos:[]}).pos.includes(ci)));
    matches.push({r, round:roundName(r), a, b, date: s&&s.day?pad2(s.day)+'/'+pad2(s.month):null, time:s?s.time:null, venue:s?s.venue:'',
      winner: w?w.short:(res.name?ab(res.name):null), score:res.score, mine: alive?mineSide:null});
  }
  const out = {title, entries:N, rounds:R, club: ci>=0?entries[ci]:null, games:[], matches};
  if (ci<0) return out;
  for (let r=1; r<=R; r++){
    const k = ci>>r, mine = (ci>>(r-1)), sib = mine^1;
    if (r>1){ const prev=who(r-1,mine); if(!prev||!prev.pos.includes(ci)) break; }
    const opp = label(r-1,sib);
    if (!opp) continue; // bye
    const s = slot(r,k); const res = result(r,k);
    const top = (mine%2)===0;
    let won = null; if (res.name){ const w=who(r,k); won = !!(w&&w.pos.includes(ci)); }
    out.games.push({round_no:r, round:roundName(r), slot:s, opp, home: s&&/LM1/.test(s.venue)?top:s&&/LM2/.test(s.venue)?!top:null,
      score:res.score, won});
  }
  // próximo confronto de cada jogo
  out.games.forEach((g,i)=>{ const n=out.games[i+1]; const r=g.round_no+1;
    if (r>R) { g.next='FINAL'===g.round.toUpperCase()?'':'' ; return; }
    const k=ci>>r, sib=(ci>>(r-1))^1, s=slot(r,k), opp=label(r-1,sib);
    g.next = [s&&s.day?String(s.day).padStart(2,'0')+'/'+String(s.month).padStart(2,'0'):null, opp].filter(Boolean).join(' · ') || (r===R?'Final':'');
  });
  return out;
}
if (typeof module!=='undefined') module.exports={parseDraw};
