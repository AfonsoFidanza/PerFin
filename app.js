(function(){
"use strict";

/* ======================= CONSTANTS ======================= */
const STORAGE_KEY = 'livroRazao_teste_UI_v1';

const OWNERS = ['afonso','leonor'];
let OWNER_LABEL = { afonso:'Afonso', leonor:'Leonor' };
function solarAdjust(r){
  const di = state.solar.dataInstalacao;
  if(!di) return { r, status:'ok' };
  const ini = r.inicio || (r.mes+'-01');
  let fim = r.fim;
  if(!fim){ const [y,m] = r.mes.split('-').map(Number); fim = r.mes+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0'); }
  if(fim < di) return { r, status:'fora' };
  if(ini >= di) return { r, status:'ok' };
  const total = solarDiasEntre(ini, fim), keep = solarDiasEntre(di, fim);
  if(!total || !keep) return { r, status:'ok' };
  const f = keep/total;
  const sc = v => (v != null && v !== '') ? Number(v)*f : v;
  return { r: Object.assign({}, r, { inicio: di, fim, dias: keep, kwhComprados: sc(r.kwhComprados), kwhUsados: sc(r.kwhUsados) }), status:'parcial' };
}
function solarEfetivos(){
  return state.solar.registos.map(solarAdjust).filter(x=>x.status !== 'fora').map(x=>x.r);
}
function solarSortKey(r){ return r.fim || (r.mes+'-31'); }
function solarPeriodLabel(r){
  if(!r.inicio || !r.fim) return monthLabel(r.mes);
  const f = d => d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(2,4);
  return f(r.inicio)+' – '+f(r.fim);
}
function computeSolarRecordDerived(r){
  const autoconsumoInformado = (r.kwhAutoconsumo != null && r.kwhAutoconsumo !== '') ? Number(r.kwhAutoconsumo) : null;
  const autoconsumo = autoconsumoInformado != null ? autoconsumoInformado : Math.max(0, r.kwhProduzidos - r.kwhVendidos);
  const pctAutoconsumo = r.kwhProduzidos > 0 ? (autoconsumo/r.kwhProduzidos)*100 : 0;
  const pctVendida = r.kwhProduzidos > 0 ? (r.kwhVendidos/r.kwhProduzidos)*100 : 0;
  const receitaVenda = r.kwhVendidos * r.precoVenda;
  const poupancaAutoconsumo = autoconsumo * r.precoCompra;
  const poupancaTotal = receitaVenda + poupancaAutoconsumo;
  const kwhComprados = Number(r.kwhComprados)||0;
  const consumoEstimado = autoconsumo + kwhComprados;
  const kwhUsadosReal = (r.kwhUsados != null && r.kwhUsados !== '') ? Number(r.kwhUsados) : null;
  const consumoTotalCasa = kwhUsadosReal != null ? kwhUsadosReal : consumoEstimado;
  const pctCobertura = consumoTotalCasa > 0 ? Math.min(100, (autoconsumo/consumoTotalCasa)*100) : 0;
  const pctRede = consumoTotalCasa > 0 ? Math.min(100, (kwhComprados/consumoTotalCasa)*100) : 0;
  const custoComPaineis = kwhComprados * r.precoCompra;
  const custoSemPaineis = consumoTotalCasa * r.precoCompra;
  return { autoconsumo, autoconsumoInformado, pctAutoconsumo, pctVendida, receitaVenda, poupancaAutoconsumo, poupancaTotal, kwhComprados, consumoEstimado, kwhUsadosReal, consumoTotalCasa, custoComPaineis, custoSemPaineis, pctCobertura, pctRede };
}
function renderSolarROI(){
  const container = document.getElementById('solar-roi');
  const custo = Number(state.solar.custoInstalacao)||0;
  const registos = solarEfetivos();
  if(custo <= 0){
    container.innerHTML = '<div class="empty">Define o custo da instalação acima para veres o retorno do investimento.</div>';
    return;
  }
  if(registos.length === 0){
    container.innerHTML = '<div class="empty">Adiciona pelo menos um registo mensal para veres o retorno do investimento.</div>';
    return;
  }
  const totalPoupanca = registos.reduce((s,r)=>s+computeSolarRecordDerived(r).poupancaTotal, 0);
  const avgMonthly = totalPoupanca / registos.length;
  const pctRecuperado = Math.min(100, (totalPoupanca/custo)*100);
  const remaining = Math.max(0, custo - totalPoupanca);
  const monthsToPayback = avgMonthly > 0 ? Math.ceil(remaining/avgMonthly) : null;
  let paybackText;
  if(totalPoupanca >= custo){
    paybackText = 'Já recuperaste o investimento! ';
  } else if(monthsToPayback != null){
    const y = Math.floor(monthsToPayback/12), m = monthsToPayback%12;
    paybackText = `Faltam cerca de ${y>0?`${y} ano(s)${m>0?` e ${m} mes(es)`:''}`:`${m} mes(es)`}, ao ritmo médio atual`;
  } else {
    paybackText = 'Ainda sem dados suficientes para estimar';
  }
  container.innerHTML = `
    <div class="grid grid-3">
      <div class="stat"><div class="lbl">Custo da instalação</div><div class="val">${fmtMoney(custo)}</div></div>
      <div class="stat"><div class="lbl">Já poupaste (total)</div><div class="val pos">${fmtMoney(totalPoupanca)}</div></div>
      <div class="stat"><div class="lbl">Poupança média mensal</div><div class="val">${fmtMoney(avgMonthly)}</div></div>
    </div>
    <div class="gauge-track" style="margin-top:14px;"><div class="gauge-fill" style="width:${pctRecuperado}%; background:var(--income);"></div></div>
    <p class="helptext" style="margin-top:8px;">${pctRecuperado.toFixed(1)}% do investimento recuperado. ${paybackText}.</p>
  `;
}
function renderSolarPct(){
  const container = document.getElementById('solar-pct');
  const registos = solarEfetivos();
  if(registos.length === 0){ container.innerHTML = '<div class="empty">Adiciona registos para veres as percentagens.</div>'; return; }
  let prod=0, vend=0, auto=0, comp=0, total=0, diasTot=0, prodComDias=0;
  registos.forEach(r=>{
    const d = computeSolarRecordDerived(r);
    if(r.dias){ diasTot += r.dias; prodComDias += r.kwhProduzidos; }
    prod += r.kwhProduzidos; vend += r.kwhVendidos; auto += d.autoconsumo; comp += d.kwhComprados; total += d.consumoTotalCasa;
  });
  const p = (a,b)=> b>0 ? Math.min(100,(a/b)*100) : 0;
  const pAuto = p(auto,prod), pVend = p(vend,prod), pCob = p(auto,total), pRede = p(comp,total);
  const stack=(a,ca,la,b,cb,lb,pa,pb)=>`<div class="sl-bar"><i style="width:${pa}%; background:${ca};"></i><i style="width:${pb}%; background:${cb};"></i></div><div class="sl-leg"><span><i style="background:${ca}"></i>${la} <b>${pa.toFixed(1)}%</b></span><span><i style="background:${cb}"></i>${lb} <b>${pb.toFixed(1)}%</b></span></div>`;
  container.innerHTML = `<div class="iv-grid" style="grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));">
    <div class="iv-card"><div class="cr-lbl">Do que produzes</div><div class="iv-val">${prod.toFixed(0)} kWh</div>${stack(0,'#e0a526','Consumido em casa',0,'#1f8a5c','Vendido à rede',pAuto,pVend)}<div class="fu-acc" style="margin-top:8px;">${auto.toFixed(0)} kWh consumidos · ${vend.toFixed(0)} kWh vendidos${diasTot>0?` · média ${(prodComDias/diasTot).toFixed(1)} kWh/dia`:''}</div></div>
    <div class="iv-card"><div class="cr-lbl">Do que a casa consome</div><div class="iv-val">${total.toFixed(0)} kWh</div>${stack(0,'#e0a526','Vem dos painéis',0,'#3d6f8e','Vem da rede',pCob,pRede)}<div class="fu-acc" style="margin-top:8px;">${auto.toFixed(0)} kWh dos painéis · ${comp.toFixed(0)} kWh da rede</div></div>
  </div>`;
}
function renderSolarChart(){
  const container = document.getElementById('solar-chart');
  const registos = solarEfetivos().sort((a,b)=>solarSortKey(a).localeCompare(solarSortKey(b)));
  if(registos.length === 0){ container.innerHTML = '<div class="empty">Ainda não há registos.</div>'; return; }
  let cumulative = 0;
  const vals = [], labels = [];
  const di = state.solar.dataInstalacao; if(di){ vals.push(0); labels.push(di.slice(8,10)+'/'+di.slice(5,7)+'/'+di.slice(2,4)); }
  registos.forEach(r=>{ cumulative += computeSolarRecordDerived(r).poupancaTotal; vals.push(cumulative); const d=(r.fim || (r.mes+'-01')); labels.push(d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(2,4)); });
  const custo = Number(state.solar.custoInstalacao)||0;
  const series = [{ name:'Poupança acumulada', color:'#1f8a5c', values:vals, area:true }];
  if(custo>0) series.push({ name:'Custo da instalação', color:'#b04a3e', values:vals.map(()=>custo), dash:true });
  drawHoverChart(container, { labels, series, dots: registos.length<=12, tipExtra:i=> custo>0 ? `<br><span style="color:#c5ccd6">${Math.min(100,vals[i]/custo*100).toFixed(1)}% recuperado</span>` : '' });
}
function renderSolarHistorico(){
  const container = document.getElementById('solar-historico');
  const registos = state.solar.registos.slice().sort((a,b)=>solarSortKey(b).localeCompare(solarSortKey(a)));
  if(registos.length === 0){ container.innerHTML = '<div class="empty">Ainda não adicionaste nenhum registo. Carrega em "Novo registo".</div>'; return; }
  const maxP = Math.max(...registos.map(r=>computeSolarRecordDerived(solarAdjust(r).r).poupancaTotal),1);
  container.innerHTML = `<div class="iv-grid" style="grid-template-columns:repeat(auto-fill,minmax(min(360px,100%),1fr));">${registos.map(r0=>{
    const adj = solarAdjust(r0); const r = adj.r; const d = computeSolarRecordDerived(r);
    const note = adj.status==='fora' ? 'antes da instalação — não conta' : adj.status==='parcial' ? 'desde a instalação — só os kWh da rede divididos por dias' : '';
    return `<div class="iv-card" ${adj.status==='fora'?'style="opacity:.5;"':''}>
      <div class="iv-top"><div class="iv-name">${solarPeriodLabel(r)}</div><div class="row-actions"><button class="icon-btn" data-edit-solar="${r.id}" title="Editar">✎</button><button class="icon-btn" data-del-solar="${r.id}" title="Remover">✕</button></div></div>
      <div class="fu-acc">${r.dias?r.dias+' dias · ':''}${r.dias?(r.kwhProduzidos/r.dias).toFixed(1)+' kWh/dia':''}${note?' · '+note:''}</div>
      ${r.fatura?`<div class="fu-acc">Fatura ${fmtMoney(r.fatura.total)}${r.fatura.potenciaKVA?' · '+String(r.fatura.potenciaKVA).replace('.',',')+' kVA':''}${r.fatura.tarifa?' '+escapeHtml(r.fatura.tarifa):''}${r.fatura.descontoPct?' · '+r.fatura.descontoPct+'% desc.':''}${r.fatura.potenciaCusto?' · potência '+fmtMoney(r.fatura.potenciaCusto):''}</div>`:''}${r.injecaoEstimada?'<div class="fu-acc">Vendidos estimados a partir do total mensal do inversor.</div>':''}
      <div class="iv-val" style="color:#1f8a5c;">${fmtMoney(d.poupancaTotal)}</div>
      <div class="fu-bar"><i style="width:${(d.poupancaTotal/maxP*100).toFixed(1)}%; background:#1f8a5c;"></i></div>
      <div class="fu-acc" style="margin-top:4px;">${fmtMoney(d.receitaVenda)} de venda + ${fmtMoney(d.poupancaAutoconsumo)} de autoconsumo</div>
      <div class="iv-kv"><div><span>Produzidos</span><b>${r.kwhProduzidos.toFixed(1)} kWh</b></div><div><span>Vendidos</span><b>${r.kwhVendidos.toFixed(1)} kWh · ${d.pctVendida.toFixed(0)}%</b></div><div><span>Consumo da produção</span><b>${d.autoconsumo.toFixed(1)} kWh · ${d.pctAutoconsumo.toFixed(0)}%</b></div><div><span>Casa coberta pelos painéis</span><b>${d.pctCobertura.toFixed(0)}%</b></div><div><span>Comprados à rede</span><b>${d.kwhComprados.toFixed(1)} kWh</b></div><div><span>Consumo total ${d.kwhUsadosReal!=null?'':'(estimado)'}</span><b>${d.consumoTotalCasa.toFixed(1)} kWh</b></div></div>
    </div>`; }).join('')}</div>`;
  container.querySelectorAll('[data-edit-solar]').forEach(btn=>{
    btn.addEventListener('click', ()=> startEditSolar(btn.getAttribute('data-edit-solar')));
  });
  container.querySelectorAll('[data-del-solar]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      state.solar.registos = state.solar.registos.filter(r=>r.id !== btn.getAttribute('data-del-solar'));
      saveState();
      renderSolarAll();
      showToast('Registo removido.');
    });
  });
}
function renderSolarHero(){
  const hero=document.getElementById('solar-hero'); if(!hero) return;
  const custo=Number(state.solar.custoInstalacao)||0, regs=solarEfetivos();
  const tot=regs.reduce((s,r)=>s+computeSolarRecordDerived(r).poupancaTotal,0);
  const avg=regs.length?tot/regs.length:0, pct=custo>0?Math.min(100,tot/custo*100):0, rem=Math.max(0,custo-tot);
  const mP=avg>0?Math.ceil(rem/avg):null;
  const payback = custo<=0 ? 'Define o custo da instalação para ver o retorno.' : tot>=custo ? 'Já recuperaste o investimento! ' : mP!=null ? 'Faltam cerca de '+(mP>=12?Math.floor(mP/12)+' ano(s)'+(mP%12?' e '+(mP%12)+' mes(es)':''):mP+' mes(es)')+', ao ritmo médio atual' : 'Ainda sem dados suficientes para estimar';
  const dias=regs.reduce((s,r)=>s+(r.dias||0),0), prodD=regs.reduce((s,r)=>s+(r.dias?r.kwhProduzidos:0),0);
  hero.innerHTML=`<div class="fu-hero" style="background:linear-gradient(135deg,rgba(224,165,38,.16),rgba(31,138,92,.10));">
    <div class="fu-top"><div><div class="cr-lbl">Já poupaste</div><div class="cr-big">${fmtMoney(tot)}</div><div class="fu-sub">${regs.length} ${regs.length===1?'registo':'registos'}</div></div>
      <div class="fu-next"><div class="cr-lbl">Retorno</div><b>${custo>0?pct.toFixed(1).replace('.',',')+'% recuperado':'—'}</b><span>${payback}</span></div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;"><button type="button" class="btn secondary" id="solar-cost-btn">Instalação</button><button type="button" class="btn secondary" id="solar-imp-btn">Importar</button><button type="button" class="btn" id="solar-add">Novo registo</button></div></div>
    ${custo>0?`<div class="cr-bar"><i style="width:${pct}%"></i></div><div class="cr-barl"><span>${fmtMoney(tot)} poupados</span><span>Instalação ${fmtMoney(custo)}</span></div>`:''}
    <div class="cr-chips">${custo>0?`<span class="cr-chip">Custo <b>${fmtMoney(custo)}</b></span>`:''}${regs.length?`<span class="cr-chip">Poupança média <b>${fmtMoney(avg)}/registo</b></span>`:''}${dias>0?`<span class="cr-chip">Produção média <b>${(prodD/dias).toFixed(1)} kWh/dia</b></span>`:''}${state.solar.sistema&&state.solar.sistema.kwp?`<span class="cr-chip">Sistema <b>${String(state.solar.sistema.kwp).replace('.',',')} kWp</b></span>`:''}${state.solar.dataInstalacao?`<span class="cr-chip">Instalado em <b>${state.solar.dataInstalacao.split('-').reverse().join('/')}</b></span>`:''}</div>
  </div>`;
  const tog=(id,btn)=>{ const b=document.getElementById(btn); if(b) b.addEventListener('click',()=>{ const c=document.getElementById(id); const show=c.style.display==='none'; if(show && id==='solar-form-card') cancelEditSolar(); c.style.display=show?'':'none'; if(show) c.scrollIntoView({behavior:'smooth',block:'start'}); }); };
  tog('solar-cost-card','solar-cost-btn'); tog('solar-form-card','solar-add'); tog('solar-import-card','solar-imp-btn');
}

/* ===== Importação de fatura EDP e produção Solplanet ===== */
let pendingSolar = null;
const PT_MES = { jan:1, fev:2, mar:3, abr:4, mai:5, jun:6, jul:7, ago:8, set:9, out:10, nov:11, dez:12 };
function ptNum(x){ return parseFloat(String(x).replace(/\./g,'').replace(',','.')); }
function ptMes(w){ return PT_MES[String(w).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').slice(0,3)]; }
function isoD(y,m,d){ return y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'); }
function parseEdpText(t){
  const o = {};
  const pm = t.match(/Per[ií]odo de fatura[cç][aã]o:\s*(\d{1,2})\s+de\s+(\w+)(?:\s+(\d{4}))?\s+a\s+(\d{1,2})\s+de\s+(\w+)\s+(\d{4})/i);
  if(!pm) return null;
  const m1 = ptMes(pm[2]), m2 = ptMes(pm[5]), y2 = Number(pm[6]);
  const y1 = pm[3] ? Number(pm[3]) : (m1 > m2 ? y2-1 : y2);
  o.inicio = isoD(y1,m1,Number(pm[1])); o.fim = isoD(y2,m2,Number(pm[4]));
  const em = t.match(/emitido a:\s*(\d{1,2})\s+de\s+(\w+)\s+(\d{4})/i); if(em) o.emissao = isoD(Number(em[3]), ptMes(em[2]), Number(em[1]));
  const tp = t.match(/a pagar\?\s*(?:A\s+B\s+C\s+D\s*)?([\d.,]+)\s*€/i); if(tp) o.total = ptNum(tp[1]);
  const db = t.match(/a partir de:[\s\S]{0,80}?(\d{1,2})\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\s+(\d{4})/i); if(db) o.debito = isoD(Number(db[3]), ptMes(db[2]), Number(db[1]));
  const pt = t.match(/(\d+(?:,\d+)?)\s*kVA\s*-\s*(\w+)/i); if(pt){ o.potenciaKVA = ptNum(pt[1]); o.tarifa = pt[2]; }
  const re = /(\d{1,2})\s+([a-zç]{3})\s+a\s+(\d{1,2})\s+([a-zç]{3})\s+(\d{4})\s+(\d+(?:,\d+)?)\s*kWh\s+([\d,]+)\s*€\s+([\d,]+)\s*€(?:\s+(\d+)%\s*\(-?([\d,]+)\s*€\))?\s+([\d,]+)\s*€/gi;
  let x, kwh = 0, net = 0, price = null, disc = null, found = false;
  while((x = re.exec(t))){
    const m2x = ptMes(x[4]), y = Number(x[5]), m1x = ptMes(x[2]);
    const ini = isoD(m1x > m2x ? y-1 : y, m1x, Number(x[1]));
    if(ini < o.inicio) continue;
    found = true; kwh += ptNum(x[6]); net += ptNum(x[11]); price = ptNum(x[7]); if(x[9]) disc = Number(x[9]);
  }
  if(found){ o.kwhFaturados = kwh; o.energiaCusto = Math.round(net*100)/100; o.precoEnergiaKwh = price; if(disc) o.descontoPct = disc; }
  const pw = t.match(/Pot[eê]ncia\s*\([\d,]+\s*kVA\)\s+[\s\S]{0,40}?(\d+)\s*dias\s+([\d,]+)\s*€\s+([\d,]+)\s*€/i); if(pw){ o.precoPotenciaDia = ptNum(pw[2]); o.potenciaCusto = ptNum(pw[3]); }
  const ie = t.match(/IEC\s+(\d+(?:,\d+)?)\s*kWh\s+([\d,]+)\s*€/i); o.precoIEC = ie ? ptNum(ie[2]) : 0.001;
  const cav = t.match(/Contribui[cç][aã]o Audiovisual\s+1 m[eê]s\s+([\d,]+)\s*€/i); if(cav) o.cav = ptNum(cav[1]);
  const iva = /IVA\s*\([^)]*\)\s*[\d.,]+\s*€\s*(\d+)\s*%/gi; let v, taxas = [];
  while((v = iva.exec(t))) taxas.push(Number(v[1]));
  o.ivaEnergia = taxas.indexOf(6) >= 0 ? 6 : 23;
  if(o.kwhFaturados > 0 && o.energiaCusto != null){
    o.precoCompra = Math.round(((o.energiaCusto/o.kwhFaturados)*(1+o.ivaEnergia/100) + o.precoIEC*1.23)*10000)/10000;
  }
  return o;
}
function kwhNum(v){ if(v==null||v==='') return null; const n = parseFloat(String(v).replace(/[^\d.\-]/g,'')); return isNaN(n) ? null : n; }
function parseSolplanetRows(rows){
  if(!rows || rows.length < 3) return null;
  const hdr = rows[0], mi = hdr.findIndex(c=>typeof c==='string' && /^\d{4}-\d{2}$/.test(c.trim()));
  if(mi < 0) return null;
  let dr = -1; for(let i=2;i<rows.length;i++){ if(rows[i] && rows[i].some(c=>c!=null && c!=='')){ dr = i; break; } }
  if(dr < 0) return null;
  const row = rows[dr], find = (re, fb) => { const i = hdr.findIndex(c=>typeof c==='string' && re.test(c)); return i >= 0 ? i : fb; };
  const dias = [];
  for(let c=mi;c<hdr.length+40;c++){ const d = Number(rows[1] && rows[1][c]); if(!(d>=1)) continue; const v = row[c]; if(v!=null && v!=='') dias[d-1] = Number(v)||0; }
  const o = { month: hdr[mi].trim(), dias: Array.from(dias, v=>v==null?null:v) };
  o.compra = kwhNum(row[find(/compra/i,7)]); o.injecao = kwhNum(row[find(/inje/i,8)]); o.consumo = kwhNum(row[find(/^consumo/i,9)]);
  o.geracao = kwhNum(row[find(/gera[cç][aã]o no lado ca/i,10)]); o.horas = kwhNum(row[find(/horas equiv/i,12)]);
  o.kwp = kwhNum(row[find(/capacidade/i,5)]); o.modelo = String(row[find(/^modelo/i,3)]||'').trim();
  const lg = String(row[find(/grid connection|liga[cç][aã]o/i,6)]||'').match(/\d{4}-\d{2}-\d{2}/); o.ligacao = lg ? lg[0] : '';
  if(o.geracao == null) o.geracao = Math.round(dias.reduce((a,b)=>a+(b||0),0)*10)/10;
  return o;
}
function solarProdPeriodo(inicio, fim){
  const prod = state.solar.producao || {}; let kwh = 0, inj = 0, falta = 0, dias = 0, mesesFalta = {};
  const d0 = new Date(inicio+'T00:00:00Z'), d1 = new Date(fim+'T00:00:00Z');
  for(let d=new Date(d0); d<=d1; d.setUTCDate(d.getUTCDate()+1)){
    dias++;
    const k = d.toISOString().slice(0,7), day = d.getUTCDate(), m = prod[k], v = m && m.dias ? m.dias[day-1] : null;
    if(v == null){ falta++; mesesFalta[k] = 1; continue; }
    kwh += v; if(m.injecao != null && m.geracao > 0) inj += m.injecao * v / m.geracao;
  }
  return { kwh: Math.round(kwh*10)/10, inj: Math.round(inj*10)/10, falta, dias, mesesFalta: Object.keys(mesesFalta) };
}
function loadScriptOnce(url){
  return new Promise((res,rej)=>{ if(document.querySelector('script[src="'+url+'"]')) return res(); const sc = document.createElement('script'); sc.src = url; sc.onload = res; sc.onerror = ()=>rej(new Error('Não foi possível carregar '+url)); document.head.appendChild(sc); });
}
async function solarPdfText(file){
  await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  let out = '';
  for(let p=1;p<=pdf.numPages;p++){
    const tc = await (await pdf.getPage(p)).getTextContent();
    const it = tc.items.filter(i=>i.str && i.str.trim()).map(i=>({ s:i.str, x:i.transform[4], y:i.transform[5] })).sort((a,b)=> (Math.abs(a.y-b.y) < 3 ? a.x-b.x : b.y-a.y));
    let last = null, line = [];
    it.forEach(i=>{ if(last != null && Math.abs(i.y-last) >= 3){ out += line.join(' ')+'\n'; line = []; } line.push(i.s); last = i.y; });
    if(line.length) out += line.join(' ')+'\n';
  }
  return out;
}
async function solarXlsxRows(file){
  await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
  const wb = window.XLSX.read(await file.arrayBuffer(), { type:'array' });
  return window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, raw:true, defval:null });
}
const fK = n => (Math.round(n*10)/10).toString().replace('.',',')+' kWh';
const fD = d => d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4);
async function handleSolarFiles(files){
  const out = document.getElementById('solar-import-out'); out.innerHTML = '<p class="field-hint">A ler...</p>';
  const lines = [], warns = []; let fat = null, meses = [];
  for(const f of files){
    try{
      if(/\.pdf$/i.test(f.name)){
        const o = parseEdpText(await solarPdfText(f));
        if(!o){ warns.push(f.name+': não encontrei o período de faturação (não parece uma fatura EDP).'); continue; }
        fat = o;
      } else {
        const o = parseSolplanetRows(await solarXlsxRows(f));
        if(!o){ warns.push(f.name+': não reconheci o formato do relatório Solplanet.'); continue; }
        state.solar.producao[o.month] = { dias:o.dias, compra:o.compra, injecao:o.injecao, consumo:o.consumo, geracao:o.geracao, horas:o.horas };
        if(o.kwp || o.modelo) state.solar.sistema = { kwp:o.kwp, modelo:o.modelo, ligacao:o.ligacao };
        if(!state.solar.dataInstalacao && o.ligacao) state.solar.dataInstalacao = o.ligacao;
        meses.push(o);
      }
    }catch(e){ console.error(e); warns.push(f.name+': '+(e.message||'erro ao ler.')); }
  }
  if(meses.length){ saveState(); lines.push('<b>Produção guardada</b>: '+meses.map(m=>m.month+' ('+fK(m.geracao)+', '+m.dias.filter(v=>v!=null).length+' dias)').join('; ')+(state.solar.sistema&&state.solar.sistema.modelo?'. Inversor '+escapeHtml(state.solar.sistema.modelo)+', '+String(state.solar.sistema.kwp).replace('.',',')+' kWp.':'')); }
  pendingSolar = null;
  if(fat){
    const p = solarProdPeriodo(fat.inicio, fat.fim);
    lines.push('<b>Fatura EDP</b>: período '+fD(fat.inicio)+' a '+fD(fat.fim)+(fat.total!=null?', a pagar '+fmtMoney(fat.total):'')+(fat.debito?' (débito a '+fD(fat.debito)+')':'')+'.');
    lines.push('Energia da rede faturada: '+(fat.kwhFaturados!=null?fK(fat.kwhFaturados):'não encontrei')+(fat.precoEnergiaKwh?' a '+String(fat.precoEnergiaKwh).replace('.',',')+' €/kWh':'')+(fat.descontoPct?' com '+fat.descontoPct+'% de desconto':'')+'. Potência '+(fat.potenciaKVA?String(fat.potenciaKVA).replace('.',',')+' kVA':'?')+(fat.tarifa?', tarifa '+escapeHtml(fat.tarifa):'')+(fat.potenciaCusto?', '+fmtMoney(fat.potenciaCusto)+' no período':'')+'.');
    if(fat.precoCompra) lines.push('Preço de compra calculado: '+String(fat.precoCompra).replace('.',',')+' €/kWh (energia com desconto e IVA '+fat.ivaEnergia+'% mais IEC). Não há venda de excedente na fatura, por isso o preço de venda fica a 0.');
    lines.push('Produção no período: '+fK(p.kwh)+' em '+(p.dias-p.falta)+' de '+p.dias+' dias; vendidos estimados '+fK(p.inj)+' (injeção mensal do inversor repartida pela produção de cada dia).');
    const ms = (state.solar.producao||{}); const cmp = fat.fim.slice(0,7);
    if(p.falta) warns.push('Faltam '+p.falta+' dias de produção ('+p.mesesFalta.join(', ')+'). Importa também o Excel desses meses e volta a ler a fatura.');
    pendingSolar = { fatura: { emissao:fat.emissao, debito:fat.debito, total:fat.total, potenciaKVA:fat.potenciaKVA, tarifa:fat.tarifa, descontoPct:fat.descontoPct||null, kwhFaturados:fat.kwhFaturados, precoEnergiaKwh:fat.precoEnergiaKwh, energiaCusto:fat.energiaCusto, precoPotenciaDia:fat.precoPotenciaDia, potenciaCusto:fat.potenciaCusto, cav:fat.cav, ivaEnergia:fat.ivaEnergia }, injEst: true, fat, p };
  }
  out.innerHTML = lines.map(l=>'<p style="margin:4px 0;">'+l+'</p>').join('') + warns.map(w=>'<p style="margin:4px 0;color:#b3261e;">'+escapeHtml(w)+'</p>').join('') + (fat ? '<button type="button" class="btn" id="solar-fill" style="margin-top:8px;">Preencher o registo</button>' : '');
  const fb = document.getElementById('solar-fill'); if(fb) fb.onclick = solarFillForm;
  renderSolarAll(); document.getElementById('solar-import-card').style.display = '';
  if(fat && !warns.length) {}
}
function solarFillForm(){
  if(!pendingSolar) return;
  const f = pendingSolar.fat, p = pendingSolar.p, set = (id,v)=>{ document.getElementById(id).value = v; };
  const ex = state.solar.registos.find(r=>r.fim === f.fim && r.inicio === f.inicio);
  cancelEditSolar();
  set('solar-inicio', f.inicio); set('solar-fim', f.fim); updateSolarDiasHint();
  set('solar-kwh-produzidos', p.kwh); set('solar-kwh-vendidos', Math.min(p.inj, p.kwh));
  set('solar-kwh-autoconsumo',''); set('solar-preco-venda', ex ? ex.precoVenda : 0);
  set('solar-preco-compra', f.precoCompra != null ? f.precoCompra : (ex ? ex.precoCompra : ''));
  set('solar-kwh-comprados', f.kwhFaturados != null ? f.kwhFaturados : ''); set('solar-kwh-usados','');
  if(ex){ editingSolarId = ex.id; document.getElementById('solar-form-submit').textContent = 'Guardar alterações'; document.getElementById('solar-form-cancel').style.display = 'inline-block'; }
  document.getElementById('solar-form-card').style.display = '';
  document.getElementById('form-solar').scrollIntoView({behavior:'smooth', block:'start'});
}
function solarAttach(r){
  if(pendingSolar && pendingSolar.fatura){ r.fatura = pendingSolar.fatura; r.injecaoEstimada = true; }
  pendingSolar = null;
  const o = document.getElementById('solar-import-out'); if(o) o.innerHTML = '';
  const fi = document.getElementById('solar-files'); if(fi) fi.value = '';
}
document.getElementById('solar-files').addEventListener('change', e=>{ const fl = Array.from(e.target.files||[]); if(fl.length) handleSolarFiles(fl); });
window.__solarParse = { parseEdpText, parseSolplanetRows, solarProdPeriodo };
function renderSolarAll(){
  document.getElementById('solar-custo').value = state.solar.custoInstalacao || '';
  document.getElementById('solar-data-install').value = state.solar.dataInstalacao || '';
  renderSolarROI();
  try{ renderSolarHero(); }catch(e){ console.error(e); }
  renderSolarPct();
  renderSolarChart();
  renderSolarHistorico();
}
let editingSolarId = null;
function startEditSolar(id){
  const r = state.solar.registos.find(x=>x.id===id);
  if(!r) return;
  editingSolarId = id;
  document.getElementById('solar-inicio').value = r.inicio || (r.mes+'-01');
  document.getElementById('solar-fim').value = r.fim || '';
  updateSolarDiasHint();
  document.getElementById('solar-kwh-produzidos').value = r.kwhProduzidos;
  document.getElementById('solar-kwh-vendidos').value = r.kwhVendidos;
  document.getElementById('solar-kwh-autoconsumo').value = r.kwhAutoconsumo != null ? r.kwhAutoconsumo : '';
  document.getElementById('solar-preco-venda').value = r.precoVenda;
  document.getElementById('solar-preco-compra').value = r.precoCompra;
  document.getElementById('solar-kwh-comprados').value = r.kwhComprados;
  document.getElementById('solar-kwh-usados').value = r.kwhUsados != null ? r.kwhUsados : '';
  document.getElementById('solar-form-submit').textContent = 'Guardar alterações';
  document.getElementById('solar-form-cancel').style.display = 'inline-block';
  document.getElementById('solar-form-card').style.display = '';
  document.getElementById('form-solar').scrollIntoView({behavior:'smooth', block:'start'});
}
function cancelEditSolar(){
  editingSolarId = null;
  document.getElementById('solar-form-submit').textContent = 'Adicionar registo';
  document.getElementById('form-solar').reset();
  document.getElementById('solar-dias-hint').textContent = '';
  document.getElementById('solar-form-card').style.display = 'none';
}
function renderIrsJovemStatus(){
  const container = document.getElementById('irs-jovem-status');
  document.getElementById('irs-jovem-ano-afonso').value = state.settings.irsJovemStartYear.afonso || '';
  document.getElementById('irs-jovem-ano-leonor').value = state.settings.irsJovemStartYear.leonor || '';
  const thisYear = new Date().getFullYear();
  const owners = isSingleUser() ? ['afonso'] : OWNERS;
  let html = '';
  owners.forEach(owner=>{
    const startYear = state.settings.irsJovemStartYear[owner];
    if(!startYear) return;
    const nowTier = computeIrsJovemTier(startYear, thisYear);
    const nextTier = computeIrsJovemTier(startYear, thisYear + 1);
    if(!nowTier) return;
    if(nowTier.ended){
      html += `<p class="helptext">${OWNER_LABEL[owner]}: já não está abrangido pelo IRS Jovem (passaram os 10 anos).</p>`;
      return;
    }
    let line = `<p class="helptext"><strong style="color:var(--paper);">${OWNER_LABEL[owner]}</strong>: ${thisYear}º ano fiscal é o ${nowTier.year}º ano de IRS Jovem — isenção de <strong>${nowTier.pct}%</strong>.`;
    if(nextTier && nextTier.pct !== nowTier.pct){
      line += ` <span style="color:var(--savings);">No próximo ano (${thisYear+1}) desce para ${nextTier.ended ? '0% (acaba o benefício)' : nextTier.pct+'%'} — o teu salário líquido pode baixar sozinho, mesmo sem nada mudar no bruto.</span>`;
    }
    line += '</p>';
    html += line;
  });
  container.innerHTML = html || '<div class="empty">Preenche o ano de início acima para veres o teu escalão atual.</div>';
}

function isSingleUser(){ return !state.settings.ownerNames.leonor; }
function computeIrsJovemTier(startYear, year){
  if(!startYear) return null;
  const yearsWorked = year - startYear + 1;
  if(yearsWorked < 1) return null; // ainda não começou
  if(yearsWorked > 10) return { year: yearsWorked, pct: 0, ended: true };
  let pct;
  if(yearsWorked === 1) pct = 100;
  else if(yearsWorked <= 4) pct = 75;
  else if(yearsWorked <= 7) pct = 50;
  else pct = 25;
  return { year: yearsWorked, pct, ended: false };
}
function applyOwnerNames(){
  OWNER_LABEL.afonso = state.settings.ownerNames.afonso || 'Afonso';
  OWNER_LABEL.leonor = state.settings.ownerNames.leonor || 'Leonor';
  document.querySelectorAll('option[value="afonso"]').forEach(o=> o.textContent = OWNER_LABEL.afonso);
  document.querySelectorAll('option[value="leonor"]').forEach(o=> o.textContent = OWNER_LABEL.leonor);
  document.querySelectorAll('[data-owner-name="afonso"]').forEach(el=> el.textContent = OWNER_LABEL.afonso);
  document.querySelectorAll('[data-owner-name="leonor"]').forEach(el=> el.textContent = OWNER_LABEL.leonor);
  document.querySelectorAll('[data-owner-name-upper="afonso"]').forEach(el=> el.textContent = OWNER_LABEL.afonso.toUpperCase());
  document.querySelectorAll('[data-owner-name-upper="leonor"]').forEach(el=> el.textContent = OWNER_LABEL.leonor.toUpperCase());
  document.body.classList.toggle('single-user', isSingleUser());
}
const ACCOUNT_TYPES = ['corrente','poupanca','investimento'];
const ACCOUNT_TYPE_LABEL = { corrente:'Conta à Ordem', poupanca:'Poupança', investimento:'Investimentos' };
const ALL_ACCOUNT_KEYS = OWNERS.flatMap(o => ACCOUNT_TYPES.map(t => o+'_'+t));

const CAT_RECEITA = ['Salário','IRS Jovem','Freelance / Extra','Subsídios','Retorno de investimento','Reembolso','Outro'];
const CAT_DESPESA = [
  'Renda','Habitação','Água','Luz','Internet','Telemóvel',
  'Alimentação','Restauração','Supermercado','Compras',
  'Transporte','Via Verde','Gasolina','Saúde','Seguro Casa','Seguro Carro','Ginásio','Sporting','Bosch',
  'Veterinário (Truta)','Creche (Truta)','Extras (Truta)',
  'Lazer','Subscrições','Educação','Vestuário','Outro',
  'Ração','Seguro Vida','Viagens','Business trip'
];
const FUTURA_BASE_CATEGORIES = ['Casa','Automóvel','Educação','Saúde','Tecnologia','Viagem','Outro'];
function getReceitaCategories(){ return [...CAT_RECEITA, ...state.customCategories.receita]; }
function getDespesaCategories(){ return [...new Set([...CAT_DESPESA, ...state.customCategories.despesa])]; }
// Grupos de despesa (só organização/visualização — as categorias e todos os cálculos continuam iguais)
const CAT_GROUPS = [
  ['Despesas fixas', ['Renda','Habitação','Luz','Água','Internet','Telemóvel','Ginásio','Subscrições','Sporting']],
  ['Despesas variáveis', ['Alimentação','Supermercado','Bosch','Educação','Gasolina','Saúde','Transporte','Via Verde','Vestuário']],
  ['Despesas anuais', ['Seguro Carro','Seguro Vida','Seguro Casa']],
  ['Truta', ['Ração','Creche (Truta)','Veterinário (Truta)','Extras (Truta)']],
  ['Lazer', ['Viagens','Compras','Restauração','Lazer']],
  ['Outros', ['Outro','Levantamento','acerto','Business trip']]
];
const GROUP_COLORS = { 'Despesas fixas':'#4f8fc9', 'Despesas variáveis':'#eda100', 'Despesas anuais':'#8E7CC3', 'Truta':'#1baf7a', 'Lazer':'#C95B8B', 'Outros':'#9aa5b1' };
function despesaGroupOf(cat){
  const custom = (state.customCategoryGroup||{})[cat];
  if(custom && CAT_GROUPS.some(g=>g[0]===custom)) return custom;
  for(const [g, list] of CAT_GROUPS){ if(list.includes(cat)) return g; }
  return 'Outros';
}
function getFuturaCategories(){ return [...FUTURA_BASE_CATEGORIES, ...state.customCategories.futuras]; }
function categorySelectOptionsHtml(cats, grouped){
  const tail = `<option value="__new__">+ Adicionar nova categoria...</option>`;
  if(!grouped) return cats.map(c=>`<option value="${c}">${c}</option>`).join('') + tail;
  let html = '';
  CAT_GROUPS.forEach(([g, list])=>{
    const inGroup = cats.filter(c => despesaGroupOf(c) === g);
    if(!inGroup.length) return;
    const ordered = [...list.filter(c=>inGroup.includes(c)), ...inGroup.filter(c=>!list.includes(c)).sort((a,b)=>a.localeCompare(b,'pt'))];
    html += `<optgroup label="${g}">` + ordered.map(c=>`<option value="${c}">${c}</option>`).join('') + `</optgroup>`;
  });
  return html + tail;
}
const ESSENTIAL_DEFAULT = new Set([
  'Renda','Habitação','Água','Luz','Internet','Telemóvel',
  'Alimentação','Supermercado','Transporte','Saúde','Seguro Casa','Seguro Carro',
  'Veterinário (Truta)','Creche (Truta)','Ração','Seguro Vida'
]);
const SPLIT_DEFAULT_CATEGORIES = new Set(['Água','Luz','Internet']);
// Categories always treated as bills/fixed costs, never counted as personal/discretionary spend —
// regardless of the "essencial" checkbox on the individual entry.
const BILL_CATEGORIES = new Set([
  'Renda','Habitação','Água','Luz','Internet','Telemóvel',
  'Veterinário (Truta)','Creche (Truta)','Educação',
  'Supermercado','Seguro Casa','Seguro Carro'
]);
// Categories counted as personal/discretionary spend (restaurantes, compras normais, lazer...).
const PERSONAL_SPEND_CATEGORIES = new Set([
  'Restauração','Compras','Lazer','Vestuário','Extras (Truta)','Outro',
  'Alimentação','Transporte','Saúde','Ginásio','Sporting','Bosch','Subscrições'
]);
function isPersonalSpendCategory(cat){ return PERSONAL_SPEND_CATEGORIES.has(cat) || state.customCategoryType[cat] === 'personal'; }
const BANKS = ['ActiveBank','Revolut','Caixa Débito','Caixa Crédito','BPI'];

const currency = new Intl.NumberFormat('pt-PT', { style:'currency', currency:'EUR' });
const fmtMoney = (n) => currency.format(Number(n)||0);
const monthNamesShort = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

function accKey(owner, type){ return owner+'_'+type; }

/* ======================= PORTUGUESE HOLIDAYS (Lisboa) ======================= */
function computeEaster(year){
  const a = year % 19;
  const b = Math.floor(year/100);
  const c = year % 100;
  const d = Math.floor(b/4);
  const e = b % 4;
  const f = Math.floor((b+8)/25);
  const g = Math.floor((b-f+1)/3);
  const h = (19*a+b-d-g+15) % 30;
  const i = Math.floor(c/4);
  const k = c % 4;
  const l = (32+2*e+2*i-h-k) % 7;
  const mm = Math.floor((a+11*h+22*l)/451);
  const month = Math.floor((h+l-7*mm+114)/31);
  const day = ((h+l-7*mm+114) % 31) + 1;
  return { m: month, d: day };
}
function getPortugueseHolidays(year){
  const holidays = [];
  const push = (y,m,d)=> holidays.push(`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
  push(year,1,1); // Ano Novo
  const e = computeEaster(year);
  const easterDate = new Date(year, e.m-1, e.d);
  const goodFriday = new Date(easterDate); goodFriday.setDate(goodFriday.getDate()-2);
  push(goodFriday.getFullYear(), goodFriday.getMonth()+1, goodFriday.getDate()); // Sexta-feira Santa
  push(easterDate.getFullYear(), easterDate.getMonth()+1, easterDate.getDate()); // Páscoa
  const corpus = new Date(easterDate); corpus.setDate(corpus.getDate()+60);
  push(corpus.getFullYear(), corpus.getMonth()+1, corpus.getDate()); // Corpo de Deus
  push(year,4,25);  // Dia da Liberdade
  push(year,5,1);   // Dia do Trabalhador
  push(year,6,10);  // Dia de Portugal
  push(year,6,13);  // Santo António (feriado municipal de Lisboa)
  push(year,8,15);  // Assunção de Nossa Senhora
  push(year,10,5);  // Implantação da República
  push(year,11,1);  // Todos os Santos
  push(year,12,1);  // Restauração da Independência
  push(year,12,8);  // Imaculada Conceição
  push(year,12,25); // Natal
  return holidays;
}
function countBusinessDays(year, month){
  const holidays = new Set(getPortugueseHolidays(year));
  const daysInMonth = new Date(year, month, 0).getDate();
  let count = 0;
  for(let d=1; d<=daysInMonth; d++){
    const date = new Date(year, month-1, d);
    const dow = date.getDay();
    const iso = `${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    if(dow !== 0 && dow !== 6 && !holidays.has(iso)) count++;
  }
  return count;
}

/* ======================= PROJECTION ASSUMPTIONS ======================= */
const DEFAULT_CATEGORY_ESTIMATES = {
  'Água': 20,
  'Luz': 65,
  'Internet': 35,
  'Telemóvel': 15,
  'Ginásio': 40,
  'Creche (Truta)': 60,
  'Seguro Casa': 25,
  'Seguro Carro': 35
};
function computeAssumedMonthlyExpenses(){
  const usedCategories = new Set();
  state.entries.forEach(e=>{ if(e.type==='despesa') usedCategories.add(e.category); });
  state.recurring.forEach(t=>{ if(t.kind==='despesa') usedCategories.add(t.category); });
  const assumed = [];
  Object.entries(DEFAULT_CATEGORY_ESTIMATES).forEach(([cat, amt])=>{
    if(!usedCategories.has(cat)) assumed.push({ category:cat, amount:amt });
  });
  return assumed;
}

/* ======================= STATE ======================= */
let state = defaultState();

function defaultState(){
  const initial = {};
  ALL_ACCOUNT_KEYS.forEach(k => initial[k] = 0);
  return {
    initial,
    entries: [],
    transfers: [],
    future: [],
    investmentProducts: [],
    annualBudget: null,
    savingsSubs: [],
    recurring: [],
    customCategories: { receita:[], despesa:[], futuras:[] },
    customCategoryType: {},
    customCategoryGroup: {},
    trips: [],
    bizTrips: {},
    receivableStatus: {
      afonso: { fixas: {month:null, amount:0, paid:true, lastConfirmed:null, skippedMonth:null, lastSkippedMonth:null, advancedToMonth:null}, variaveis: {month:null, amount:0, paid:true, lastConfirmed:null, skippedMonth:null, lastSkippedMonth:null, advancedToMonth:null} },
      leonor: { fixas: {month:null, amount:0, paid:true, lastConfirmed:null, skippedMonth:null, lastSkippedMonth:null, advancedToMonth:null}, variaveis: {month:null, amount:0, paid:true, lastConfirmed:null, skippedMonth:null, lastSkippedMonth:null, advancedToMonth:null} }
    },
    receivableCycles: { afonso: emptyReceivableRecord(), leonor: emptyReceivableRecord() },
    savingsCongrats: { afonso:{}, leonor:{} },
    salaryChoice: { afonso:{}, leonor:{} },
    gainLossHistory: [],
    solar: { custoInstalacao: 0, dataInstalacao: '', registos: [], producao: {}, sistema: null },
    leonorMensal: [],
    cgd: {
      items: [
        { id: 'cgd-renda', name: 'Renda / Prestação', amount: 1132.67 },
        { id: 'cgd-1', name: 'Gasolina', amount: 50 },
        { id: 'cgd-2', name: 'Manutenção de conta', amount: 4.16 },
        { id: 'cgd-3', name: 'Quotas Sporting', amount: 14 }
      ],
      month: null,
      salaryAmount: 0,
      templateId: null,
      checked: {},
      transferred: false,
      phased: false,
      phase2: null,
      previousSnapshot: null
    },
    mortgage: { principalInicial: 0, dataInicio: '', rate: 0, installment: 0, baseAfonso: 0, baseLeonor: 0, pctPoupanca: 70, pctProdutos: 10, pctAmortizacao: 20, pctAnnualBonus: 0, idadeAfonso: 0, idadeLeonor: 0, startMonth: '2027-01', payer: 'afonso', houseValue: 0 },
    settings: { personalBudget: { afonso:0, leonor:0 }, ownerNames: { afonso:'', leonor:'' }, projectionFolgaPct: 10, returnRates: { poupanca:1, investimento:5 }, irsJovemStartYear: { afonso: null, leonor: null }, desiredMonthlySavings: { afonso: null, leonor: null }, lastIncomeConfirmedDate: { afonso: {}, leonor: {} }, blurValues: false, fundoOverrides: {}, fundoHidden: [], fundoCustom: [] }
  };
}

function loadFromParsed(parsed){
  const merged = Object.assign(defaultState(), parsed);
  merged.initial = Object.assign(defaultState().initial, parsed.initial||{});
  merged.settings = Object.assign(defaultState().settings, parsed.settings||{});
  merged.settings.personalBudget = Object.assign({afonso:0,leonor:0}, (parsed.settings||{}).personalBudget||{});
  merged.settings.ownerNames = Object.assign({afonso:'',leonor:''}, (parsed.settings||{}).ownerNames||{});
  merged.settings.projectionFolgaPct = (parsed.settings && parsed.settings.projectionFolgaPct != null) ? parsed.settings.projectionFolgaPct : 10;
  merged.settings.fundoOverrides = Object.assign({}, (parsed.settings||{}).fundoOverrides||{});
  merged.settings.fundoHidden = Array.isArray((parsed.settings||{}).fundoHidden) ? parsed.settings.fundoHidden.slice() : [];
  merged.settings.fundoCustom = Array.isArray((parsed.settings||{}).fundoCustom) ? parsed.settings.fundoCustom.slice() : [];
  merged.settings.returnRates = Object.assign({poupanca:1, investimento:5}, (parsed.settings||{}).returnRates||{});
  merged.settings.irsJovemStartYear = Object.assign({afonso:null, leonor:null}, (parsed.settings||{}).irsJovemStartYear||{});
  merged.settings.projSavings = { afonso:Object.assign({normal:null,sub:null}, ((parsed.settings||{}).projSavings||{}).afonso||{}), leonor:Object.assign({normal:null,sub:null}, ((parsed.settings||{}).projSavings||{}).leonor||{}) };
  merged.settings.desiredMonthlySavings = Object.assign({afonso:null, leonor:null}, (parsed.settings||{}).desiredMonthlySavings||{});
  merged.settings.lastIncomeConfirmedDate = {
    afonso: Object.assign({}, ((parsed.settings||{}).lastIncomeConfirmedDate||{}).afonso||{}),
    leonor: Object.assign({}, ((parsed.settings||{}).lastIncomeConfirmedDate||{}).leonor||{})
  };
  // Correção única (não repete em cada load): antes de "Já recebi: Salário" alinhar todas as
  // categorias do Afonso ao clicar, podes já ter confirmado o Salário sem isso acontecer — o que
  // deixava o "início do ciclo" preso a uma confirmação mais antiga (ex: Ajuda), mesmo já teres
  // recebido e transferido o salário depois. Isto alinha as datas UMA vez, sem criares nenhum
  // lançamento novo nem mexeres em saldos — só corrige o ponto de partida do cálculo do ciclo.
  if(!parsed.settings || !parsed.settings.cycleSyncMigrated){
    const afonsoDates = merged.settings.lastIncomeConfirmedDate.afonso;
    if(afonsoDates['Salário']){
      Object.keys(afonsoDates).forEach(cat=>{
        if(afonsoDates[cat] < afonsoDates['Salário']) afonsoDates[cat] = afonsoDates['Salário'];
      });
    }
    merged.settings.cycleSyncMigrated = true;
  } else {
    merged.settings.cycleSyncMigrated = true;
  }
  // Correção única: exclui do orçamento pessoal a despesa "acerto de contas ferias" (25/08,
  // 1032,61€) — é uma reconciliação pontual, não um gasto pessoal normal. Usa o mesmo campo do
  // checkbox "Não contar para o orçamento pessoal", diretamente na entrada — por isso fica
  // excluída permanentemente (em qualquer ciclo, agora e no futuro), sem repetir isto.
  if(!parsed.settings || !parsed.settings.acertoFeriasBudgetFixed){
    const alvo = (merged.entries||[]).find(e =>
      e.type === 'despesa' && e.date === '2026-08-25' && e.desc === 'acerto de contas ferias' && Math.abs((e.amount||0) - 1032.61) < 0.01
    );
    if(alvo) alvo.excludeFromBudget = true;
    merged.settings.acertoFeriasBudgetFixed = true;
  } else {
    merged.settings.acertoFeriasBudgetFixed = true;
  }
  merged.gainLossHistory = Array.isArray(parsed.gainLossHistory) ? parsed.gainLossHistory : [];
  merged.solar = Object.assign({ custoInstalacao: 0, dataInstalacao: '', registos: [] }, parsed.solar||{});
  merged.solar.registos = Array.isArray(merged.solar.registos) ? merged.solar.registos : [];
  if(!merged.solar.producao || typeof merged.solar.producao!=='object') merged.solar.producao = {};
  if(!Array.isArray(merged.leonorMensal)) merged.leonorMensal = [];
  const defaultCgd = defaultState().cgd;
  merged.cgd = Object.assign({}, defaultCgd, parsed.cgd||{});
  merged.cgd.items = Array.isArray(merged.cgd.items) && merged.cgd.items.length ? merged.cgd.items : defaultCgd.items;
  merged.cgd.checked = Object.assign({}, merged.cgd.checked||{});
  const cgdNames = {'cgd-1':'Gasolina','cgd-2':'Manutenção de conta','cgd-3':'Quotas Sporting'};
  merged.cgd.items.forEach(it=>{
    if(cgdNames[it.id] && (/^Débito \d$/.test(it.name) || it.name==='Gastos para manutenção de conta' || it.name==='Manutenção de conta' || it.name==='Quotas Sporting')) it.name = cgdNames[it.id];
  });
  merged.investmentProducts = merged.investmentProducts || [];
  merged.savingsSubs = Array.isArray(parsed.savingsSubs) ? parsed.savingsSubs : [];
  merged.annualBudget = parsed.annualBudget || null;
  merged.customCategories = Object.assign({receita:[],despesa:[],futuras:[]}, parsed.customCategories||{});
  merged.customCategoryType = Object.assign({}, parsed.customCategoryType||{});
  merged.customCategoryGroup = Object.assign({}, parsed.customCategoryGroup||{});
  merged.trips = Array.isArray(parsed.trips) ? parsed.trips : [];
  merged.bizTrips = (parsed.bizTrips && typeof parsed.bizTrips === 'object' && !Array.isArray(parsed.bizTrips)) ? parsed.bizTrips : {};
  const defaultBucket = () => ({month:null, amount:0, paid:true, lastConfirmed:null, skippedMonth:null, lastSkippedMonth:null, advancedToMonth:null});
  merged.receivableStatus = { afonso: { fixas: defaultBucket(), variaveis: defaultBucket() }, leonor: { fixas: defaultBucket(), variaveis: defaultBucket() } };
  OWNERS.forEach(o=>{
    const old = (parsed.receivableStatus||{})[o];
    if(old && old.fixas && old.variaveis){
      merged.receivableStatus[o].fixas = Object.assign(defaultBucket(), old.fixas);
      merged.receivableStatus[o].variaveis = Object.assign(defaultBucket(), old.variaveis);
    } else if(old && old.renda && old.contas){
      // formato anterior (Renda / Contas) — a parte de Renda vai para "fixas", Contas para "variaveis"
      merged.receivableStatus[o].fixas = Object.assign(defaultBucket(), old.renda);
      merged.receivableStatus[o].variaveis = Object.assign(defaultBucket(), old.contas);
    } else if(old && old.month !== undefined){
      merged.receivableStatus[o].variaveis = Object.assign(defaultBucket(), old);
    }
  });
  if(parsed.receivableCycles && (parsed.receivableCycles.afonso || parsed.receivableCycles.leonor)){
    merged.receivableCycles = {
      afonso: Object.assign(emptyReceivableRecord(), parsed.receivableCycles.afonso||{}),
      leonor: Object.assign(emptyReceivableRecord(), parsed.receivableCycles.leonor||{})
    };
    OWNERS.forEach(o=>{
      const r = merged.receivableCycles[o];
      r.includedEntryIds = Array.isArray(r.includedEntryIds) ? r.includedEntryIds : [];
      if(r.current){
        r.current.items = Array.isArray(r.current.items) ? r.current.items : [];
        r.current.months = Array.isArray(r.current.months) ? r.current.months : [];
      }
    });
  } else {
    migrateReceivableCycles(merged);
  }
  merged.savingsCongrats = Object.assign({afonso:{},leonor:{}}, parsed.savingsCongrats||{});
  merged.savingsCongrats.afonso = merged.savingsCongrats.afonso || {};
  merged.savingsCongrats.leonor = merged.savingsCongrats.leonor || {};
  merged.salaryChoice = Object.assign({afonso:{},leonor:{}}, parsed.salaryChoice||{});
  merged.salaryChoice.afonso = merged.salaryChoice.afonso || {};
  merged.salaryChoice.leonor = merged.salaryChoice.leonor || {};
  merged.mortgage = Object.assign({ principalInicial:0, dataInicio:'', rate:0, installment:0, baseAfonso:0, baseLeonor:0, pctPoupanca:70, pctProdutos:10, pctAmortizacao:20, pctAnnualBonus:0, idadeAfonso:0, idadeLeonor:0, startMonth:'2027-01', payer:'afonso', houseValue:0 }, parsed.mortgage||{});
  // Limpa valores inválidos de dataInicio (ex: "dezembro" em vez de "2026-12") — podem ter
  // entrado via Safari, que não suporta <input type="month"> e deixava escrever texto livre.
  if(!/^\d{4}-\d{2}$/.test(merged.mortgage.dataInicio || '')){
    merged.mortgage.dataInicio = '';
  }
  if(parsed.mortgage && parsed.mortgage.principal != null && !merged.mortgage.principalInicial){
    merged.mortgage.principalInicial = parsed.mortgage.principal; // backward compatibility with the old manual-entry field
  }
  // Migração: a base mensal costumava vir sempre das recorrências de transferência — agora é um
  // valor editável diretamente na tab. Só na primeira vez (sem baseAfonso/baseLeonor guardado),
  // herdamos o que já estava automatizado, para não perderes o número que já tinhas.
  if(parsed.mortgage && parsed.mortgage.baseAfonso == null && parsed.mortgage.baseLeonor == null){
    const legacyBase = owner => (merged.recurring||[])
      .filter(t => t.active && t.kind === 'transferencia' && t.owner === owner)
      .reduce((s,t)=> s + (Number(t.amount)||0), 0);
    merged.mortgage.baseAfonso = legacyBase('afonso');
    merged.mortgage.baseLeonor = legacyBase('leonor');
  }
  // Migração do antigo modelo em cascata (Poupança vs Investido, depois Produtos vs Amortização)
  // para o novo modelo direto (as 3 fatias somam 100% do total, sem passo intermédio).
  if(parsed.mortgage && parsed.mortgage.pctAmortizacao === 60 && parsed.mortgage.pctPoupanca != null && parsed.mortgage.pctProdutos != null && parsed.mortgage.pctPoupanca + parsed.mortgage.pctProdutos !== 100){
    const oldPoup = Number(parsed.mortgage.pctPoupanca)||0;
    const oldProdutosOfInvestido = Number(parsed.mortgage.pctProdutos)||0;
    const investidoPct = 100 - oldPoup;
    merged.mortgage.pctPoupanca = oldPoup;
    merged.mortgage.pctProdutos = investidoPct * (oldProdutosOfInvestido/100);
    merged.mortgage.pctAmortizacao = investidoPct * (1 - oldProdutosOfInvestido/100);
  }
  merged.recurring = (merged.recurring||[]).map(t => ({ overrides:{}, skippedMonths:[], forNextMonth:false, ...t }));
  merged.transfers = (merged.transfers||[]).filter(t => !t.reimbursementForEntryId);
  return merged;
}

function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return defaultState();
    return loadFromParsed(JSON.parse(raw));
  }catch(e){
    console.error('Falha ao carregar dados, a iniciar do zero.', e);
    return defaultState();
  }
}

let usingLocalOnlyMode = false;
function saveState(){
  // O JSON.parse(JSON.stringify(...)) tira os valores "undefined" que o Firestore não aceita —
  // a app usa "undefined" em muitos campos opcionais (ex: banco, payer), e isto limpa isso sem
  // precisares de mudar nada no resto do código.
  let json; // convertido uma só vez e reutilizado para a cópia local e para a nuvem
  try{ json = JSON.stringify(state); localStorage.setItem(STORAGE_KEY, json); }catch(e){ /* só uma cópia local, não é crítico se falhar */ }
  if(usingLocalOnlyMode) return; // modo sem login — só localStorage, nunca fala com a nuvem
  if(!window.firebaseBridge){ return; } // ainda a carregar; a próxima gravação recupera isto
  const clean = JSON.parse(json !== undefined ? json : JSON.stringify(state));
  window.firebaseBridge.saveData(clean).catch(function(e){
    console.error('Falha ao guardar na nuvem.', e);
    showToast('Aviso: não foi possível guardar na nuvem agora. Confirma a tua ligação à internet.');
  });
}

function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function todayISO(){
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
// Última data usada ao criar qualquer registo, guardada só nesta sessão (sessionStorage).
let _lastDateMem = '';
function lastDateISO(max){
  let v=''; try{ v = sessionStorage.getItem('perfin_last_date') || ''; }catch(e){ v=''; }
  if(!v) v=_lastDateMem;
  if(/^\d{4}-\d{2}-\d{2}$/.test(v) && (!max || v<=max)) return v;
  return todayISO();
}
function rememberDate(iso){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||'')) return;
  _lastDateMem = iso; try{ sessionStorage.setItem('perfin_last_date', iso); }catch(e){}
  ['x-data','trip-inicio','trip-fim'].forEach(id=>{ const el=document.getElementById(id); if(el) el.value=iso; });
}

function monthKey(d){ return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0'); }
function monthLabel(key){ const [y,m] = key.split('-'); return monthNamesShort[parseInt(m,10)-1] + ' ' + y; }

function enumerateMonths(fromKey, toKey){
  const [fy,fm] = fromKey.split('-').map(Number);
  const [ty,tm] = toKey.split('-').map(Number);
  const out = [];
  let y = fy, m = fm;
  while(y < ty || (y===ty && m<=tm)){ out.push(y+'-'+String(m).padStart(2,'0')); m++; if(m>12){ m=1; y++; } }
  return out;
}
function addMonths(key, n){
  let [y,m] = key.split('-').map(Number);
  m += n;
  while(m>12){ m-=12; y++; }
  while(m<1){ m+=12; y--; }
  return y+'-'+String(m).padStart(2,'0');
}
function addDays(dateStr, n){
  const d = new Date(dateStr+'T00:00:00');
  d.setDate(d.getDate()+n);
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function splitShares(amount, splitType, splitPercentAfonso){
  const amt = Number(amount)||0;
  if(splitType === 'percentagem'){
    const pa = Math.min(100, Math.max(0, Number(splitPercentAfonso)));
    return { afonso: amt*pa/100, leonor: amt*(100-pa)/100 };
  }
  return { afonso: amt/2, leonor: amt/2 };
}
function otherOwnerOf(owner){ return owner === 'afonso' ? 'leonor' : 'afonso'; }
// Água e Luz já não têm desfasamento — contam no próprio mês, tal como Renda/Internet.
const RECEIVABLE_GROUPS = {
  fixas: { label: 'Renda + Internet' },
  variaveis: { label: 'Água + Luz' },
  seguros: { label: 'Seguros' }
};
// Cada categoria de fatura conjunta pertence a um grupo do cartão "A receber". A Renda (que vem do
// painel da CGD, não de lançamentos) também pertence ao grupo "fixas".
const CYCLE_CATEGORY_GROUP = { 'Internet':'fixas', 'Água':'variaveis', 'Luz':'variaveis', 'Seguro Casa':'seguros', 'Seguro Carro':'seguros' };

// A fatia da Renda que a Leonor deve vem diretamente do valor que tens no painel CGD ("Renda /
// Prestação"), menos 400€ de Ajuda, vezes a percentagem dela (34%).
function computeRendaCgdShare(S){
  S = S || state;
  const item = ((S.cgd||{}).items||[]).find(i => i.id === 'cgd-renda');
  const rendaVal = item ? Number(item.amount)||0 : 0;
  const base = Math.max(0, rendaVal - 400);
  return splitShares(base, 'percentagem', 66).leonor;
}

/* ---- Ciclos do cartão "A receber" ----
   Cada vez que clicas "Já recebi: Salário" começa um ciclo novo e a app calcula UMA vez o que a outra
   pessoa te deve (Renda + faturas lançadas desde o clique anterior). Os valores ficam fixos até ao
   clique seguinte; o que lanças entretanto espera pelo próximo ciclo. */
function emptyReceivableRecord(){ return { current:null, includedEntryIds:[] }; }

// Faturas conjuntas pagas por `owner` (a outra pessoa deve a fatia dela) lançadas na janela
// [sinceDate, untilDate]. Só a mais recente de cada categoria é cobrada ("só a do ciclo
// respetivo"), mas TODAS as da janela ficam marcadas como já incluídas, para nunca reaparecerem.
function collectCycleBills(S, owner, sinceDate, untilDate, excludeIds){
  const other = otherOwnerOf(owner);
  const inWindow = (S.entries||[]).filter(e =>
    e.type === 'despesa' && e.owner === 'conjunto' && e.payer === owner &&
    CYCLE_CATEGORY_GROUP[e.category] && e.date >= sinceDate && e.date <= untilDate && !excludeIds.has(e.id)
  );
  const latestByCat = {};
  inWindow.forEach(e=>{
    const cur = latestByCat[e.category];
    if(!cur || e.date >= cur.date) latestByCat[e.category] = e;
  });
  const items = Object.values(latestByCat).map(e => ({
    kind:'bill', entryId:e.id, category:e.category, group:CYCLE_CATEGORY_GROUP[e.category], date:e.date,
    amount: splitShares(e.amount, e.splitType, e.splitPercentAfonso)[other]
  }));
  return { items, windowIds: inWindow.map(e => e.id) };
}
function buildCycle(S, owner, startDate, sinceDate){
  const rec = S.receivableCycles[owner];
  const exclude = new Set(rec.includedEntryIds || []);
  const bills = collectCycleBills(S, owner, sinceDate, startDate, exclude);
  // O ciclo tem o nome do mês seguinte ao do clique (o salário do dia 25 financia o mês seguinte).
  const month = addMonths(startDate.slice(0,7), 1);
  const items = [];
  // A Renda sai do painel da CGD, que é só do Afonso — por isso só entra no cartão dele.
  if(owner === 'afonso'){
    const r = computeRendaCgdShare(S);
    if(r > 0.005) items.push({ kind:'renda', category:'Renda', group:'fixas', month, amount:r });
  }
  bills.items.forEach(b => items.push(b));
  // Despesas conjuntas que a outra pessoa pagou por ti abatem ao que ela te deve.
  const off = collectCycleBills(S, otherOwnerOf(owner), sinceDate, startDate, exclude);
  off.items.forEach(b => items.push(Object.assign({}, b, { amount:-b.amount, offset:true })));
  return { cycle:{ id:uid(), startDate, months:[month], items, paid:false, paidEntryId:null, paidDate:null, paidSoFar:0, payments:[] }, windowIds:bills.windowIds.concat(off.windowIds) };
}
function cycleGroupTotal(cycle, group){
  if(!cycle) return 0;
  const raw = g => cycle.items.filter(i => i.group === g).reduce((s,i)=> s + i.amount, 0);
  const paid = cycle.paidSoFar || 0;
  const f = raw('fixas');
  if(group === 'fixas') return f - Math.min(paid, Math.max(f,0));
  const v = raw('variaveis'), rest1 = Math.max(0, paid - Math.max(f,0));
  if(group === 'variaveis') return v - (raw('seguros') ? Math.min(rest1, Math.max(v,0)) : rest1);
  return raw('seguros') - Math.max(0, rest1 - Math.max(v,0));
}
function cycleTotal(cycle){
  return cycle ? cycle.items.reduce((s,i)=> s + i.amount, 0) - (cycle.paidSoFar || 0) : 0;
}
function cycleMonthsLabel(cycle){
  const ms = cycle.months;
  if(ms.length === 1) return monthLabel(ms[0]);
  const years = new Set(ms.map(m => m.slice(0,4)));
  if(years.size === 1){
    const names = ms.map(m => monthNamesShort[parseInt(m.slice(5),10)-1]);
    return names.slice(0,-1).join(', ') + ' e ' + names[names.length-1] + ' ' + ms[0].slice(0,4);
  }
  const parts = ms.map(m => monthLabel(m));
  return parts.slice(0,-1).join(', ') + ' e ' + parts[parts.length-1];
}
// O que a outra pessoa te deve neste grupo, agora (0 se não há ciclo ou se já pagou).
function receivableOwed(owner, group){
  const cycle = state.receivableCycles[owner].current;
  const fixed = (cycle && !cycle.paid) ? cycleGroupTotal(cycle, group) : 0;
  // + o que se está a acumular para o próximo ciclo (atualiza sempre que lanças faturas conjuntas).
  return fixed + receivableLiveItems(owner).filter(i => i.group === group).reduce((t,i)=> t + i.amount, 0);
}
// O que o próximo clique em "Já recebi" iria cobrar agora, com as mesmas regras do ciclo: só a fatura
// mais recente de cada categoria, só o que ainda não foi incluído, e a Renda (só no cartão do Afonso),
// sem repetir uma Renda do mesmo mês que o ciclo por pagar já traz.
function receivableLiveItems(owner){
  const rec = state.receivableCycles[owner];
  const prev = rec.current;
  const since = (prev && prev.startDate) || '2000-01-01';
  const exclude = new Set(rec.includedEntryIds || []);
  const items = collectCycleBills(state, owner, since, todayISO(), exclude).items.slice();
  collectCycleBills(state, otherOwnerOf(owner), since, todayISO(), exclude).items
    .forEach(b => items.push(Object.assign({}, b, { amount:-b.amount, offset:true })));
  if(owner === 'afonso'){
    const r = computeRendaCgdShare(state);
    const month = addMonths(todayISO().slice(0,7), 1);
    const dup = prev && !prev.paid && (prev.months || []).includes(month);
    if(r > 0.005 && !dup) items.unshift({ kind:'renda', category:'Renda', group:'fixas', month, amount:r });
  }
  return items;
}
// Se ainda há valores do ciclo anterior por receber, a app tem de perguntar o que fazer a eles.
function receivableNeedsDecision(owner){
  return false; // tudo o que não foi pago acumula no mesmo saldo
  const cur = state.receivableCycles[owner].current;
  return !!(cur && !cur.paid && cycleTotal(cur) > 0.005);
}
// mode: 'replace' (descarta o que ficou por receber) ou 'merge' (soma ao ciclo novo).
function startReceivableCycle(owner, startDate, prevClickDate, mode){
  const rec = state.receivableCycles[owner];
  const prev = rec.current;
  const sinceDate = (prev && prev.startDate) || prevClickDate || '2000-01-01';
  const built = buildCycle(state, owner, startDate, sinceDate);
  const cycle = built.cycle;
  if(prev && !prev.paid && (prev.items.length || prev.paidSoFar)){
    cycle.paidSoFar = prev.paidSoFar || 0; cycle.payments = (prev.payments || []).slice();
    // Um clique repetido no mesmo mês não pode cobrar a mesma Renda duas vezes.
    const newItems = cycle.items.filter(i => !(i.kind === 'renda' && prev.months.includes(i.month)));
    cycle.items = prev.items.concat(newItems);
    cycle.months = prev.months.concat(cycle.months.filter(m => !prev.months.includes(m)));
  }
  const ids = new Set(rec.includedEntryIds || []);
  built.windowIds.forEach(id => ids.add(id));
  rec.includedEntryIds = Array.from(ids);
  rec.current = cycle;
}
// "Sim": uma só receita com o total, na conta à ordem de quem recebe.
function confirmReceivablePaid(owner, amountPaid){
  const cycle = state.receivableCycles[owner].current;
  if(!cycle || cycle.paid) return null;
  const other = otherOwnerOf(owner);
  const remaining = cycleTotal(cycle);
  if(remaining <= 0.005) return null;
  const total = (amountPaid > 0.004) ? amountPaid : remaining;
  const partial = false; // o valor indicado é sempre o valor final: nada fica por receber
  const parts = [];
  if(cycleGroupTotal(cycle,'fixas') > 0.005) parts.push(RECEIVABLE_GROUPS.fixas.label);
  if(cycleGroupTotal(cycle,'variaveis') > 0.005) parts.push(RECEIVABLE_GROUPS.variaveis.label);
  if(cycleGroupTotal(cycle,'seguros') > 0.005) parts.push(RECEIVABLE_GROUPS.seguros.label);
  const entry = {
    id: uid(), type: 'receita', date: todayISO(), owner,
    category: 'Outro', amount: total,
    desc: `Reembolso de ${OWNER_LABEL[other]}${partial ? ' (parcial)' : ''} — ${parts.join(' + ')} (${cycleMonthsLabel(cycle)})`,
    essential: false, autoReembolso: true, reembolsoFrom: other,
    reembolsoMonth: cycle.months[cycle.months.length-1], reembolsoCycleId: cycle.id, immediate: true
  };
  state.entries.push(entry);
  cycle.paidSoFar = (cycle.paidSoFar || 0) + remaining; // liquida o ciclo todo, seja qual for o valor recebido
  cycle.payments = (cycle.payments || []).concat([{ id:entry.id, amount:remaining }]);
  if(!partial){ cycle.paid = true; cycle.paidEntryId = entry.id; cycle.paidDate = entry.date; }
  return entry;
}
function undoReceivablePaid(owner){
  const cycle = state.receivableCycles[owner].current;
  if(!cycle) return;
  const last = (cycle.payments || []).pop();
  const id = (last && last.id) || cycle.paidEntryId;
  if(id) state.entries = state.entries.filter(e => e.id !== id);
  if(last) cycle.paidSoFar = Math.max(0, (cycle.paidSoFar || 0) - last.amount);
  cycle.paid = false; cycle.paidEntryId = null; cycle.paidDate = null;
}
// Dados antigos (sem ciclos): reconstrói o ciclo atual de cada pessoa a partir do último "Já recebi:
// Salário" e do que já foi cobrado no sistema antigo. Só corre quando não há ciclos guardados.
function migrateReceivableCycles(merged){
  merged.receivableCycles = { afonso: emptyReceivableRecord(), leonor: emptyReceivableRecord() };
  OWNERS.forEach(owner=>{
    const confirmed = ((merged.settings||{}).lastIncomeConfirmedDate||{})[owner] || {};
    const startDate = confirmed['Salário'];
    if(!startDate) return;
    const salaryDates = Array.from(new Set((merged.entries||[])
      .filter(e => e.type === 'receita' && e.owner === owner && e.category === 'Salário' && !e.salaryPhase2 && e.date < startDate)
      .map(e => e.date))).sort();
    const prevStart = salaryDates.length ? salaryDates[salaryDates.length-1] : '2000-01-01';
    const legacy = (merged.receivableStatus||{})[owner] || {};
    const coveredThrough = {};
    ['fixas','variaveis'].forEach(g=>{
      const lc = legacy[g] && legacy[g].lastConfirmed;
      coveredThrough[g] = (lc && lc.date) ? lc.date : null;
    });
    const built = buildCycle(merged, owner, startDate, prevStart);
    const kept = built.cycle.items.filter(it=>{
      const cov = coveredThrough[it.group];
      if(!cov) return true;
      if(it.kind === 'renda') return !(cov >= startDate);
      return !(it.date <= cov);
    });
    const allCovered = built.cycle.items.length > 0 && kept.length === 0;
    built.cycle.items = kept;
    built.cycle.paid = allCovered;
    merged.receivableCycles[owner].current = built.cycle;
    merged.receivableCycles[owner].includedEntryIds = built.windowIds.slice();
  });
}
function isDoubleSalaryMonth(m){
  const mm = m.split('-')[1];
  return mm === '06' || mm === '11';
}
function templateAmountForMonth(tpl, m, _depth){
  _depth = _depth || 0;
  if(tpl.overrides && tpl.overrides[m] !== undefined) return Number(tpl.overrides[m])||0;
  let amt = Number(tpl.amount)||0;
  if(isDoubleSalaryMonth(m) && (tpl.kind === 'transferencia' || (tpl.kind === 'receita' && tpl.category === 'Salário'))) amt *= 2;
  if(tpl.offsetTemplateId && _depth < 5){
    const offsetTpl = state.recurring.find(t => t.id === tpl.offsetTemplateId && t.id !== tpl.id);
    if(offsetTpl && offsetTpl.active){
      amt -= templateAmountForMonth(offsetTpl, m, _depth+1);
    }
  }
  return Math.max(0, amt);
}

/* ======================= RECURRING GENERATION ======================= */
function ensureRecurringGenerated(){
  const nowKey = monthKey(new Date());
  let changed = false;
  state.recurring.forEach(tpl=>{
    if(!tpl.active || !tpl.startMonth) return;
    const months = enumerateMonths(tpl.startMonth, nowKey);
    months.forEach(m=>{
      const targetMonth = tpl.forNextMonth ? addMonths(m, 1) : m;
      if(tpl.skippedMonths && tpl.skippedMonths.includes(targetMonth)) return;
      const amt = templateAmountForMonth(tpl, m);
      if(tpl.kind === 'transferencia'){
        const exists = state.transfers.some(t => t.templateId===tpl.id && t.date.slice(0,7)===targetMonth);
        if(!exists){
          const newTransfer = { id: uid(), date: targetMonth+'-01', fromOwner: tpl.owner, fromType:'corrente', toOwner: tpl.owner, toType: tpl.paraTipo || 'poupanca', amount: amt, desc: tpl.name, templateId: tpl.id };
          state.transfers.push(newTransfer);
          changed = true;
          if(targetMonth === nowKey) checkSavingsCongrats(newTransfer);
        }
      } else {
        const existing = state.entries.find(e => e.templateId===tpl.id && e.date.slice(0,7)===targetMonth);
        if(!existing){
          const newEntry = { id: uid(), type: tpl.kind, date: targetMonth+'-01', owner: tpl.owner, category: tpl.category, amount: amt, desc: tpl.name, essential: !!tpl.essential, splitType: tpl.splitType, splitPercentAfonso: tpl.splitPercentAfonso, payer: tpl.payer, banco: tpl.banco, templateId: tpl.id, generated:true };
          state.entries.push(newEntry);
          changed = true;
        } else if(targetMonth === nowKey && !existing.manuallyEdited){
          // The current month is still "in progress" — keep it in sync with the live recurring
          // settings (abate, split, essencial, banco...), so it never goes stale like past months.
          // Skipped entirely if the person manually edited this specific entry — their edit wins.
          const fieldsMatch = existing.amount === amt && existing.essential === !!tpl.essential
            && existing.splitType === tpl.splitType && existing.splitPercentAfonso === tpl.splitPercentAfonso
            && existing.payer === tpl.payer && existing.banco === tpl.banco;
          if(!fieldsMatch){
            existing.amount = amt;
            existing.essential = !!tpl.essential;
            existing.splitType = tpl.splitType;
            existing.splitPercentAfonso = tpl.splitPercentAfonso;
            existing.payer = tpl.payer;
            existing.banco = tpl.banco;
            changed = true;
          }
        }
      }
    });
  });
  if(changed) saveState();
}

/* ======================= CORE CALCULATIONS ======================= */
let _cache = {};
function computeBalancesTimeline(){
  if(_cache.balancesTimeline) return _cache.balancesTimeline;
  const nowKey = monthKey(new Date());
  const allDates = [ ...state.entries.map(e=>e.date), ...state.transfers.map(t=>t.date) ];
  let bal = {}; ALL_ACCOUNT_KEYS.forEach(k => bal[k] = Number(state.initial[k])||0);

  if(allDates.length === 0){ const snap = {...bal}; snap.month = nowKey; _cache.balancesTimeline = [snap]; return _cache.balancesTimeline; }

  const firstMonth = allDates.reduce((a,b)=> a<b?a:b).slice(0,7);
  const months = enumerateMonths(firstMonth, nowKey);

  const byMonth = {};
  state.entries.forEach(e=>{
    // Todas as receitas contam já no mês em que são registadas — sem desfasamento.
    const m = e.date.slice(0,7);
    (byMonth[m] ||= { entries:[], transfers:[] }).entries.push(e);
  });
  state.transfers.forEach(t=>{ const m = t.date.slice(0,7); (byMonth[m] ||= { entries:[], transfers:[] }).transfers.push(t); });

  const timeline = [];
  months.forEach(m=>{
    const bucket = byMonth[m];
    if(bucket){
      bucket.entries.forEach(e=>{
        const amt = Number(e.amount)||0;
        if(e.type === 'receita'){
          if(OWNERS.includes(e.owner)) bal[accKey(e.owner,'corrente')] += amt;
        } else {
          if(OWNERS.includes(e.owner)) bal[accKey(e.owner,'corrente')] -= amt;
          else if(e.owner === 'conjunto'){
            if(e.payer){
              bal[accKey(e.payer,'corrente')] -= amt;
            } else {
              const shares = splitShares(amt, e.splitType, e.splitPercentAfonso);
              bal[accKey('afonso','corrente')] -= shares.afonso;
              bal[accKey('leonor','corrente')] -= shares.leonor;
            }
          }
        }
      });
      bucket.transfers.forEach(t=>{
        const amt = Number(t.amount)||0;
        bal[accKey(t.fromOwner, t.fromType)] -= amt;
        bal[accKey(t.toOwner, t.toType)] += amt;
      });
    }
    const snap = {...bal}; snap.month = m;
    timeline.push(snap);
  });
  _cache.balancesTimeline = timeline;
  return timeline;
}

// Saldo de todas as contas numa DATA EXATA (não por mês) — usado só para a tabela de projeções
// por ciclo de pagamento (ver computeAfonsoPayCycles). Não mexe em computeBalancesTimeline nem
// em mais nada da app — o resto continua a usar meses de calendário normalmente.
function computeBalancesAtDate(dateCutoff){
  let bal = {}; ALL_ACCOUNT_KEYS.forEach(k => bal[k] = Number(state.initial[k])||0);
  state.entries.forEach(e=>{
    if(e.date > dateCutoff) return;
    const amt = Number(e.amount)||0;
    if(e.type === 'receita'){
      if(OWNERS.includes(e.owner)) bal[accKey(e.owner,'corrente')] += amt;
    } else {
      if(OWNERS.includes(e.owner)) bal[accKey(e.owner,'corrente')] -= amt;
      else if(e.owner === 'conjunto'){
        if(e.payer){
          bal[accKey(e.payer,'corrente')] -= amt;
        } else {
          const shares = splitShares(amt, e.splitType, e.splitPercentAfonso);
          bal[accKey('afonso','corrente')] -= shares.afonso;
          bal[accKey('leonor','corrente')] -= shares.leonor;
        }
      }
    }
  });
  state.transfers.forEach(t=>{
    if(t.date > dateCutoff) return;
    const amt = Number(t.amount)||0;
    bal[accKey(t.fromOwner, t.fromType)] -= amt;
    bal[accKey(t.toOwner, t.toType)] += amt;
  });
  return bal;
}
// Deriva os ciclos de pagamento do Afonso a partir das datas em que confirmou "Já recebi" o
// Salário — cada uma dessas entradas marca o início de um novo ciclo. O ciclo tem o nome do mês
// SEGUINTE ao da confirmação (ex: salário confirmado a 25/08 financia "Setembro"). O último ciclo
// fica em aberto (isOngoing) até à próxima confirmação, e o fim é "hoje".
function cycleMode(){ return (state.settings && state.settings.cycleMode === 'month') ? 'month' : 'salary'; }
function monthStartISO(){ return monthKey(new Date()) + '-01'; }
function lastDayOfMonthISO(mk){ const d = new Date(Number(mk.slice(0,4)), Number(mk.slice(5,7)), 0); return mk + '-' + String(d.getDate()).padStart(2,'0'); }
function monthCycleStarts(){
  const today = todayISO(), nowK = monthKey(new Date());
  const dates = [...state.entries.map(e=>e.date), ...state.transfers.map(t=>t.date)].filter(d=>d && d<=today).sort();
  let k = (dates[0] || today).slice(0,7); const out = [];
  while(k <= nowK){ out.push(k + '-01'); k = addMonths(k, 1); }
  return out;
}
function computeAfonsoPayCycles(){
  if(cycleMode() === 'month'){
    const today = todayISO(), starts = monthCycleStarts();
    return starts.map((st,i)=>({ start: st, end: i < starts.length-1 ? lastDayOfMonthISO(st.slice(0,7)) : today, labelMonth: st.slice(0,7), isOngoing: i === starts.length-1 }));
  }
  const salaryDates = state.entries
    .filter(e => e.owner === 'afonso' && e.type === 'receita' && e.category === 'Salário' && !e.salaryPhase2)
    .map(e => e.date)
    .sort();
  if(salaryDates.length === 0) return [];
  const today = todayISO();
  const cycles = [];
  salaryDates.forEach((start, i)=>{
    const nextStart = salaryDates[i+1];
    const end = nextStart ? addDays(nextStart, -1) : today;
    const labelMonth = addMonths(start.slice(0,7), 1);
    cycles.push({ start, end, labelMonth, isOngoing: !nextStart });
  });
  return cycles;
}
// Saldos de hoje + produtos de investimento (menos depósitos a prazo, que já estão na poupança).
function projectionStart(){
  const b = Object.assign({}, currentBalances());
  // Investimentos de cada pessoa = o último valor registado em cada produto (valor real de hoje).
  // O dinheiro transferido para a conta Investimentos é esse mesmo dinheiro, por isso não se soma;
  // só sem produtos é que conta o saldo da conta.
  OWNERS.forEach(o=>{
    const ps = (state.investmentProducts||[]).filter(p=>p.type !== 'Depósito a prazo' && p.owner === o);
    if(ps.length) b[accKey(o,'investimento')] = ps.reduce((t,p)=>t+(Number(p.currentValue)||0),0);
  });
  // Conta à ordem e Poupança iguais ao Painel (inclui o dinheiro de cada um na Trade Republic e o registo mensal da Leonor).
  { const lb = liveBalances(); OWNERS.forEach(o=>{ b[accKey(o,'corrente')] = lb[accKey(o,'corrente')]; b[accKey(o,'poupanca')] = lb[accKey(o,'poupanca')]; }); }
  return b;
}
function currentBalances(){ const tl = computeBalancesTimeline(); return tl[tl.length-1]; }
function ownerTotal(bal, owner){ return ACCOUNT_TYPES.reduce((s,t)=> s + (Number(bal[accKey(owner,t)])||0), 0); }
function householdTotal(bal){ return ALL_ACCOUNT_KEYS.reduce((s,k)=> s + (Number(bal[k])||0), 0); }

function computeMonthlyAggregatesHousehold(){
  if(_cache.aggHousehold) return _cache.aggHousehold;
  const map = {};
  const ensureBucket = (m) => (map[m] ||= { income:0, expense:0, essentialExpense:0, personalSpend:0, byCategory:{} });

  // Lagged/dedup-sensitive categories: only one entry counts per owner per month.
  const laggedMonths = new Set();
  state.entries.forEach(e=>{
    if(e.type==='receita' && LAGGED_INCOME_CATEGORIES.has(e.category)) laggedMonths.add(e.date.slice(0,7));
  });
  laggedMonths.forEach(m=>{
    OWNERS.forEach(owner=>{
      LAGGED_INCOME_CATEGORIES.forEach(cat=>{
        const amt = resolveCategoryForOwnerMonth(owner, cat, m);
        if(amt > 0) ensureBucket(m).income += amt;
      });
    });
  });

  state.entries.forEach(e=>{
    if(e.type==='receita' && LAGGED_INCOME_CATEGORIES.has(e.category)) return; // handled above
    const m = e.date.slice(0,7);
    const bucket = ensureBucket(m);
    const amt = Number(e.amount)||0;
    if(e.type === 'receita'){ bucket.income += amt; }
    else{
      bucket.expense += amt;
      if(e.essential) bucket.essentialExpense += amt;
      if(isPersonalSpendCategory(e.category)) bucket.personalSpend += amt;
      bucket.byCategory[e.category] = (bucket.byCategory[e.category]||0) + amt;
    }
  });
  _cache.aggHousehold = map;
  return map;
}

function computeMonthlyAggregatesOwner(owner){
  if(_cache.aggOwner && _cache.aggOwner[owner]) return _cache.aggOwner[owner];
  const map = {};
  const ensureBucket = (m) => (map[m] ||= { income:0, expense:0, essentialExpense:0, personalSpend:0, byCategory:{} });

  const laggedMonths = new Set();
  state.entries.forEach(e=>{
    if(e.type==='receita' && e.owner===owner && LAGGED_INCOME_CATEGORIES.has(e.category)) laggedMonths.add(e.date.slice(0,7));
  });
  laggedMonths.forEach(m=>{
    LAGGED_INCOME_CATEGORIES.forEach(cat=>{
      const amt = resolveCategoryForOwnerMonth(owner, cat, m);
      if(amt > 0) ensureBucket(m).income += amt;
    });
  });

  state.entries.forEach(e=>{
    if(e.type==='receita' && e.owner===owner && LAGGED_INCOME_CATEGORIES.has(e.category)) return; // handled above
    const m = e.date.slice(0,7);
    const bucket = ensureBucket(m);
    const amt = Number(e.amount)||0;
    if(e.type === 'receita'){
      if(e.owner === owner) bucket.income += amt;
    } else {
      let share = 0;
      if(e.owner === owner) share = amt;
      else if(e.owner === 'conjunto') share = splitShares(amt, e.splitType, e.splitPercentAfonso)[owner];
      if(share > 0){
        bucket.expense += share;
        if(e.essential) bucket.essentialExpense += share;
        if(isPersonalSpendCategory(e.category)) bucket.personalSpend += share;
        bucket.byCategory[e.category] = (bucket.byCategory[e.category]||0) + share;
      }
    }
  });
  _cache.aggOwner = _cache.aggOwner || {};
  _cache.aggOwner[owner] = map;
  return map;
}
function getSortedMonthKeys(map){ return Object.keys(map).sort(); }
function computeCycleStart(owner){
  if(cycleMode() === 'month') return monthStartISO();
  // Usa a PRIMEIRA confirmação do mês (a mais antiga), não a mais recente — senão, confirmar
  // uma categoria mais tarde (ex: Ajuda no dia 27) empurrava o início do ciclo para a frente,
  // excluindo coisas que já tinham acontecido dentro do ciclo certo (ex: uma transferência do
  // dia 25, que devia contar porque o Salário já tinha sido confirmado no dia 24).
  const confirmed = Object.values(state.settings.lastIncomeConfirmedDate[owner] || {}).filter(Boolean);
  if(confirmed.length === 0) return null;
  return confirmed.sort()[0];
}
function renderMoneyFlowRing(owner){
  const container = document.getElementById(`${owner}-money-flow`);
  const incomeContainer = document.getElementById(`${owner}-income-donut`);
  if(!container || !incomeContainer) return;
  const f = computeMonthlyMoneyFlow(owner);
  // Donut da Receita mensal (Gastos fixos / Orçamento pessoal / Deves colocar), num cartão à
  // parte do anel de fluxo — a fatia do Orçamento pessoal traz também, num tom mais leve, o que
  // já foi gasto até agora desse orçamento (atualiza sozinho a cada render). Cada fatia liga-se
  // ao seu rótulo por uma linha (fora do anel), em vez de uma legenda à parte.
  const a = computeSavingsAdvice(owner);
  const mKeyNow = monthKey(new Date());
  const actualSpend = computeActualPersonalSpend(owner, mKeyNow);
  const recommended = Math.max(0, a.recommended);
  const incomeDonut = buildLeaderDonut([
    { label:'Gastos fixos', value: a.bills, color:'#e34948' },
    { label:'Orçamento pessoal', value: a.budget, color:'#eda100', spentValue: actualSpend, spentColor:'#f8dda0', sub:`gasto ${fmtMoney(actualSpend)}` },
    { label:'Poupar este mês', value: recommended, color:'#1baf7a', spentValue: a.actualSaved, spentColor:'#a8e6c9', allowOverflow:true, sub:`poupado ${fmtMoney(a.actualSaved)}` },
  ]);
  incomeContainer.innerHTML = incomeDonut;
  if(f.income <= 0.005){
    container.innerHTML = `<p class="helptext">Confirma a tua receita deste mês ("Já recebi") para veres esta repartição.</p>`;
    return;
  }
  const flowDonut = buildLeaderDonut([
    { label:'Despesas', value: f.expense, color:'var(--expense)' },
    { label:'Poupança', value: f.toPoupanca, color:'var(--savings)' },
    { label:'Investimentos', value: f.toInvestimento, color:'var(--invest)' },
    { label:'Ainda por alocar', value: f.restante, color:'var(--border)' },
  ]);
  container.innerHTML = flowDonut;
}
function renderGastoPessoalChart(){
  const owner = document.getElementById('gasto-pessoal-chart-owner').value;
  const nowKey = monthKey(new Date());
  const months = [];
  for(let i=11; i>=0; i--) months.push(addMonths(nowKey, -i));
  const points = months.map(mKey => ({ label: monthLabel(mKey).split(' ')[0], value: computeActualPersonalSpend(owner, mKey) }));
  const container = document.getElementById('gasto-pessoal-chart');
  drawHoverChart(container, { labels: months.map(m=>monthLabel(m)), series:[{ name:'Gasto pessoal', color: owner==='afonso' ? '#3d6f8e' : '#b0627f', values: points.map(p=>p.value), area:true, dots:true }] });
}
document.getElementById('gasto-pessoal-chart-owner').addEventListener('change', renderGastoPessoalChart);
function computeCycleExpense(owner, mKey){
  const isCurrentMonth = mKey === monthKey(new Date());
  const cycleStart = isCurrentMonth ? computeCycleStart(owner) : null;
  const today = todayISO();
  let total = 0;
  state.entries.forEach(e=>{
    if(e.type !== 'despesa') return;
    if(e.excludeFromBudget) return; // reconciliações pontuais (ex: acerto de contas) não contam como despesa real
    const inWindow = cycleStart ? (e.date >= cycleStart && e.date <= today) : (e.date.slice(0,7) === mKey);
    if(!inWindow) return;
    const amt = Number(e.amount)||0;
    if(e.owner === owner) total += amt;
    else if(e.owner === 'conjunto') total += splitShares(amt, e.splitType, e.splitPercentAfonso)[owner];
  });
  return total;
}
function computeActualPersonalSpend(owner, mKey){
  const isCurrentMonth = mKey === monthKey(new Date());
  const cycleStart = isCurrentMonth ? computeCycleStart(owner) : null;
  const today = todayISO();
  let total = 0;
  state.entries.forEach(e=>{
    if(e.type !== 'despesa') return;
    // Se já confirmaste quando recebeste este mês, o "mês pessoal" conta a partir dessa data
    // (o teu ciclo real), em vez do dia 1 do calendário. Meses passados continuam por calendário.
    const inWindow = cycleStart ? (e.date >= cycleStart && e.date <= today) : (e.date.slice(0,7) === mKey);
    if(!inWindow) return;
    if(e.excludeFromBudget) return; // marcada manualmente para não contar para o orçamento pessoal
    if(LIVE_ACTUAL_BILL_CATEGORIES.has(e.category)) return; // already counted in Gastos fixos (Água/Luz)
    if(e.templateId){
      const tpl = state.recurring.find(t => t.id === e.templateId);
      if(tpl && tpl.active && tpl.kind === 'despesa') return; // already counted in Gastos fixos (recorrência)
    }
    const amt = Number(e.amount)||0;
    if(e.owner === owner) total += amt;
    else if(e.owner === 'conjunto') total += splitShares(amt, e.splitType, e.splitPercentAfonso)[owner];
  });
  return total;
}

/* ======================= SAVINGS ADVICE ======================= */
const LAGGED_INCOME_CATEGORIES = new Set(['Salário','Ajuda']);
function findCategoryEntries(owner, category, mKey){
  return state.entries.filter(e => e.type==='receita' && e.owner===owner && e.category===category && !e.salaryPhase2 && e.date.slice(0,7)===mKey);
}
let salaryPromptShownFor = new Set();
function resolveCategoryForOwnerMonth(owner, category, mKey){
  const extra = category === 'Salário' ? state.entries.filter(e => e.salaryPhase2 && e.type==='receita' && e.owner===owner && e.date.slice(0,7)===mKey).reduce((t,e)=> t + (Number(e.amount)||0), 0) : 0;
  return _resolveCategoryForOwnerMonth(owner, category, mKey) + extra;
}
function _resolveCategoryForOwnerMonth(owner, category, mKey){
  const candidates = findCategoryEntries(owner, category, mKey);
  if(candidates.length === 0) return 0;
  if(candidates.length === 1) return Number(candidates[0].amount)||0;
  const storeKey = mKey + '|' + category;
  const chosenId = (state.salaryChoice[owner]||{})[storeKey];
  const chosen = candidates.find(e=>e.id===chosenId);
  if(chosen) return Number(chosen.amount)||0;
  const promptKey = owner+'|'+storeKey;
  if(!salaryPromptShownFor.has(promptKey)){
    salaryPromptShownFor.add(promptKey);
    queueSalaryChoicePrompt(owner, mKey, candidates, category, storeKey);
  }
  const fallback = candidates.find(e=>e.generated) || candidates[0];
  return Number(fallback.amount)||0;
}
function computeLaggedIncomeForOwner(owner, mKeyParam, excludeReembolso){
  const mKey = mKeyParam || monthKey(new Date());
  // Cada categoria de receita recorrente (Salário, Ajuda, etc.) mantém o último valor que
  // confirmaste ("Já recebi") — não volta a zero no início de cada mês. Só muda quando
  // confirmares uma vez nova, nessa mesma categoria.
  const isFixedIncomeEntry = (e) => e.templateId && state.recurring.some(t => t.id === e.templateId && t.active && t.kind === 'receita');
  // Uma receita usada para abater outra recorrência (ex: "Ajuda" a abater a "Renda") já está a
  // contar do lado das Contas Fixas (reduz o valor da Renda) — não soma aqui também, senão
  // conta o mesmo dinheiro duas vezes (uma como receita extra, outra como despesa mais baixa).
  const offsetSourceTemplateIds = new Set(state.recurring.filter(t => t.active && t.offsetTemplateId).map(t => t.offsetTemplateId));
  let income = 0;
  // Para cada categoria recorrente relevante, usa a confirmação mais recente (qualquer que
  // seja o mês em que aconteceu) — persiste até uma confirmação mais recente a substituir.
  const relevantTemplateIds = new Set(state.recurring.filter(t => t.active && t.kind==='receita' && t.owner===owner && !offsetSourceTemplateIds.has(t.id)).map(t=>t.id));
  const latestByCategory = {};
  state.entries.forEach(e=>{
    if(e.type!=='receita' || e.owner!==owner || !e.immediate || !isFixedIncomeEntry(e)) return;
    if(!relevantTemplateIds.has(e.templateId)) return;
    if(e.date.slice(0,7) > mKey) return; // ignora confirmações de meses ainda no futuro
    const existing = latestByCategory[e.category];
    if(!existing || e.date > existing.date) latestByCategory[e.category] = e;
  });
  Object.values(latestByCategory).forEach(e => { income += Number(e.amount)||0; });
  // Reembolsos de "A Receber" (Renda+Internet, Água+Luz) são específicos de cada mês — não
  // persistem, cada mês tem o seu próprio valor a reembolsar. NOTA: só somam aqui quando
  // excludeReembolso não está ativo — quem calcula "Gastos fixos" já só conta a TUA parte da
  // conta (ex: 66% da Renda), por isso somar aqui o reembolso da outra pessoa contava o mesmo
  // benefício duas vezes (ver computeFixedMonthlyForOwner, que passa excludeReembolso=true).
  if(!excludeReembolso){
    state.entries.forEach(e=>{
      if(e.type==='receita' && e.owner===owner && e.date.slice(0,7)===mKey && e.autoReembolso) income += Number(e.amount)||0;
    });
  }
  return income;
}
const LIVE_ACTUAL_BILL_CATEGORIES = new Set(['Água','Luz']);
function computeFixedMonthlyForOwner(owner, mKeyParam){
  const mKey = mKeyParam || monthKey(new Date());
  let bills = 0, billsCgd = 0, plannedSavings = 0;
  state.recurring.forEach(tpl=>{
    if(!tpl.active) return;
    if(tpl.kind === 'despesa' && LIVE_ACTUAL_BILL_CATEGORIES.has(tpl.category)) return; // handled below via real entries, to avoid double-counting
    // Só interessa dinheiro que passe pela conta de onde poupas (ActivoBank) — qualquer despesa
    // que saia da CGD (tag de banco "Caixa Débito", como a Renda e os débitos do painel da CGD)
    // nunca chega a tocar no ActivoBank, por isso não entra na soma usada na recomendação — mas
    // fica à parte em "billsCgd" só para mostrares separado, por transparência.
    if(tpl.kind === 'despesa' && tpl.banco === 'Caixa Débito'){
      if(tpl.owner === owner) billsCgd += templateAmountForMonth(tpl, mKey);
      else if(tpl.owner === 'conjunto') billsCgd += splitShares(templateAmountForMonth(tpl, mKey), tpl.splitType, tpl.splitPercentAfonso)[owner];
      return;
    }
    const amt = templateAmountForMonth(tpl, mKey);
    if(tpl.kind === 'despesa'){
      if(tpl.owner === owner) bills += amt;
      else if(tpl.owner === 'conjunto') bills += splitShares(amt, tpl.splitType, tpl.splitPercentAfonso)[owner];
    } else if(tpl.kind === 'transferencia' && tpl.owner === owner) plannedSavings += amt;
  });
  // Água/Luz always count from the real entries this month (manual or recurring-generated),
  // even without a recorrência configured — these bills vary and should show up live.
  // Mesma regra do ActivoBank: se alguma vier taggeda como saindo da CGD, fica em billsCgd.
  state.entries.forEach(e=>{
    if(e.type!=='despesa' || e.date.slice(0,7)!==mKey || !LIVE_ACTUAL_BILL_CATEGORIES.has(e.category)) return;
    const amt = Number(e.amount)||0;
    const share = e.owner === owner ? amt : (e.owner === 'conjunto' ? splitShares(amt, e.splitType, e.splitPercentAfonso)[owner] : 0);
    if(e.banco === 'Caixa Débito') billsCgd += share; else bills += share;
  });
  // excludeReembolso=true: "bills" acima já só conta a tua fatia da conta (a divisão trata disso),
  // por isso a receita usada aqui para a recomendação de poupança não pode voltar a somar o
  // reembolso da outra pessoa — já está refletido em teres uma conta fixa mais baixa.
  const income = computeAllIncomeForOwner(owner, mKey);
  return { income, bills, billsCgd, plannedSavings };
}
// Toda a receita lançada este mês que chega mesmo à conta onde poupas (ActivoBank) — não só as
// categorias recorrentes confirmadas via "Já recebi". Isto inclui, por exemplo, o valor que
// transferes da CGD para a ActivoBank (painel CGD), reembolsos avulsos, ou qualquer receita
// manual — qualquer dinheiro que entre mesmo na conta. Excluídos: receitas marcadas como saindo
// pela CGD (nunca tocam na ActivoBank) e categorias que só existem para abater outra recorrência
// (ex: uma "Ajuda" que reduz a Renda — já refletida do lado das Contas Fixas, não pode somar aqui
// também).
// Receita mensal: tudo o que entra mesmo na conta onde poupas (ActivoBank), venha de onde vier —
// menos a Ajuda (que já reduz a Renda do lado das Contas Fixas, e voltar a contá-la aqui somava o
// mesmo dinheiro duas vezes) e menos o que sai marcado como vindo pela CGD (nunca chega a tocar
// na ActivoBank). Exclui a Ajuda pela CATEGORIA, não só quando ligada à recorrência — assim uma
// "Ajuda" lançada à mão, sem recorrência associada, também não é contada por engano.
// Usa o mesmo CICLO (desde a última vez que confirmaste "Já recebi") que o resto do cartão —
// não o mês calendário inteiro — para o valor voltar mesmo a 0 sempre que confirmas de novo.
function computeAllIncomeForOwner(owner, mKeyParam){
  const mKey = mKeyParam || monthKey(new Date());
  const isCurrentMonth = mKey === monthKey(new Date());
  const cycleStart = isCurrentMonth ? computeCycleStart(owner) : null;
  const today = todayISO();
  let income = 0;
  state.entries.forEach(e=>{
    if(e.type !== 'receita' || e.owner !== owner) return;
    const inWindow = cycleStart ? (e.date >= cycleStart && e.date <= today) : (e.date.slice(0,7) === mKey);
    if(!inWindow) return;
    if(e.banco === 'Caixa Débito') return;
    if(e.category === 'Ajuda') return;
    if(e.category === 'Acerto') return; // só conta para a Conta à ordem, não para a Receita mensal/Deves colocar
    income += Number(e.amount)||0;
  });
  return income;
}
function computeMonthlyMoneyFlow(owner){
  const mKey = monthKey(new Date());
  const income = computeLaggedIncomeForOwner(owner, mKey);
  const expense = computeCycleExpense(owner, mKey);
  const cycleStart = computeCycleStart(owner);
  const today = todayISO();
  let toPoupanca = 0, toInvestimento = 0;
  state.transfers.forEach(t=>{
    if(t.fromOwner !== owner || t.toOwner !== owner) return;
    const inWindow = cycleStart ? (t.date >= cycleStart && t.date <= today) : (t.date.slice(0,7) === mKey);
    if(!inWindow) return;
    if(t.considerarPoupanca === false) return;
    const amt = Number(t.amount)||0;
    if(t.toType === 'poupanca') toPoupanca += amt;
    if(t.fromType === 'poupanca') toPoupanca -= amt;
    if(t.toType === 'investimento') toInvestimento += amt;
    if(t.fromType === 'investimento') toInvestimento -= amt;
  });
  toPoupanca = Math.max(0, toPoupanca);
  toInvestimento = Math.max(0, toInvestimento);
  const totalOut = expense + toPoupanca + toInvestimento;
  // A base é sempre o maior entre a receita e o total gasto/poupado — assim as percentagens
  // nunca somam mais de 100%, mesmo quando gastas/poupas mais do que confirmaste receber
  // (ex: a usar dinheiro que já tinhas, não só o deste mês).
  const base = Math.max(income, totalOut) || 1;
  const restante = Math.max(0, income - totalOut);
  const overBudget = totalOut > income;
  return {
    income, expense, toPoupanca, toInvestimento, restante, overBudget,
    pctExpense: Math.min(100, (expense/base)*100),
    pctPoupanca: Math.min(100, (toPoupanca/base)*100),
    pctInvestimento: Math.min(100, (toInvestimento/base)*100),
    pctRestante: Math.max(0, (restante/base)*100)
  };
}
function computeActualSavedThisMonth(owner, mKey){
  const isCurrentMonth = mKey === monthKey(new Date());
  const cycleStart = isCurrentMonth ? computeCycleStart(owner) : null;
  const today = todayISO();
  let net = 0;
  state.transfers.forEach(t=>{
    if(t.fromOwner !== owner || t.toOwner !== owner) return;
    const inWindow = cycleStart ? (t.date >= cycleStart && t.date <= today) : (t.date.slice(0,7) === mKey);
    if(!inWindow) return;
    if(t.considerarPoupanca === false) return;
    const toSavings = (t.toType==='poupanca' || t.toType==='investimento');
    const fromSavings = (t.fromType==='poupanca' || t.fromType==='investimento');
    if(toSavings) net += Number(t.amount)||0;
    if(fromSavings) net -= Number(t.amount)||0;
  });
  return net;
}
function computeSavingsAdvice(owner){
  const mKey = monthKey(new Date());
  const fixed = computeFixedMonthlyForOwner(owner, mKey);
  const budget = (state.settings.personalBudget && state.settings.personalBudget[owner]) || 0;
  const recommended = fixed.income - fixed.bills - budget;
  const actualSaved = computeActualSavedThisMonth(owner, mKey);
  return { ...fixed, budget, recommended, actualSaved };
}
function computeSavingsComparisonHistory(owner, monthsBack){
  const nowKey = monthKey(new Date());
  const months = [];
  for(let i=monthsBack-1; i>=0; i--) months.push(addMonths(nowKey, -i));
  return months.map(mKey=>{
    const fixed = computeFixedMonthlyForOwner(owner, mKey);
    const budget = (state.settings.personalBudget && state.settings.personalBudget[owner]) || 0;
    const recommended = fixed.income - fixed.bills - budget;
    const actual = computeActualSavedThisMonth(owner, mKey);
    return { mKey, recommended, actual };
  });
}

/* ======================= SVG CHART HELPERS ======================= */
// Os gráficos usam um viewBox fixo (1000 unidades) que depois é esticado para a largura real do
// cartão via CSS — em ecrãs de telemóvel essa largura é bem menor do que no desktop, por isso o
// mesmo font-size (em unidades do viewBox) acaba visualmente minúsculo. Aumentamos o tamanho do
// texto e as margens quando o ecrã é estreito, para compensar essa diferença de escala.
function hcDims(el){ const mob=window.innerWidth<900; const W=mob?Math.max(280,Math.round((el&&el.clientWidth)||(window.innerWidth-64))):1000;
  return {mob,W,H:mob?Math.min(300,Math.round(W*0.72)):320,pL:mob?46:70,pR:mob?12:20,pT:mob?14:20,pB:mob?28:34,fs:mob?11.5:11}; }
function zoomRange(vals){
  const v=vals.filter(x=>x!=null&&isFinite(x)); if(v.length<2) return null;
  const mn=Math.min(...v), mx=Math.max(...v), span=mx-mn;
  if(mn<=0 || span>=0.6*mx) return null;
  const sp=span||mx*0.05, e0=Math.floor(Math.log10(sp/4))-1;
  for(let e=e0;e<e0+6;e++) for(const m of [1,2,2.5,5]){ const stp=m*Math.pow(10,e); const lo=Math.floor((mn-sp*0.2)/stp)*stp; if(lo<0) continue; const hi=lo+4*stp; if(hi>=mx+sp*0.08) return [lo,hi]; }
  return null;
}
function chartGrid(min,max,padL,width,padR,padT,height,padB,fs){
  if(window.innerWidth>=900) return `<text x="4" y="${padT+6}" font-size="${fs}" fill="var(--text-dim)" font-family="var(--font-mono)">${fmtMoney(max)}</text><text x="4" y="${height-padB}" font-size="${fs}" fill="var(--text-dim)" font-family="var(--font-mono)">${fmtMoney(min)}</text>`;
  const sh=v=>{ const a=Math.abs(v), t=a>=1e6?(a/1e6).toFixed(1).replace('.',',')+'M':a>=1000?(a/1000).toFixed(a>=10000?0:1).replace('.',',')+'k':String(Math.round(a)); return (v<0?'−':'')+t; };
  let g=''; for(let k=0;k<=4;k++){ const v=min+(max-min)*k/4, y=padT+(height-padT-padB)*(1-k/4);
    g+=`<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width-padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity=".7" stroke-width="1"/><text x="${padL-10}" y="${(y+fs*0.35).toFixed(1)}" font-size="${fs}" fill="var(--text-dim)" font-family="var(--font-mono)" text-anchor="end">${sh(v)}</text>`; }
  return g;
}
function chartH(h){ return window.innerWidth<900?Math.round(h*1.15):h; }
function chartW(){ return window.innerWidth<900?Math.max(280,window.innerWidth-64):1000; }
function chartMetrics(){
  const mobile = window.innerWidth < 900;
  return { mobile, fs: mobile ? 11 : 10 };
}
function buildLineChart(points, opts){
  opts = opts || {};
  const { mobile, fs } = chartMetrics();
  const width = chartW(), height = chartH(opts.height || 220);
  const padL = opts.sparkline ? 4 : (mobile ? 46 : 54), padR = opts.sparkline ? 4 : 18, padT = opts.sparkline ? 4 : (mobile ? 14 : 18), padB = opts.sparkline ? 4 : (mobile ? 26 : 28);
  if(points.length === 0) return '<p class="empty">Ainda não há dados suficientes.</p>';
  const values = points.map(p=>p.value);
  let min = Math.min(0, ...values);
  let max = Math.max(...values);
  { const z = opts.sparkline ? null : zoomRange(values); if(z){ min = z[0]; max = z[1]; } }
  if(min === max) max = min + 1;
  const range = max - min;
  const stepX = points.length > 1 ? (width - padL - padR) / (points.length - 1) : 0;
  const xy = points.map((p,i)=>{
    const x = padL + i*stepX;
    const y = padT + (height-padT-padB) * (1 - (p.value - min)/range);
    return [x,y];
  });
  const path = xy.map((p,i)=> (i===0?'M':'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const zeroY = padT + (height-padT-padB) * (1 - (0 - min)/range);
  const areaPath = path + ' L' + xy[xy.length-1][0].toFixed(1) + ',' + zeroY.toFixed(1) + ' L' + xy[0][0].toFixed(1) + ',' + zeroY.toFixed(1) + ' Z';
  const color = opts.color || 'var(--savings)';
  // Modo sparkline: só a linha e a área, sem eixo zero, sem texto de min/max, sem rótulos —
  // usado no topo do Painel, onde o valor exato já está escrito por cima em texto grande.
  if(opts.sparkline){
    return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="height:${height}px;">
      <path d="${areaPath}" fill="${color}" opacity="0.12" stroke="none"/>
      <path d="${path}" fill="none" stroke="${color}" stroke-width="3"/>
    </svg>`;
  }
  const labelEvery = Math.max(1, Math.ceil(points.length/8));
  let labels = '';
  points.forEach((p,i)=>{
    if(i % labelEvery === 0 || i === points.length-1){
      labels += `<text x="${xy[i][0].toFixed(1)}" y="${height-8}" font-size="${fs}" fill="var(--text-dim)" font-family="var(--font-mono)" text-anchor="middle">${p.label}</text>`;
    }
  });
  return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="height:${height}px;">
    <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${width-padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="4 4"/>
    <path d="${areaPath}" fill="${color}" opacity="0.12" stroke="none"/>
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2"/>
    ${xy.map(q=>`<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.2" fill="${color}"/>`).join('')}
    ${chartGrid(min,max,padL,width,padR,padT,height,padB,fs)}
    ${labels}
  </svg>`;
}
// Barra de composição das contas (Conta à ordem / Poupança / Investimentos), com os valores
// reais como legenda por baixo — nunca inventa nem arredonda de forma enganosa, só troca a
// lista de texto por uma barra visual. Segmentos negativos não têm largura (não faz sentido
// "barra negativa"), mas o valor real aparece sempre na legenda, incluindo o sinal.
function buildCompositionBar(segments){
  const totalPositive = segments.reduce((s,x)=>s + Math.max(0, x.value), 0) || 1;
  const bars = segments.map(x => `<div style="width:${(Math.max(0,x.value)/totalPositive*100).toFixed(2)}%; background:${x.color};"></div>`).join('');
  return `<div style="display:flex; height:12px; border-radius:6px; overflow:hidden; gap:2px; background:rgba(255,255,255,0.12);">${bars}</div>`;
}
function caValueOf(owner){ return (state.investmentProducts||[]).filter(p=>p.type==='Certificados de Aforro' && (owner==='todos' || p.owner===owner)).reduce((a,p)=>a+(Number(p.currentValue)||0),0); }
const CA_EXTRA_COLOR = '#8e6bd8';
function buildCompositionLegend(segments, extras){
  const tot = segments.reduce((a,x)=>a+Math.max(0,x.value),0) || 1;
  const ex = (extras||[]).filter(x=>x.value>0.004).map(x=>`<span class="cr-chip cr-excl" title="Não está somado ao total"><span class="cr-top"><i style="background:${x.color};"></i><span class="cr-name">${x.label}</span></span><b class="money-blur">${fmtMoney(x.value)}</b></span>`).join('');
  return segments.map(x => `<span class="cr-chip${(x.sv||x.iv)?' sv-chip':''}"${x.sv?` data-sv-owner="${x.sv}" title="Ver contas"`:''}${x.iv?` data-iv-owner="${x.iv}" title="Ver investimentos"`:''}><span class="cr-top"><i style="background:${x.color};"></i><span class="cr-name">${x.label}</span><em class="cr-pct">${Math.round(Math.max(0,x.value)/tot*100)}%</em></span><b class="money-blur">${fmtMoney(x.value)}</b></span>`).join('') + ex;
}
function buildDateAlignedLineChart(series, opts){
  opts = opts || {};
  const { mobile, fs } = chartMetrics();
  const width = chartW(), height = chartH(opts.height || 260);
  const padL = mobile ? 46 : 62, padR = 18, padT = mobile ? 14 : 18, padB = mobile ? 26 : 28;
  const allDates = [...new Set(series.flatMap(s=>s.points.map(p=>p.date)))].sort();
  const allVals = series.flatMap(s=>s.points.map(p=>p.value));
  if(allDates.length === 0 || allVals.length === 0) return '<p class="empty">Ainda não há dados suficientes.</p>';
  let min = Math.min(0, ...allVals, opts.refLine != null ? opts.refLine : 0);
  let max = Math.max(...allVals, 1, opts.refLine != null ? opts.refLine : 0);
  { const z = zoomRange(opts.refLine != null ? allVals.concat([opts.refLine]) : allVals); if(z){ min = z[0]; max = z[1]; } }
  if(min === max) max = min+1;
  const range = max - min;
  const dMin = allDates[0], dMax = allDates[allDates.length-1];
  const dMinTime = new Date(dMin).getTime(), dMaxTime = new Date(dMax).getTime();
  const dRange = Math.max(1, dMaxTime - dMinTime);
  const xForDate = (d) => padL + (width-padL-padR) * ((new Date(d).getTime() - dMinTime)/dRange);
  let paths = '', dots = '';
  series.forEach(s=>{
    const sorted = s.points.slice().sort((a,b)=>a.date.localeCompare(b.date));
    const xy = sorted.map(p=>{
      const x = xForDate(p.date);
      const y = padT + (height-padT-padB) * (1 - (p.value-min)/range);
      return [x,y];
    });
    const d = xy.map((p,i)=> (i===0?'M':'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.strokeWidth||2.2}"${s.dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
    if(!s.noDots){
      xy.forEach(p=>{ dots += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="${s.color}"/>`; });
    }
  });
  const labelCount = Math.min(6, allDates.length);
  let labelEls = '';
  for(let i=0;i<labelCount;i++){
    const idx = Math.round(i*(allDates.length-1)/Math.max(1,labelCount-1));
    const d = allDates[idx];
    const x = xForDate(d);
    labelEls += `<text x="${x.toFixed(1)}" y="${height-8}" font-size="${fs}" fill="var(--text-dim)" font-family="var(--font-mono)" text-anchor="middle">${formatDatePT(d)}</text>`;
  }
  const zeroY = padT + (height-padT-padB) * (1 - (0-min)/range);
  let refLineEl = '';
  if(opts.refLine != null){
    const refY = padT + (height-padT-padB) * (1 - (opts.refLine-min)/range);
    refLineEl = `<line x1="${padL}" y1="${refY.toFixed(1)}" x2="${width-padR}" y2="${refY.toFixed(1)}" stroke="var(--expense)" stroke-width="1.4" stroke-dasharray="6 3"/>
    <text x="${width-padR}" y="${(refY-5).toFixed(1)}" font-size="${fs}" fill="var(--expense)" font-family="var(--font-mono)" text-anchor="end">${opts.refLineLabel || fmtMoney(opts.refLine)}</text>`;
  }
  // Marcadores extra (ex: "aqui ultrapassaste o fundo de emergência") — um círculo maior com
  // anel à volta, mais um rótulo por cima, na cor da série a que pertencem.
  let markerEls = '';
  (opts.markers||[]).forEach((mk,mi)=>{
    const x = xForDate(mk.date);
    const y = padT + (height-padT-padB) * (1 - (mk.value-min)/range);
    const labelY = y - 12 - (mi * 16);
    markerEls += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="none" stroke="${mk.color}" stroke-width="2"/>
    <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${mk.color}"/>
    <text x="${x.toFixed(1)}" y="${labelY.toFixed(1)}" font-size="${fs}" fill="${mk.color}" font-family="var(--font-mono)" text-anchor="middle" font-weight="bold">${mk.label||''}</text>`;
  });
  if(opts.cursor) window.__chartGeom = { width, height, padL, padR, padT, padB, dMinTime, dRange };
  return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="height:${height}px;">
    <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${width-padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="4 4"/>
    ${chartGrid(min,max,padL,width,padR,padT,height,padB,fs)}
    ${paths}
    ${refLineEl}
    ${dots}
    ${markerEls}
    ${labelEls}
    ${opts.cursor ? '<g id="tm-cursor"></g>' : ''}
  </svg>`;
}
function buildMultiLineChart(series, opts){
  opts = opts || {};
  const { mobile, fs } = chartMetrics();
  const width = chartW(), height = chartH(opts.height || 260);
  const padL = mobile ? 46 : 62, padR = 18, padT = mobile ? 14 : 18, padB = mobile ? 26 : 28;
  const labels = series[0] ? series[0].points.map(p=>p.label) : [];
  const allVals = series.flatMap(s=>s.points.map(p=>p.value));
  if(allVals.length === 0) return '<p class="empty">Ainda não há dados suficientes.</p>';
  let min = Math.min(0, ...allVals, opts.refLine != null ? opts.refLine : 0);
  let max = Math.max(...allVals, 1, opts.refLine != null ? opts.refLine : 0);
  { const z = zoomRange(opts.refLine != null ? allVals.concat([opts.refLine]) : allVals); if(z){ min = z[0]; max = z[1]; } }
  if(min === max) max = min+1;
  const range = max - min;
  const n = labels.length;
  const stepX = n>1 ? (width-padL-padR)/(n-1) : 0;
  let paths = '', valueDots = '', valueLabels = '';
  series.forEach(s=>{
    const xy = s.points.map((p,i)=>{
      const x = padL + i*stepX;
      const y = padT + (height-padT-padB) * (1 - (p.value-min)/range);
      return [x,y];
    });
    const d = xy.map((p,i)=> (i===0?'M':'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
    paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2"${s.dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
    if(!opts.showValues) xy.forEach(q=>{ paths += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.2" fill="${s.color}"/>`; });
    if(opts.showValues){
      xy.forEach((p,i)=>{
        const val = s.points[i].value;
        if(!val) return; // sem marcar os meses a 0€, só sobrecarregava o gráfico sem dizer nada
        valueDots += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3" fill="${s.color}"/>`;
        const labelText = fmtMoney(val);
        const labelY = p[1]-9;
        const boxW = labelText.length * fs * 0.62;
        // Caixa de fundo (cor do cartão) por trás do texto — garante que o valor nunca fica em
        // cima da linha, mesmo quando o ponto está perto do topo/fundo do gráfico.
        valueLabels += `<rect x="${(p[0]-boxW/2).toFixed(1)}" y="${(labelY-fs).toFixed(1)}" width="${boxW.toFixed(1)}" height="${(fs*1.3).toFixed(1)}" fill="var(--surface)" rx="3"/>
        <text x="${p[0].toFixed(1)}" y="${labelY.toFixed(1)}" font-size="${fs}" fill="${s.color}" font-family="var(--font-mono)" text-anchor="middle">${labelText}</text>`;
      });
    }
  });
  const labelEvery = opts.labelEvery || Math.max(1, Math.ceil(n/8));
  let labelEls = '';
  labels.forEach((l,i)=>{
    if(i % labelEvery === 0 || i===n-1){
      const x = padL + i*stepX;
      labelEls += `<text x="${x.toFixed(1)}" y="${height-8}" font-size="${fs}" fill="var(--text-dim)" font-family="var(--font-mono)" text-anchor="middle">${l}</text>`;
    }
  });
  const zeroY = padT + (height-padT-padB) * (1 - (0-min)/range);
  let refLineEl = '';
  if(opts.refLine != null){
    const refY = padT + (height-padT-padB) * (1 - (opts.refLine-min)/range);
    refLineEl = `<line x1="${padL}" y1="${refY.toFixed(1)}" x2="${width-padR}" y2="${refY.toFixed(1)}" stroke="var(--expense)" stroke-width="1.4" stroke-dasharray="6 3"/>
    <text x="${width-padR}" y="${(refY-5).toFixed(1)}" font-size="${fs}" fill="var(--expense)" font-family="var(--font-mono)" text-anchor="end">${opts.refLineLabel || fmtMoney(opts.refLine)}</text>`;
  }
  return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="height:${height}px;">
    <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${width-padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="4 4"/>
    ${chartGrid(min,max,padL,width,padR,padT,height,padB,fs)}
    ${paths}
    ${refLineEl}
    ${valueDots}
    ${valueLabels}
    ${labelEls}
  </svg>`;
}

/* ======================= BANK WARNINGS ======================= */
function computeBankWarnings(){
  const nowKey = monthKey(new Date());
  const warnings = [];
  const usedCreditThisMonth = state.entries.some(e => e.banco === 'Caixa Crédito' && e.date.slice(0,7)===nowKey);
  if(!usedCreditThisMonth){
    warnings.push('Ainda não selecionaste o Caixa Crédito em nenhum movimento este mês.');
  }
  const debitExpenses = state.entries
    .filter(e=> e.type==='despesa' && e.banco==='Caixa Débito' && e.category!=='Renda' && e.date.slice(0,7)===nowKey)
    .reduce((s,e)=>s+Number(e.amount||0),0);
  if(debitExpenses < 50){
    warnings.push(`As despesas no Caixa Débito este mês ainda não ultrapassam os 50€ (atual: ${fmtMoney(debitExpenses)}).`);
  }
  return warnings;
}
function tripDays(t){
  if(!t.inicio || !t.fim) return 0;
  return Math.max(1, Math.round((new Date(t.fim) - new Date(t.inicio))/86400000) + 1);
}
function bizList(){
  const map = {};
  (state.entries||[]).forEach(e=>{ if(e.type==='despesa' && e.bt){ map[e.bt] = (map[e.bt]||0) + (Number(e.amount)||0); } });
  Object.keys(state.bizTrips||{}).forEach(n=>{ if(!(n in map)) map[n] = 0; });
  return Object.keys(map).sort((a,b)=>a.localeCompare(b,'pt')).map(name=>{
    const b = (state.bizTrips||{})[name] || {};
    const spent = Math.round(map[name]*100)/100;
    const exp = (b.expected != null && b.expected !== '') ? Number(b.expected) : spent;
    const rec = Number(b.received)||0;
    return { name, spent, exp, rec, pend: Math.max(0, Math.round((exp-rec)*100)/100) };
  });
}
function bizReceive(name, v){
  if(!(v > 0)) { showToast('Escreve o valor recebido.'); return; }
  snapUndo();
  state.bizTrips = state.bizTrips || {}; const b = state.bizTrips[name] = state.bizTrips[name] || {};
  b.received = Math.round(((Number(b.received)||0) + v)*100)/100;
  state.entries.push({ id: uid(), type:'receita', date: todayISO(), owner:'afonso', category:'Acerto', amount: v,
    desc: 'Reembolso business trip — ' + name, essential:false, immediate:true, bizReimb:true, bt:name });
  saveState(); renderAll(); showToast('Reembolso registado: ' + fmtMoney(v) + ' (' + name + ').', true);
}
function renderBiz(){
  const box = document.getElementById('biz-list'); if(!box) return;
  const list = bizList();
  if(!list.length){ box.innerHTML=''; return; }
  const tot = list.reduce((a,b)=>a+b.pend,0);
  box.innerHTML = `<div class="card"><div class="card-title">Business trips — a receber da empresa <span class="tag">${fmtMoney(tot)}</span></div>
    <p class="helptext" style="margin-top:-6px;">Estas despesas ficam fora do orçamento. Podes corrigir o valor a receber; o reembolso regista-se quando carregas em “Já recebi: Salário”.</p>
    <div class="biz-grid biz-head"><span>Viagem</span><span>Gasto</span><span>A receber</span><span>Recebido</span><span>Falta</span></div>
    ${list.map((b,i)=>`<div class="biz-grid"><span class="biz-n">${escapeHtml(b.name)}</span><span>${fmtMoney(b.spent)}</span>
      <span><input type="number" step="0.01" min="0" data-biz-exp="${i}" value="${b.exp}"></span><span>${fmtMoney(b.rec)}</span><span><b>${fmtMoney(b.pend)}</b></span></div>`).join('')}</div>`;
  box.querySelectorAll('[data-biz-exp]').forEach(inp=>inp.addEventListener('change', ()=>{
    const b = list[Number(inp.getAttribute('data-biz-exp'))]; const v = parseFloat(inp.value);
    snapUndo(); state.bizTrips = state.bizTrips||{}; const o = state.bizTrips[b.name] = state.bizTrips[b.name]||{};
    o.expected = isNaN(v) ? null : v; saveState(); renderAll();
  }));
}
function renderTrips(){
  try{ renderBiz(); }catch(e){ console.error(e); }
  const box = document.getElementById('trips-list'); if(!box) return;
  const trips = [...(state.trips||[])].sort((a,b)=> (b.inicio||'').localeCompare(a.inicio||''));
  const orphan = state.entries.filter(e=> e.type==='despesa' && e.category==='Viagens' && !e.tripId);
  let html = '';
  if(orphan.length){
    html += `<div class="card"><div class="card-title">Despesas de Viagens sem viagem associada</div><p class="helptext" style="margin-top:-6px;">Edita estas despesas (em Lançamentos) e escolhe a viagem a que pertencem.</p><div class="micro">${orphan.length} despesa(s) · ${fmtMoney(orphan.reduce((s,e)=>s+Number(e.amount||0),0))}</div></div>`;
  }
  if(!trips.length){ box.innerHTML = html + '<div class="empty">Ainda não criaste nenhuma viagem.</div>'; return; }
  trips.forEach(t=>{
    const es = state.entries.filter(e=> e.type==='despesa' && e.tripId===t.id).sort((a,b)=>a.date.localeCompare(b.date));
    const total = es.reduce((s,e)=>s+Number(e.amount||0),0);
    const days = tripDays(t);
    html += `<div class="card">
      <div class="card-title" style="display:flex; justify-content:space-between; align-items:center;"><span>${escapeHtml(t.nome)}</span><button class="icon-btn" data-trip-del="${t.id}" title="Apagar viagem">✕</button></div>
      <div class="micro" style="margin-bottom:10px;">${formatDatePT(t.inicio)} – ${formatDatePT(t.fim)} · ${days} dia(s)</div>
      <div class="grid grid-3" style="margin-bottom:12px;">
        <div class="stat"><div class="lbl">Total gasto</div><div class="val">${fmtMoney(total)}</div></div>
        <div class="stat"><div class="lbl">Por dia</div><div class="val">${fmtMoney(days ? total/days : 0)}</div></div>
        <div class="stat"><div class="lbl">Despesas</div><div class="val">${es.length}</div></div>
      </div>
      ${es.length ? `<div class="barlist">${es.map(e=>`<div class="brow"><span class="name">${formatDatePT(e.date)} · ${escapeHtml(e.desc || 'sem descrição')}</span><span class="amt">${fmtMoney(e.amount)}</span></div>`).join('')}</div>` : '<div class="empty">Sem despesas associadas ainda — regista uma despesa na categoria Viagens e escolhe esta viagem.</div>'}
    </div>`;
  });
  box.innerHTML = html;
  if(transDonutCat) box.querySelectorAll('.donut-seg').forEach(c=>{ c.style.opacity = c.getAttribute('data-seg')===transDonutCat ? 1 : 0.25; });
  box.querySelectorAll('[data-trip-del]').forEach(b=> b.addEventListener('click', ()=>{
    const id = b.getAttribute('data-trip-del');
    const t = state.trips.find(x=>x.id===id); if(!t) return;
    if(!confirm('Apagar a viagem "' + t.nome + '"? As despesas ficam registadas, só deixam de estar associadas.')) return;
    state.trips = state.trips.filter(x=>x.id!==id);
    state.entries.forEach(e=>{ if(e.tripId===id) e.tripId = undefined; });
    saveState(); renderAll(); showToast('Viagem apagada.');
  }));
}
(function(){ const a=document.getElementById('trip-inicio'), b=document.getElementById('trip-fim'); if(a&&!a.value) a.value=lastDateISO(); if(b&&!b.value) b.value=lastDateISO(); })();
document.getElementById('trip-add').addEventListener('click', ()=>{
  const nome = document.getElementById('trip-nome').value.trim();
  const inicio = document.getElementById('trip-inicio').value, fim = document.getElementById('trip-fim').value;
  if(!nome || !inicio || !fim){ showToast('Preenche o nome, o início e o fim da viagem.'); return; }
  if(fim < inicio){ showToast('O fim da viagem não pode ser antes do início.'); return; }
  state.trips.push({ id: uid(), nome, inicio, fim }); rememberDate(fim);
  document.getElementById('trip-nome').value = ''; document.getElementById('trip-inicio').value = lastDateISO(); document.getElementById('trip-fim').value = lastDateISO();
  saveState(); renderAll(); showToast('Viagem adicionada.');
});
let transDonutGroup = null;
let transDonutCat = null;
let transDonutPage = 0;
function shadeColor(hex, t){ // mistura com branco (t de 0 a 1)
  const h = hex.replace('#',''); const n = parseInt(h.length===3 ? h.split('').map(c=>c+c).join('') : h, 16);
  const mix = c => Math.round(c + (255-c)*t);
  return '#' + [(n>>16)&255, (n>>8)&255, n&255].map(mix).map(v=>v.toString(16).padStart(2,'0')).join('');
}
const TOTAL_MODE = 'header';
function renderTransCategoryDonut(){
  const box = document.getElementById('trans-category-donut'); if(!box) return;
  // Ciclo = desde a última confirmação do salário ("Já recebi") do Afonso até hoje — o mesmo
  // ciclo usado no resto da app. Sem confirmação, usa o mês de calendário.
  const today = todayISO();
  const cycleStart = computeCycleStart('afonso') || (monthKey(new Date()) + '-01');
  const byCat = {};
  state.entries.forEach(e=>{
    if(e.type !== 'despesa' || e.bankAdjust || e.date < cycleStart || e.date > today) return;
    byCat[e.category] = (byCat[e.category]||0) + (Number(e.amount)||0);
  });
  const entries = Object.entries(byCat).filter(([,v]) => v > 0.01).sort((a,b) => b[1]-a[1]);
  if(entries.length === 0){ box.innerHTML = '<div class="empty">Ainda não há despesas registadas neste ciclo (desde ' + formatDatePT(cycleStart) + ').</div>'; return; }
  const groups = {};
  entries.forEach(([c,v])=>{ const g = despesaGroupOf(c); (groups[g] = groups[g] || { total:0, cats:[] }); groups[g].total += v; groups[g].cats.push([c,v]); });
  const order = CAT_GROUPS.map(g=>g[0]).filter(g=>groups[g]);
  const grand = order.reduce((t,g)=>t+groups[g].total,0) || 1;
  if(transDonutGroup && !groups[transDonutGroup]) transDonutGroup = null;
  if(transDonutCat && (!transDonutGroup || !byCat[transDonutCat])) transDonutCat = null;
  const CENTER_TOTAL = (typeof TOTAL_MODE !== 'undefined' ? TOTAL_MODE : 'center') === 'center';
  const chip = (t)=>`<span style="display:inline-block; padding:3px 10px; border-radius:999px; background:rgba(128,128,128,.12); font-size:12px;">${t}</span>`;
  const since = `<div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-start; margin-bottom:14px;">${chip('Desde ' + formatDatePT(cycleStart))}${CENTER_TOTAL ? '' : chip('Total do ciclo <strong>' + fmtMoney(grand) + '</strong>')}</div>`;
  let html;
  if(transDonutGroup){
    const g = transDonutGroup, gd = groups[g];
    gd.cats.sort((a,b)=>b[1]-a[1]);
    const CAT_PALETTE = ['#4f7fd1','#e0a030','#3aa76d','#c4527f','#8a63d2','#2bb3c0','#e0673a','#7c8a99'];
    const segs = gd.cats.map(([c,v],i)=>({ label:c, key:c, value:v, color: CAT_PALETTE[i % CAT_PALETTE.length] }));
    const catColor = transDonutCat ? (segs.find(x=>x.key===transDonutCat)||{}).color || GROUP_COLORS[g] : GROUP_COLORS[g];
    const PANEL = 'padding:26px 32px; border:1px solid rgba(128,128,128,.25); border-radius:16px; background:rgba(128,128,128,.07); flex:1 1 300px; max-width:560px; height:291px; margin-top:-38px; box-sizing:border-box; display:flex; flex-direction:column; justify-content:center; text-align:left;';
    const dot = `<span style="display:inline-block; width:10px; height:10px; border-radius:50%; background:${catColor}; margin-right:8px;"></span>`;
    const donutHtml = `<div class="donut-wrap">${buildLeaderDonut(segs, { strokeW:36, clickable:true, fixedCx:320, fixedW:620, fixedH:200, center: CENTER_TOTAL ? [g, fmtMoney(gd.total)] : null })}</div>`;
    let panel;
    if(transDonutCat){
      const c = transDonutCat;
      const list = state.entries.filter(e=>e.type==='despesa' && e.category===c && e.date>=cycleStart && e.date<=today).sort((a,b)=> a.date<b.date?1:-1);
      const perPage = 12, nPages = Math.max(1, Math.ceil(list.length/perPage));
      if(transDonutPage >= nPages) transDonutPage = nPages-1;
      const pageItems = list.slice(transDonutPage*perPage, (transDonutPage+1)*perPage);
      const pager = nPages > 1 ? Array.from({length:nPages}, (_,k)=>`<button type="button" data-donut-page="${k}" style="min-width:26px; height:22px; padding:0 6px; border-radius:6px; border:1px solid rgba(128,128,128,.35); background:${k===transDonutPage ? 'rgba(128,128,128,.35)' : 'transparent'}; color:inherit; font-size:12px; cursor:pointer;">${k+1}</button>`).join('') : '';
      panel = `<div class="dn-panel" style="${PANEL} justify-content:flex-start; padding:18px 22px;"><div class="dn-head" style="display:flex; align-items:center; gap:12px; margin-bottom:8px; height:34px;"><button type="button" class="btn secondary" data-donut-back style="padding:4px 10px;">${g}</button>
        <div style="font-weight:600; font-size:15px; white-space:nowrap;">${dot}${c} · ${fmtMoney(byCat[c])}</div></div>
        <div class="dn-items" style="display:grid; grid-auto-flow:column; grid-template-rows:repeat(6, 28px); grid-template-columns:repeat(2, minmax(0,1fr)); column-gap:24px;">${pageItems.map(e=>`<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; height:28px; box-sizing:border-box; border-bottom:1px solid rgba(128,128,128,.25); font-size:13px; min-width:0;"><span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><span class="micro">${formatDatePT(e.date).slice(0,5)}</span> ${e.desc || '—'}</span><strong style="white-space:nowrap;">${fmtMoney(e.amount)}</strong></div>`).join('')}</div>
        <div style="display:flex; gap:6px; justify-content:center; align-items:center; height:24px; margin-top:auto;">${pager}</div></div>`;
    } else {
      panel = `<div class="dn-panel" style="${PANEL} justify-content:flex-start; padding:18px 22px;"><div class="dn-head" style="display:flex; align-items:center; gap:12px; margin-bottom:8px; height:34px;"><button type="button" class="btn secondary" data-donut-back style="padding:4px 10px;">Voltar aos grupos</button>
        <div style="font-weight:600; font-size:15px; white-space:nowrap;">${dot}${g} · ${fmtMoney(gd.total)}</div></div>
        <div class="micro">${Math.round(gd.total/grand*100)}% do total</div></div>`;
    }
    html = since + `<div class="donut-split">${donutHtml}${panel}</div>`;
  } else {
    html = since + '<div class="donut-split"><div class="donut-wrap">' + buildLeaderDonut(order.map(g=>({ label:g, key:g, value:groups[g].total, color:GROUP_COLORS[g] })), { strokeW:36, clickable:true, fixedCx:320, fixedW:620, fixedH:200, center: CENTER_TOTAL ? ['Total', fmtMoney(grand)] : null }) + '</div>' + (function(){
      const bud = (state.settings.personalBudget && state.settings.personalBudget.afonso) || 0;
      if(!bud) return '<div class="donut-list"><div class="micro">Define o orçamento pessoal no Painel para ver aqui quanto já gastaste.</div></div>';
      const sp = computeActualPersonalSpend('afonso', monthKey(new Date()));
      const pct = Math.min(100, sp/bud*100), over = sp > bud, left = bud - sp;
      const col = over ? '#d9534f' : (pct > 80 ? '#e0a030' : '#3aa76d');
      return `<div class="donut-list" style="overflow:visible; display:flex; flex-direction:column; justify-content:center; padding:26px 32px; border:1px solid rgba(128,128,128,.25); border-radius:16px; background:rgba(128,128,128,.07); height:291px; margin-top:-38px; justify-content:center; gap:22px; box-sizing:border-box; flex:1 1 300px; max-width:560px;">
        <div style="font-size:12px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--text-dim); margin-bottom:6px;">Orçamento pessoal do mês</div>
        <div style="font-size:20px; font-weight:700;">${fmtMoney(sp)} <span class="micro" style="font-weight:400;">de ${fmtMoney(bud)}</span></div>
        <div style="height:18px; border-radius:9px; background:rgba(128,128,128,.22); margin:12px 0 10px; overflow:hidden;"><div style="width:${pct.toFixed(1)}%; height:100%; background:${col};"></div></div>
        <div style="font-size:14px; color:${col}; font-weight:600;">${over ? 'Excedeste ' + fmtMoney(-left) : 'Ainda podes gastar ' + fmtMoney(left)}</div>
        <div class="micro">${Math.round(sp/bud*100)}% usado</div></div>`;
    })() + '</div>';
  }
  box.innerHTML = html;
  box.querySelectorAll('.donut-seg').forEach(c=> c.addEventListener('click', ()=>{ const k = c.getAttribute('data-seg'); transDonutPage = 0; if(transDonutGroup) transDonutCat = k; else transDonutGroup = k; renderTransCategoryDonut(); }));
  const back = box.querySelector('[data-donut-back]');
  box.querySelectorAll('[data-donut-page]').forEach(b=> b.addEventListener('click', ()=>{ transDonutPage = Number(b.getAttribute('data-donut-page')); renderTransCategoryDonut(); }));
  if(back) back.addEventListener('click', ()=>{ transDonutPage = 0; if(transDonutCat) transDonutCat = null; else transDonutGroup = null; renderTransCategoryDonut(); });
}

/* ======================= GASTOS POR DIA (por ciclo) ======================= */
let dailyCycleIdx = null; // null = ciclo atual
let dailyDay = null;
function computeCycleList(){
  const today = todayISO();
  if(cycleMode() === 'month'){
    const starts = monthCycleStarts();
    return starts.map((st,i)=>({ start: st, end: i < starts.length-1 ? lastDayOfMonthISO(st.slice(0,7)) : today, current: i === starts.length-1 }));
  }
  const starts = new Set();
  state.entries.forEach(e=>{ if(e.type==='receita' && e.category==='Salário' && !e.salaryPhase2 && e.owner==='afonso' && e.date<=today) starts.add(e.date); });
  const cur = computeCycleStart('afonso'); if(cur) starts.add(cur);
  const arr = Array.from(starts).sort();
  if(arr.length === 0) arr.push(monthKey(new Date()) + '-01');
  return arr.map((st,i)=>({ start: st, end: i < arr.length-1 ? addDays(arr[i+1], -1) : today, current: i === arr.length-1 }));
}
function renderDailySpend(){
  const box = document.getElementById('daily-spend'); if(!box) return;
  const cycles = computeCycleList();
  let idx = dailyCycleIdx == null ? cycles.length-1 : Math.min(Math.max(0, dailyCycleIdx), cycles.length-1);
  const cy = cycles[idx];
  // dias do ciclo
  const days = []; for(let d = cy.start; d <= cy.end; d = addDays(d,1)) days.push(d);
  const byDay = {}; days.forEach(d=> byDay[d] = { total:0, groups:{}, items:[] });
  state.entries.forEach(e=>{
    if(e.type!=='despesa' || !byDay[e.date]) return;
    const a = Number(e.amount)||0; if(a<=0) return;
    const g = despesaGroupOf(e.category);
    const b = byDay[e.date]; b.total += a; b.groups[g] = (b.groups[g]||0) + a; b.items.push(e); // ordem de registo
  });
  const total = days.reduce((t,d)=>t+byDay[d].total,0);
  const max = Math.max(1, ...days.map(d=>byDay[d].total));
  const avg = days.length ? total/days.length : 0;
  if(dailyDay && !byDay[dailyDay]) dailyDay = null;
  const order = CAT_GROUPS.map(g=>g[0]);
  const lbl = c => formatDatePT(c.start).slice(0,5) + ' a ' + formatDatePT(c.end).slice(0,5) + (c.current ? ' (atual)' : '');
  const chip = t => `<span style="display:inline-block; padding:3px 10px; border-radius:999px; background:rgba(128,128,128,.12); font-size:12px;">${t}</span>`;
  const bars = days.map(d=>{
    const b = byDay[d];
    const segs = order.filter(g=>b.groups[g]).map(g=>`<div style="height:${(b.groups[g]/max*100).toFixed(2)}%; background:${GROUP_COLORS[g]};"></div>`).join('');
    const sel = dailyDay === d;
    return `<div data-day="${d}" data-tip="${formatDatePT(d)} · ${fmtMoney(b.total)}" style="flex:1 1 0; min-width:0; height:100%; display:flex; flex-direction:column; justify-content:flex-end; cursor:${b.total?'pointer':'default'}; opacity:${dailyDay && !sel ? .4 : 1}; ${sel ? 'outline:2px solid var(--text-primary); outline-offset:1px; border-radius:2px;' : ''}">${segs}</div>`;
  }).join('');
  const step = days.length > 20 ? 5 : (days.length > 10 ? 2 : 1);
  const labels = days.map((d,i)=>`<div style="flex:1 1 0; min-width:0; text-align:center; font-size:10px; color:var(--text-dim);">${i%step===0 ? d.slice(8) : ''}</div>`).join('');
  const legend = order.filter(g=>days.some(d=>byDay[d].groups[g])).map(g=>`<span style="display:inline-flex; align-items:center; gap:5px; font-size:12px; margin-right:12px;"><span style="width:10px; height:10px; border-radius:2px; background:${GROUP_COLORS[g]};"></span>${g}</span>`).join('');
  const btn = (dir, dis) => `<button type="button" class="btn secondary" data-daily-nav="${dir}" ${dis?'disabled':''} style="padding:4px 12px;">${dir<0?'Anterior':'Seguinte'}</button>`;
  let detail;
  if(dailyDay){
    const b = byDay[dailyDay];
    detail = `<div style="font-weight:600; margin-bottom:6px;">${formatDatePT(dailyDay)} · ${fmtMoney(b.total)}</div>` +
      (b.items.length ? b.items.map(e=>`<div style="display:flex; justify-content:space-between; gap:10px; padding:5px 0; border-bottom:1px solid rgba(128,128,128,.25); font-size:13px;"><span><span class="micro">${escapeHtml(e.category)}</span> · ${escapeHtml(e.desc || '—')}</span><strong style="white-space:nowrap;">${fmtMoney(e.amount)}</strong></div>`).join('') : '<div class="micro">Sem despesas neste dia.</div>');
  } else detail = '<div class="micro">Toca numa barra para ver o que gastaste nesse dia.</div>';
  box.innerHTML = `
    <div class="dnav">
      ${btn(-1, idx===0)}
      <select id="daily-cycle-select">${cycles.map((c,i)=>`<option value="${i}" ${i===idx?'selected':''}>${lbl(c)}</option>`).join('')}</select>
      ${btn(1, idx===cycles.length-1)}
    </div>
    <div class="dchips">
      ${chip('Total <strong>' + fmtMoney(total) + '</strong>')}${chip('Média/dia <strong>' + fmtMoney(avg) + '</strong>')}${chip('Maior dia <strong>' + fmtMoney(max>1||total>0?max:0) + '</strong>')}
    </div>
    <div style="height:160px; display:flex; align-items:flex-end; gap:2px; border-bottom:1px solid rgba(128,128,128,.4);">${bars}</div>
    <div style="display:flex; gap:2px; margin-top:3px;">${labels}</div>
    <div style="margin:10px 0;">${legend}</div>
    <div style="${dailyDay ? 'min-height:120px;' : ''}">${detail}</div>`;
  box.querySelector('#daily-cycle-select').addEventListener('change', ev=>{ dailyCycleIdx = Number(ev.target.value); dailyDay = null; renderDailySpend(); });
  box.querySelectorAll('[data-daily-nav]').forEach(b=> b.addEventListener('click', ()=>{ dailyCycleIdx = idx + Number(b.getAttribute('data-daily-nav')); dailyDay = null; renderDailySpend(); }));
  box.querySelectorAll('[data-day]').forEach(b=> b.addEventListener('click', ()=>{ const d = b.getAttribute('data-day'); if(!byDay[d].total) return; dailyDay = (dailyDay === d) ? null : d; renderDailySpend(); }));
}
function renderBankWarnings(){
  const warnings = computeBankWarnings();
  const html = warnings.length === 0
    ? '<div class="warn-ok">Sem avisos de bancos/contas este mês.</div>'
    : `<div class="warn-list">${warnings.map(w=>`<div class="warn-item"><span class="dot">●</span><span>${w}</span></div>`).join('')}</div>`;
  document.getElementById('bank-warnings-conjunto').innerHTML = html;
  const bwl = document.getElementById('bank-warnings-lancamentos'); if(bwl) bwl.innerHTML = html;
}

/* ======================= OVERSPEND MODAL ======================= */
let overspendQueue = [];
function queueOverspendPrompt(owner, amount){
  overspendQueue.push({owner, amount});
  if(overspendQueue.length === 1) showNextOverspendPrompt();
}
function showNextOverspendPrompt(){
  if(overspendQueue.length === 0) return;
  const { owner, amount } = overspendQueue[0];
  document.getElementById('overspend-modal-text').innerHTML =
    `${OWNER_LABEL[owner]} já gastou mais do que o orçamento pessoal definido este mês.<br><br>
     Vais retirar <strong>${fmtMoney(amount)}</strong> da poupança de ${OWNER_LABEL[owner]} para a conta à ordem.`;
  document.getElementById('overspend-modal').classList.add('show');
}

let salaryChoiceQueue = [];
function queueSalaryChoicePrompt(owner, mKey, candidates, category, storeKey){
  salaryChoiceQueue.push({ owner, mKey, candidates, category, storeKey });
  if(salaryChoiceQueue.length === 1) showNextSalaryChoicePrompt();
}
function showNextSalaryChoicePrompt(){
  if(salaryChoiceQueue.length === 0) return;
  const { owner, mKey, candidates, category, storeKey } = salaryChoiceQueue[0];
  document.getElementById('salary-choice-intro').innerHTML =
    `Encontrei <strong>${candidates.length} entradas de ${category}</strong> de ${OWNER_LABEL[owner]} em ${monthLabel(mKey)}. Só uma pode contar para os cálculos — qual é a certa?`;
  const optsContainer = document.getElementById('salary-choice-options');
  optsContainer.innerHTML = '';
  candidates.forEach(e=>{
    const btn = document.createElement('button');
    btn.className = 'btn secondary';
    btn.style.textAlign = 'left';
    btn.textContent = `${fmtMoney(e.amount)} — ${e.desc || '(sem descrição)'} ${e.generated ? '(recorrente)' : '(manual)'} · ${formatDatePT(e.date)}`;
    btn.addEventListener('click', ()=>{
      state.salaryChoice[owner] = state.salaryChoice[owner] || {};
      state.salaryChoice[owner][storeKey] = e.id;
      saveState();
      salaryChoiceQueue.shift();
      document.getElementById('salary-choice-modal').classList.remove('show');
      renderAll();
      setTimeout(showNextSalaryChoicePrompt, 200);
    });
    optsContainer.appendChild(btn);
  });
  document.getElementById('salary-choice-modal').classList.add('show');
}
document.getElementById('salary-choice-later').addEventListener('click', ()=>{
  salaryChoiceQueue.shift();
  document.getElementById('salary-choice-modal').classList.remove('show');
  setTimeout(showNextSalaryChoicePrompt, 200);
});
function checkOverspendForEntry(entry){
  if(entry.type !== 'despesa') return;
  if(entry.excludeFromBudget) return;
  if(LIVE_ACTUAL_BILL_CATEGORIES.has(entry.category)) return;
  if(entry.templateId){
    const tpl = state.recurring.find(t => t.id === entry.templateId);
    if(tpl && tpl.active && tpl.kind === 'despesa') return;
  }
  const mKey = entry.date.slice(0,7);
  if(mKey !== monthKey(new Date())) return;
  const owners = entry.owner === 'conjunto' ? ['afonso','leonor'] : [entry.owner];
  owners.forEach(owner=>{
    const spend = computeActualPersonalSpend(owner, mKey);
    const budget = (state.settings.personalBudget && state.settings.personalBudget[owner]) || 0;
    const excess = spend - budget;
    if(excess <= 0.001) return;
    const alreadyWithdrawn = state.transfers.filter(t=> t.fromOwner===owner && t.toOwner===owner && t.fromType==='poupanca' && t.toType==='corrente' && t.date.slice(0,7)===mKey).reduce((s,t)=>s+Number(t.amount||0),0);
    const owed = excess - alreadyWithdrawn;
    if(owed > 0.005) queueOverspendPrompt(owner, owed);
  });
}
document.getElementById('overspend-confirm').addEventListener('click', ()=>{
  const item = overspendQueue.shift();
  if(item){
    state.transfers.push({ id: uid(), date: todayISO(), fromOwner:item.owner, fromType:'poupanca', toOwner:item.owner, toType:'corrente', amount:item.amount, desc:'Levantamento automático — orçamento pessoal excedido', auto:true });
    saveState(); renderAll();
  }
  document.getElementById('overspend-modal').classList.remove('show');
  setTimeout(showNextOverspendPrompt, 200);
});
document.getElementById('overspend-cancel').addEventListener('click', ()=>{
  overspendQueue.shift();
  document.getElementById('overspend-modal').classList.remove('show');
  setTimeout(showNextOverspendPrompt, 200);
});

/* ======================= RENDER: DASHBOARD ======================= */
function renderLiquidityTiers(){
  const container = document.getElementById('liquidity-tiers-content');
  const bal = currentBalances();
  const corrente = bal.afonso_corrente + bal.leonor_corrente;
  const poupanca = bal.afonso_poupanca + bal.leonor_poupanca;
  const investimento = bal.afonso_investimento + bal.leonor_investimento;
  const hasProducts = state.investmentProducts.length > 0;
  container.innerHTML = `
    <div class="barlist" style="gap:14px;">
      <div>
        <strong style="color:var(--income);">Liquidez imediata — ${fmtMoney(corrente)}</strong>
        <div class="micro">Conta à Ordem. Usas hoje, sem esperar nada.</div>
      </div>
      <div>
        <strong style="color:var(--savings);">Liquidez de curto prazo — ${fmtMoney(poupanca)}</strong>
        <div class="micro">Poupança. Normalmente disponível em dias, sem penalização.</div>
      </div>
      <div>
        <strong style="color:var(--invest);">Capital comprometido — ${fmtMoney(investimento)}</strong>
        <div class="micro">Investimentos/PPR. Pode ter prazos, penalizações ou risco de mercado — ${hasProducts ? 'vê o detalhe por produto na tab Investimentos.' : 'adiciona os teus produtos na tab Investimentos para veres o detalhe por tipo.'}</div>
      </div>
    </div>
  `;
}
function renderSavingsComparison(owner){
  const history = computeSavingsComparisonHistory(owner, 6);
  const chartContainer = document.getElementById(`${owner}-savings-compare-chart`);
  const tableContainer = document.getElementById(`${owner}-savings-compare-table`);

  drawHoverChart(chartContainer, { labels:history.map(h=>monthLabel(h.mKey)), series:[
    {name:'Poupaste de verdade', color:'#1f8a5c', values:history.map(h=>h.actual), area:true, dots:true},
    {name:'Podias poupar', color:'#3d6f8e', values:history.map(h=>h.recommended), dash:true, dots:true} ],
    tipExtra:i=>{ const d=history[i].actual-history[i].recommended; return `<br><span style="color:${d>=0?'#8fe0b9':'#ff9a8f'}">Diferença: ${d>=0?'+':'−'}${fmtMoney(Math.abs(d))}</span>`; } });

  let html = `<table><thead><tr><th>Mês</th><th style="text-align:right;">Podias poupar</th><th style="text-align:right;">Poupaste de verdade</th><th style="text-align:right;">Diferença</th></tr></thead><tbody>`;
  history.forEach(h=>{
    const diff = h.actual - h.recommended;
    html += `<tr>
      <td>${monthLabel(h.mKey)}</td>
      <td class="num">${fmtMoney(h.recommended)}</td>
      <td class="num">${fmtMoney(h.actual)}</td>
      <td class="num ${diff>=0?'pos':'neg'}">${diff>=0?'+':''}${fmtMoney(diff)}</td>
    </tr>`;
  });
  html += '</tbody></table>';
  tableContainer.innerHTML = html;
}
function renderNetWorth(){
  const container = document.getElementById('networth-content');
  const houseValue = featOn('credito') ? (Number(state.mortgage.houseValue)||0) : 0;
  const hasLoan = hasLoanCfg();
  const debt = hasLoan ? computeCurrentMortgageDebt() : 0;
  const liquidity = householdTotal(currentBalances());
  if(houseValue <= 0 && !hasLoan){
    container.innerHTML = '<div class="empty">Preenche o "Valor de mercado da casa" na tab Crédito Habitação para veres isto.</div>';
    return;
  }
  const netWorth = liquidity + houseValue - debt;
  container.innerHTML = `
    <div class="grid grid-3">
      <div class="stat"><div class="lbl">Liquidez (contas, poupança, invest.)</div><div class="val">${fmtMoney(liquidity)}</div></div>
      <div class="stat"><div class="lbl">+ Valor da casa</div><div class="val pos">${fmtMoney(houseValue)}</div></div>
      <div class="stat"><div class="lbl">− Dívida do crédito</div><div class="val neg">${fmtMoney(debt)}</div></div>
    </div>
    <div class="stat" style="margin-top:12px;">
      <div class="lbl">Património líquido real</div>
      <div class="val gold" style="font-size:26px;">${fmtMoney(netWorth)}</div>
    </div>
  `;
}
// Os 50€ da CGD (linha "Gasolina" do checklist) contam para a categoria Gasolina nas listas do Painel,
// mas só depois de marcares o visto neste ciclo. Não entram no donut de Receitas & Despesas.
function cgdGasolinaExtra(){
  try{
    if(state.cgd.month !== monthKey(new Date()) || !state.cgd.checked['cgd-1']) return 0;
    const it = state.cgd.items.find(x=>x.id==='cgd-1');
    return it ? (Number(it.amount)||0) : 0;
  }catch(e){ return 0; }
}
function withCgdGasolina(byCategory){
  const extra = cgdGasolinaExtra();
  if(!extra) return byCategory;
  const out = Object.assign({}, byCategory || {});
  out['Gasolina'] = (out['Gasolina']||0) + extra;
  return out;
}
function renderCategoryBreakdown(containerId, byCategory){
  const container = document.getElementById(containerId);
  const entries = Object.entries(byCategory || {}).filter(([,v]) => v > 0.01).sort((a,b) => b[1]-a[1]);
  if(entries.length === 0){
    container.innerHTML = '<div class="empty">Ainda não há despesas registadas este mês.</div>';
    return;
  }
  const max = entries[0][1];
  const colors = ['var(--expense)','var(--savings)','var(--invest)','var(--income)','#C99A5B','#8E7CC3','#5B9BC9','#C95B8B'];
  let html = '<div class="barlist">';
  entries.forEach(([cat, amt], i)=>{
    const pct = Math.max(3, (amt/max)*100);
    html += `<div class="brow"><span class="name">${escapeHtml(cat)}</span><div class="track"><div class="fill" style="width:${pct}%; background:${colors[i % colors.length]};"></div></div><span class="amt">${fmtMoney(amt)}</span></div>`;
  });
  html += '</div>';
  container.innerHTML = html;
}
function liveBalances(){
  const b = Object.assign({}, currentBalances());
  { const sn=leoSnap(); if(sn) b[accKey('leonor','corrente')] = Number(sn.corrente)||0; }
  OWNERS.forEach(o=>{ b[accKey(o,'poupanca')] = savingsBreakdown(o).total;
    const ps=(state.investmentProducts||[]).filter(p=>p.owner===o && p.type!=='Depósito a prazo' && p.type!=='Certificados de Aforro');
    if(ps.length) b[accKey(o,'investimento')] = ps.reduce((t,p)=>t+(Number(p.currentValue)||0),0);
  });
  return b;
}
function renderDashboard(){
  const bal = liveBalances();
  const tl = computeBalancesTimeline();

  document.getElementById('hero-afonso-total').textContent = fmtMoney(ownerTotal(bal,'afonso'));
  const afonsoAccounts = [
    { label:'Conta à ordem', value: bal.afonso_corrente, color:'#e34948' },
    { label:'Poupança', value: bal.afonso_poupanca, color:'#eda100', sv:'afonso' },
    { label:'Investimentos', value: bal.afonso_investimento, color:'#2a78d6', iv:'afonso' },
  ];
  document.getElementById('afonso-hero-legend').innerHTML = buildCompositionLegend(afonsoAccounts, [{label:'Certificados de Aforro', value:caValueOf('afonso'), color:CA_EXTRA_COLOR}]);
  document.getElementById('afonso-hero-composition').innerHTML = buildCompositionBar(afonsoAccounts);

  document.getElementById('hero-leonor-total').textContent = fmtMoney(ownerTotal(bal,'leonor'));
  const leonorAccounts = [
    { label:'Conta à ordem', value: bal.leonor_corrente, color:'#e34948' },
    { label:'Poupança', value: bal.leonor_poupanca, color:'#eda100', sv:'leonor' },
    { label:'Investimentos', value: bal.leonor_investimento, color:'#2a78d6', iv:'leonor' },
  ];
  document.getElementById('leonor-hero-legend').innerHTML = buildCompositionLegend(leonorAccounts, [{label:'Certificados de Aforro', value:caValueOf('leonor'), color:CA_EXTRA_COLOR}]);
  document.getElementById('leonor-hero-composition').innerHTML = buildCompositionBar(leonorAccounts);

  document.getElementById('hero-conjunto-total').textContent = fmtMoney(householdTotal(bal));
  document.getElementById('hero-conjunto-total').style.cursor = 'pointer'; document.getElementById('hero-conjunto-total').title = 'Ver quanto cada um tem';
  const conjuntoAccounts = [
    { label:'Contas à ordem', value: bal.afonso_corrente + bal.leonor_corrente, color:'#e34948' },
    { label:'Poupado (ambos)', value: bal.afonso_poupanca + bal.leonor_poupanca, color:'#eda100' },
    { label:'Investido (ambos)', value: bal.afonso_investimento + bal.leonor_investimento, color:'#2a78d6' },
  ];
  document.getElementById('conjunto-hero-legend').innerHTML = buildCompositionLegend(conjuntoAccounts, [{label:'Certificados de Aforro', value:caValueOf('todos'), color:CA_EXTRA_COLOR}]);
  document.getElementById('conjunto-hero-composition').innerHTML = buildCompositionBar(conjuntoAccounts);

  const nowKey = monthKey(new Date());
  const aggH = computeMonthlyAggregatesHousehold();

  OWNERS.forEach(owner=>{
    renderSavingsAdvice(owner);
    renderMoneyFlowRing(owner);
    renderReceivable(owner);
    renderReceivableTotal(owner);
    if(owner === 'afonso') renderCgdPanel();

    { const rows=tl.slice(-24); drawHoverChart(document.getElementById(`${owner}-chart`), { labels:rows.map(r=>monthLabel(r.month)), series:[{name:'Património', color: owner==='afonso'?'#3d6f8e':'#b0627f', values:rows.map(r=>ownerTotal(r,owner)), area:true}] }); }
  });

  renderPulse(aggH);
  { const rows=tl.slice(-24); drawHoverChart(document.getElementById('dashboard-chart'), { labels:rows.map(r=>monthLabel(r.month)), series:[{name:'Património do casal', color:'#1f8a5c', values:rows.map(r=>householdTotal(r)), area:true}] }); }
  renderBankWarnings();
  renderSavingsComparison('afonso');
  renderSavingsComparison('leonor');
  renderNetWorth();
  renderLiquidityTiers();
  renderGastoPessoalChart();

  const mKeyNow = monthKey(new Date());
  renderCategoryBreakdown('afonso-category-breakdown', withCgdGasolina((computeMonthlyAggregatesOwner('afonso')[mKeyNow]||{}).byCategory));
  renderCategoryBreakdown('leonor-category-breakdown', (computeMonthlyAggregatesOwner('leonor')[mKeyNow]||{}).byCategory);
  renderCategoryBreakdown('conjunto-category-breakdown', withCgdGasolina((computeMonthlyAggregatesHousehold()[mKeyNow]||{}).byCategory));
}

function renderReembolsoHistory(){
  const container = document.getElementById('reembolso-history');
  const rows = state.entries
    .filter(e => e.autoReembolso)
    .sort((a,b)=> b.date.localeCompare(a.date));
  if(rows.length === 0){
    container.innerHTML = '<div class="empty">Ainda não há nenhum pagamento confirmado.</div>';
    return;
  }
  let html = `<table><thead><tr><th>Data</th><th>De</th><th>Para</th><th>Referente a</th><th style="text-align:right;">Valor</th><th></th></tr></thead><tbody>`;
  rows.forEach(e=>{
    html += `<tr>
      <td>${formatDatePT(e.date)}</td>
      <td><span class="tag ${e.reembolsoFrom==='afonso'?'tag-afonso':'tag-leonor'}">${OWNER_LABEL[e.reembolsoFrom]}</span></td>
      <td><span class="tag ${e.owner==='afonso'?'tag-afonso':'tag-leonor'}">${OWNER_LABEL[e.owner]}</span></td>
      <td>${e.reembolsoMonth ? monthLabel(e.reembolsoMonth) : '—'}</td>
      <td class="num pos">${fmtMoney(e.amount)}</td>
      <td><div class="row-actions"><button class="icon-btn" data-undo-reembolso="${e.id}">Desfazer</button></div></td>
    </tr>`;
  });
  html += '</tbody></table>';
  container.innerHTML = html;

  container.querySelectorAll('[data-undo-reembolso]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = btn.getAttribute('data-undo-reembolso');
      const entry = state.entries.find(e=>e.id===id);
      if(!entry) return;
      state.entries = state.entries.filter(e=>e.id !== id);
      // Se este pagamento era o do ciclo atual, reabre o ciclo (volta a ficar por receber).
      OWNERS.forEach(owner=>{
        const cycle = state.receivableCycles[owner].current;
        if(cycle){
          const pi = (cycle.payments || []).findIndex(p => p.id === id);
          if(pi >= 0){ cycle.paidSoFar = Math.max(0, (cycle.paidSoFar||0) - cycle.payments[pi].amount); cycle.payments.splice(pi,1); }
          if(cycle.paidEntryId === id){ cycle.paid = false; cycle.paidEntryId = null; cycle.paidDate = null; }
        }
      });
      saveState();
      renderAll();
      showToast('Pagamento desfeito — a receita foi removida.');
    });
  });
}

// O HTML do cartão "A receber", sem tocar no DOM (assim pode ser testado à parte).
function buildReceivableCardHtmlBase(owner){
  const cycle0 = state.receivableCycles[owner].current;
  // Tudo o que está por pagar (ciclo em aberto + faturas novas) aparece somado num só total.
  const cycle = (cycle0 && !cycle0.paid) ? Object.assign({}, cycle0, { items: cycle0.items.concat(receivableLiveItems(owner)) }) : cycle0;
  const other = otherOwnerOf(owner);
  const otherName = OWNER_LABEL[other];
  const otherWithArticle = (other === 'leonor' ? 'A ' : 'O ') + otherName;
  const otherTag = `<strong class="${other==='afonso'?'tag-afonso':'tag-leonor'}">${otherName}</strong>`;
  if(!cycle){
    return `<div class="warn-ok">Ainda não há nenhum ciclo. Clica em "Já recebi: Salário" para calcular o que ${otherTag} te deve.</div>`;
  }
  const monthsLabel = cycleMonthsLabel(cycle);
  if(cycle.paid){
    return `<div class="warn-ok">${otherWithArticle}, para o mês ${monthsLabel}, já pagou. Para iniciar novo ciclo, clica em "Já recebi"!</div>` +
      (cycle.paidEntryId ? `<div style="margin-top:10px;"><button class="btn small secondary" data-receivable-undo="${owner}">Ups, foi engano</button></div>` : '');
  }
  const total = cycleTotal(cycle);
  if(total <= 0.005){
    return `<div class="warn-ok">Nada a receber ${other === 'leonor' ? 'da ' : 'do '}${otherName} neste ciclo (${monthsLabel}). Para iniciar novo ciclo, clica em "Já recebi".</div>`;
  }
  const groupHtml = ['fixas','variaveis','seguros'].map(group=>{
    const label = RECEIVABLE_GROUPS[group].label;
    const gTotal = cycleGroupTotal(cycle, group);
    const items = cycle.items.filter(i => i.group === group);
    const detail = items.length
      ? items.map(i => i.kind === 'renda'
          ? `Renda de ${monthLabel(i.month)}: ${fmtMoney(i.amount)}`
          : `${escapeHtml(i.category)} (${formatDatePT(i.date)})${i.offset ? ' pago por ti, a abater' : ''}: ${fmtMoney(i.amount)}`).join(' · ')
      : `Nada de ${label} neste ciclo.`;
    return `<div class="allowance-row"><span>${label}</span><span class="num ${gTotal > 0.005 ? 'gold' : ''}">${fmtMoney(gTotal)}</span></div>
      <div class="micro" style="margin:-2px 0 10px 0;">${detail}</div>`;
  }).join('');
  return `
    <p style="margin:0 0 10px 0; font-size:14px;"><strong>A receber</strong> de ${otherTag}, referente a ${monthsLabel}:</p>
    ${groupHtml}
    ${cycle.paidSoFar > 0.005 ? `<div class="allowance-row"><span>Já pago</span><span class="num">-${fmtMoney(cycle.paidSoFar)}</span></div>` : ''}
    <div class="allowance-row total"><span>Em falta</span><span class="num gold">${fmtMoney(total)}</span></div>
    <div style="height:8px;"></div>
    <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
      <span class="micro" style="margin-right:4px;">Já pagou?</span>
      <button class="btn small secondary" data-receivable-no="${owner}">Não</button>
      <button class="btn small" data-receivable-yes="${owner}">Sim</button>
    </div>`;
}
// O cartão mostra sempre, por baixo do ciclo fixo, o que se está a acumular para o PRÓXIMO ciclo —
// com as mesmas regras do clique em "Já recebi" (só a fatura mais recente de cada categoria, só o
// que ainda não foi incluído num ciclo, e a Renda do Afonso a entrar nesse clique).
function buildReceivableLiveHtml(owner){
  const c0 = state.receivableCycles[owner].current;
  if(c0 && !c0.paid) return '';
  const items = receivableLiveItems(owner);
  const total = items.reduce((a,b)=>a+b.amount,0);
  const lines = items.map(i => i.kind === 'renda' ? `Renda de ${monthLabel(i.month)}: ${fmtMoney(i.amount)}` : `${escapeHtml(i.category)} (${formatDatePT(i.date)}): ${fmtMoney(i.amount)}`);
  return `<div style="margin-top:14px; padding-top:12px; border-top:1px dashed var(--border);">
    <div class="allowance-row"><span><strong>Por receber (novo saldo)</strong></span><span class="num ${total > 0.005 ? 'gold' : ''}">${fmtMoney(total)}</span></div>
    <div class="micro" style="margin:-2px 0 6px 0;">${lines.length ? lines.join(' · ') : 'Ainda não lançaste faturas conjuntas pagas por ti desde o último ciclo.'}</div>
    <p class="helptext" style="margin:4px 0 0 0;">Atualiza sozinho sempre que lanças uma fatura conjunta. Conta só a mais recente de cada categoria e passa a valer no próximo "Já recebi: Salário".</p>
  </div>`;
}
function buildReceivableCardHtml(owner){
  return buildReceivableCardHtmlBase(owner) + buildReceivableLiveHtml(owner);
}
function renderReceivableTotal(owner){
  const container = document.getElementById(`${owner}-receivable-total`);
  if(!container) return;
  let html = '';
  let total = 0;
  ['fixas','variaveis','seguros'].forEach(group=>{
    const amt = receivableOwed(owner, group);
    total += amt;
    html += `<div class="allowance-row"><span>${RECEIVABLE_GROUPS[group].label}</span><span class="num">${fmtMoney(amt)}</span></div>`;
  });
  html += `<div class="allowance-row" style="border-top:1px solid var(--border); margin-top:8px; padding-top:8px; font-weight:600;"><span>Total</span><span class="num gold">${fmtMoney(total)}</span></div>`;
  container.innerHTML = html;
}
function renderReceivable(owner){
  const container = document.getElementById(`${owner}-receivable`);
  const other = otherOwnerOf(owner);

  let mortgageHtml = '';
  if(isMortgageActiveNow() && state.mortgage.payer === owner){
    const amortizationOwed = computeMortgageMonthlyExtraForOwner(other);
    const total = receivableOwed(owner, 'fixas') + receivableOwed(owner, 'variaveis') + receivableOwed(owner, 'seguros') + amortizationOwed;
    mortgageHtml = `
      <hr style="border:none; border-top:1px solid var(--border); margin:14px 0;">
      <div class="grid grid-2">
        <div class="stat"><div class="lbl">A receber (amortização extra)</div><div class="val" style="color:var(--invest);">${fmtMoney(amortizationOwed)}</div></div>
        <div class="stat"><div class="lbl">Total a receber (tudo)</div><div class="val gold">${fmtMoney(total)}</div></div>
      </div>
      <p class="helptext" style="margin-top:8px;">A parte de ${OWNER_LABEL[other]} na amortização extra do crédito este mês, com base na recorrência de poupança dela.</p>
    `;
  }

  container.innerHTML = `<div>${buildReceivableCardHtml(owner)}</div>${mortgageHtml}`;

  container.querySelectorAll('[data-receivable-no]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      showToast('Ok — o valor mantém-se por receber.');
    });
  });
  container.querySelectorAll('[data-receivable-yes]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const o = btn.getAttribute('data-receivable-yes');
      const prevC = state.receivableCycles[o].current;
      startReceivableCycle(o, todayISO(), null, 'merge'); // junta as faturas novas ao saldo em aberto
      if(prevC && prevC.paid && !state.receivableCycles[o].current) return;
      const rem = cycleTotal(state.receivableCycles[o].current);
      const ov = document.createElement('div');
      ov.className = 'modal-overlay show';
      ov.innerHTML = `<div class="modal-box" style="max-width:380px;"><div class="modal-title">Quanto recebeste de ${OWNER_LABEL[o==='afonso'?'leonor':'afonso']}?</div>
        <div class="modal-body"><div style="position:relative;"><input type="number" inputmode="decimal" step="any" min="0" id="rcv-amt" value="${rem.toFixed(2)}" style="width:100%;font-size:26px;font-weight:700;padding:14px 44px 14px 16px;border-radius:14px;"><span style="position:absolute;right:16px;top:50%;transform:translateY(-50%);font-size:20px;color:#6b7a90;">€</span></div></div>
        <div class="modal-actions"><button class="btn secondary" data-x>Cancelar</button><button class="btn secondary" data-zero>Já não devo nada</button><button class="btn" data-ok style="background:#2a78d6;color:#fff;">Confirmar</button></div></div>`;
      document.body.appendChild(ov);
      ov.querySelector('[data-x]').onclick = () => ov.remove();
      ov.querySelector('[data-zero]').onclick = () => { ov.querySelector('#rcv-amt').value = '0'; ov.querySelector('[data-ok]').click(); };
      ov.querySelector('[data-ok]').onclick = () => {
        const v = parseFloat(String(ov.querySelector('#rcv-amt').value).replace(',','.'));
        if(!(v >= 0)){ showToast('Indica o valor recebido.'); return; }
        if(v < 0.005){ const cy = state.receivableCycles[o].current; if(cy){ cy.paidSoFar = (cy.paidSoFar||0) + cycleTotal(cy); cy.paid = true; cy.paidDate = todayISO(); } ov.remove(); saveState(); renderAll(); showToast('Ciclo fechado sem registar receita.'); return; }
        const entry = confirmReceivablePaid(o, v);
        ov.remove();
        if(!entry) return;
        saveState(); renderAll();
        showToast('Pagamento registado na conta à ordem.');
      };
    });
  });
  container.querySelectorAll('[data-receivable-undo]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const o = btn.getAttribute('data-receivable-undo');
      undoReceivablePaid(o);
      saveState();
      renderAll();
      showToast('Voltámos atrás — o valor está de novo por receber (e a receita registada foi removida).');
    });
  });
}
function renderIncomeConfirmButtons(owner){
  const offsetSourceTemplateIds = new Set(state.recurring.filter(t => t.active && t.offsetTemplateId).map(t => t.offsetTemplateId));
  const relevantTemplates = state.recurring.filter(t => t.active && t.kind==='receita' && t.owner===owner && !offsetSourceTemplateIds.has(t.id));
  // O salário do Afonso tem o seu próprio painel (Caixa Geral de Depósitos) mais abaixo — não
  // mostra aqui o botão genérico "Já recebi", para não haver dois sítios a fazer a mesma coisa.
  const cats = [...new Set(relevantTemplates.map(t => t.category))]
    .filter(cat => !(owner === 'afonso' && cat === 'Salário'));
  if(cats.length === 0){
    return '';
  }
  return cats.map(cat =>
    `<button class="btn small" style="background:var(--income); color:#FFFFFF; margin-right:6px; margin-bottom:6px;" data-salario-recebido="${owner}|${escapeHtml(cat)}">Já recebi: ${escapeHtml(cat)}</button>`
  ).join('');
}
function computeCgdRemainder(){
  const sumItems = state.cgd.items.reduce((s,it)=> s + (Number(it.amount)||0), 0);
  return Math.max(0, (Number(state.cgd.salaryAmount)||0) - sumItems);
}
let cgdPanelOpen = false;
function cgdCancelSalary(silent){
    const snap = state.cgd.previousSnapshot;
    if(!silent) snapUndo();
    if(!snap){
      if(state.cgd.transferEntryId) state.entries = state.entries.filter(x=>x.id !== state.cgd.transferEntryId);
      if(state.cgd.phase2 && state.cgd.phase2.entryId) state.entries = state.entries.filter(x=>x.id !== state.cgd.phase2.entryId);
      state.cgd.transferEntryId = null; state.cgd.transferred = false; state.cgd.phased = false; state.cgd.phase2 = null;
      state.cgd.salaryAmount = 0; state.cgd.month = null; state.cgd.checked = {};
      const prev = state.entries.filter(e=>e.type==='receita' && e.owner==='afonso' && e.category==='Salário' && !e.salaryPhase2).map(e=>e.date).sort().pop();
      const lic = state.settings.lastIncomeConfirmedDate.afonso;
      if(prev) Object.keys(lic).forEach(c=>{ lic[c] = prev; });
      if(!silent){ saveState(); renderAll(); showToast('Lançamento do salário cancelado.', true); }
      return true;
    }
    if(state.cgd.transferEntryId) state.entries = state.entries.filter(x=>x.id !== state.cgd.transferEntryId);
    state.cgd.transferEntryId = null;
    state.cgd.salaryAmount = snap.salaryAmount;
    state.cgd.templateId = snap.templateId;
    state.cgd.month = snap.month;
    state.cgd.checked = snap.checked;
    state.cgd.transferred = snap.transferred;
    if(state.cgd.phase2 && state.cgd.phase2.entryId) state.entries = state.entries.filter(x=>x.id !== state.cgd.phase2.entryId);
    state.cgd.phased = !!snap.phased; state.cgd.phase2 = snap.phase2 || null;
    state.settings.lastIncomeConfirmedDate.afonso = snap.lastIncomeConfirmedDate;
    if(snap.receivableCycle) state.receivableCycles.afonso = snap.receivableCycle;
    state.cgd.previousSnapshot = null;
    if(!silent){ saveState(); renderAll(); showToast('Lançamento do salário cancelado — voltaste ao ciclo anterior.', true); }
    return true;
}
function cgdEntryRemoved(entry){
  if(entry.confirmUndo && entry.type === 'receita'){
    const cur = (state.settings.lastIncomeConfirmedDate[entry.owner] || {})[entry.category];
    if(cur === entry.date){
      state.settings.lastIncomeConfirmedDate[entry.owner] = entry.confirmUndo.lic;
      if(entry.confirmUndo.rc) state.receivableCycles[entry.owner] = entry.confirmUndo.rc;
    }
  }
  if(entry.type !== 'receita' || entry.owner !== 'afonso') return;
  const cgdActive = state.cgd.salaryAmount > 0 && state.cgd.month === monthKey(new Date(entry.date + 'T12:00:00'));
  const isTransfer = entry.id === state.cgd.transferEntryId || (cgdActive && entry.category === 'Salário' && !entry.salaryPhase2 && (entry.generated || state.cgd.transferred));
  if(isTransfer){
    state.cgd.transferred = false; state.cgd.transferEntryId = null;
    if(!cgdCancelSalary(true)){
      state.cgd.salaryAmount = 0; state.cgd.month = null; state.cgd.phased = false; state.cgd.phase2 = null;
      const prev = state.entries.filter(e=>e.type==='receita' && e.owner==='afonso' && e.category==='Salário' && !e.salaryPhase2 && e.id!==entry.id).map(e=>e.date).sort().pop();
      const lic = state.settings.lastIncomeConfirmedDate.afonso;
      if(prev) Object.keys(lic).forEach(c=>{ lic[c] = prev; });
    }
  }
  const p2 = state.cgd.phase2;
  if(p2 && (p2.entryId === entry.id)) state.cgd.phase2 = null;
}
function renderCgdPanel(){
  const container = document.getElementById('afonso-cgd-panel');
  if(!container) return;
  const mKey = monthKey(new Date());
  const hasSalaryThisMonth = state.cgd.month === mKey && state.cgd.salaryAmount > 0;
  if(container.parentElement) container.parentElement.style.display = hasSalaryThisMonth ? '' : 'none';
  const remainder = computeCgdRemainder();
  const itemsHtml = state.cgd.items.map(it => `
    <div class="allowance-row" style="align-items:center; gap:8px;">
      <label style="display:flex; align-items:center; gap:8px; flex:1; cursor:pointer;">
        <input type="checkbox" data-cgd-check="${it.id}" ${state.cgd.checked[it.id] ? 'checked' : ''} ${hasSalaryThisMonth ? '' : 'disabled'}>
        <input type="text" data-cgd-name="${it.id}" value="${escapeHtml(it.name)}" style="background:transparent; border:none; color:var(--text); font-size:13px; padding:2px 0; width:150px;">
      </label>
      <input type="number" data-cgd-amount="${it.id}" value="${it.amount}" step="0.01" min="0" style="width:90px; text-align:right; font-family:var(--font-mono); font-size:13px;">
      <span style="width:14px; text-align:center;">€</span>
    </div>
  `).join('');
  const bizPend = bizList().filter(b=>b.pend>0.004);
  const bizSectionHtml = bizPend.length ? `<div class="biz-box"><div class="cgd-title" style="margin-bottom:6px;">Business trips a receber · ${fmtMoney(bizPend.reduce((a,b)=>a+b.pend,0))}</div>
    <p class="micro" style="margin:0 0 8px;">Escreve por cima o valor que realmente recebeste e carrega em “Recebi”.</p>
    ${bizPend.map(b=>`<div class="allowance-row" style="align-items:center; gap:8px;"><span style="flex:1;">${escapeHtml(b.name)}</span>
      <input type="number" step="0.01" min="0" data-biz-amt="${escapeHtml(b.name)}" value="${b.pend}" style="width:90px; text-align:right; font-family:var(--font-mono); font-size:13px;"><span style="width:14px; text-align:center;">€</span>
      <button type="button" class="btn small" data-biz-recv="${escapeHtml(b.name)}">Recebi</button></div>`).join('')}</div>` : '';
  const doneNote = state.cgd.transferred ? '✓ já transferido' : ('sobra ' + fmtMoney(remainder) + ' para transferir');
  container.innerHTML = !hasSalaryThisMonth
    ? `<div class="cgd-row"><span class="cgd-t"><strong>Caixa Geral de Depósitos</strong> <span class="micro">conta só para o salário</span></span>
         <button class="btn small" style="background:var(--income); color:#FFFFFF;" data-cgd-salario title="Confirma quando o salário cair na CGD: o checklist reinicia-se e começa um novo ciclo.">Já recebi: Salário</button></div>`
    : `<details class="cgd-d" ${cgdPanelOpen ? 'open' : ''}>
         <summary><span class="cgd-t">✓ <strong>${state.cgd.phased ? 'Salário fase 1 recebido na CGD' : 'Salário recebido na CGD'}</strong></span><span class="micro cgd-sum">${doneNote}</span></summary>
         <div class="cgd-body">
         <div class="cgd-title">Salário de ${monthLabel(state.cgd.month || mKey)}</div>
         <div class="allowance-row cgd-sal" style="align-items:center; gap:8px;"><span style="flex:1; display:flex; align-items:center; gap:6px;">Recebido <p class="helptext" >Marca cada saída à medida que a pagas na realidade — é só para acompanhares, não afeta nenhum cálculo. Os valores são editáveis e ficam guardados para os próximos meses.</p></span><input type="number" data-cgd-salary value="${state.cgd.salaryAmount}" step="0.01" min="0" style="width:110px; text-align:right; font-family:var(--font-mono); font-size:13px; color:var(--income);"><span style="width:14px; text-align:center;">€</span></div>
         ${bizSectionHtml}
         ${itemsHtml}
         <hr style="border:none; border-top:1px solid var(--border); margin:12px 0;">
         ${state.cgd.transferred
           ? `<div class="warn-ok" style="margin-top:10px;">✓ Já transferiste este mês — o botão volta a ficar disponível quando confirmares o salário do mês seguinte.</div>`
           : `<button class="btn small" style="margin-top:10px;" data-cgd-transfer>Transferir ${fmtMoney(remainder)} para o ActivoBank</button>`
         }
         <button type="button" class="btn secondary cgd-close" data-cgd-close>Fechar</button>
         ${true ? `<button type="button" class="btn secondary cgd-cancel" data-cgd-undo-salario>${state.cgd.phased ? 'Cancelar lançamento do salário (fase 1' + (state.cgd.phase2 ? ' e 2' : '') + ')' : 'Cancelar lançamento do salário'}</button>` : ''}
         </div>
       </details>`;
  const cgdDet = container.querySelector('details.cgd-d');
  if(cgdDet){ cgdDet.addEventListener('toggle', ()=>{ cgdPanelOpen = cgdDet.open; });
    cgdDet.addEventListener('click', ev=>{ if(ev.target === cgdDet) cgdDet.open = false; });
    const cl = cgdDet.querySelector('[data-cgd-close]'); if(cl) cl.addEventListener('click', ()=>{ cgdDet.open = false; }); }
  container.querySelectorAll('[data-biz-recv]').forEach(btn=>btn.addEventListener('click', ()=>{
    const name = btn.getAttribute('data-biz-recv');
    const inp = [...container.querySelectorAll('[data-biz-amt]')].find(i=>i.getAttribute('data-biz-amt')===name);
    cgdPanelOpen = true; bizReceive(name, parseFloat(inp && inp.value));
  }));
  const btnSalario = container.querySelector('[data-cgd-salario]');
  const doConfirm = (phasedAmount, plainAmount)=>{
    const runConfirm = (mode)=>{
      const clickDate = todayISO();
      const prevClick = state.settings.lastIncomeConfirmedDate.afonso['Salário'] || null;
      // Guarda o estado anterior antes de mudar nada (inclui o cartão "A receber"), para o botão
      // "Desfazer" poder repor tudo exatamente como estava.
      state.cgd.previousSnapshot = {
        salaryAmount: state.cgd.salaryAmount,
        templateId: state.cgd.templateId,
        month: state.cgd.month,
        checked: { ...state.cgd.checked },
        transferred: state.cgd.transferred,
        phased: state.cgd.phased, phase2: state.cgd.phase2 ? { ...state.cgd.phase2 } : null,
        lastIncomeConfirmedDate: { ...state.settings.lastIncomeConfirmedDate.afonso },
        receivableCycle: JSON.parse(JSON.stringify(state.receivableCycles.afonso)),
      };
      const tpl = state.recurring.find(t => t.active && t.kind==='receita' && t.owner==='afonso' && t.category==='Salário');
      state.cgd.salaryAmount = (phasedAmount != null) ? phasedAmount : ((plainAmount != null) ? plainAmount : (tpl ? templateAmountForMonth(tpl, mKey) : 0));
      state.cgd.phased = (phasedAmount != null);
      state.cgd.phase2 = null;
      state.cgd.templateId = tpl ? tpl.id : null;
      state.cgd.month = mKey;
      state.cgd.checked = {};
      state.cgd.transferred = false; state.cgd.transferEntryId = null;
      // Um novo salário = um novo ciclo. Avança a data de confirmação de TODAS as categorias de
      // receita do Afonso para hoje, para "Gastos fixos", "Gasto pessoal" e "Deves colocar nas
      // poupanças" recomeçarem com o ciclo novo.
      Object.keys(state.settings.lastIncomeConfirmedDate.afonso).forEach(cat=>{
        state.settings.lastIncomeConfirmedDate.afonso[cat] = clickDate;
      });
      state.settings.lastIncomeConfirmedDate.afonso['Salário'] = clickDate;
      // E calcula, uma vez, o que a Leonor te deve neste ciclo novo.
      const monthly = cycleMode() === 'month';
      if(!monthly) startReceivableCycle('afonso', clickDate, prevClick, mode);
      const owed = monthly ? 0 : cycleTotal(state.receivableCycles.afonso.current);
      saveState();
      cgdPanelOpen = true;
      renderAll();
      showToast(monthly ? 'Salário registado na CGD.' : ('Salário confirmado na CGD — novo ciclo iniciado.' + (owed > 0.005 ? ` ${OWNER_LABEL.leonor} deve-te ${fmtMoney(owed)}.` : '')));
    };
    if(cycleMode() !== 'month' && receivableNeedsDecision('afonso')){
      askReceivableDecision('afonso', decision => { if(decision !== 'cancel') runConfirm(decision); });
    } else {
      runConfirm('replace');
    }
  };
  window.__cgdConfirm = doConfirm;
  if(btnSalario) btnSalario.addEventListener('click', ()=>{
    document.getElementById('sp-step1').style.display = ''; document.getElementById('sp-step2').style.display = 'none';
    document.getElementById('salphase-modal').classList.add('show');
  });
  const btnUndoSalario = container.querySelector('[data-cgd-undo-salario]');
  if(btnUndoSalario) btnUndoSalario.addEventListener('click', ()=>{ cgdCancelSalary(); });
  const salInp = container.querySelector('[data-cgd-salary]');
  if(salInp) salInp.addEventListener('change', ()=>{
    state.cgd.salaryAmount = Math.max(0, Number(salInp.value)||0);
    saveState(); renderCgdPanel();
  });
  container.querySelectorAll('[data-cgd-check]').forEach(cb=>{
    cb.addEventListener('change', ()=>{
      const id = cb.getAttribute('data-cgd-check');
      state.cgd.checked[id] = cb.checked;
      saveState();
      if(id === 'cgd-1'){ const mk = monthKey(new Date()); renderCategoryBreakdown('afonso-category-breakdown', withCgdGasolina((computeMonthlyAggregatesOwner('afonso')[mk]||{}).byCategory)); renderCategoryBreakdown('conjunto-category-breakdown', withCgdGasolina((computeMonthlyAggregatesHousehold()[mk]||{}).byCategory)); }
    });
  });
  container.querySelectorAll('[data-cgd-name]').forEach(inp=>{
    inp.addEventListener('change', ()=>{
      const id = inp.getAttribute('data-cgd-name');
      const it = state.cgd.items.find(x=>x.id===id);
      if(it){ it.name = inp.value.trim() || it.name; saveState(); renderCgdPanel(); }
    });
  });
  container.querySelectorAll('[data-cgd-amount]').forEach(inp=>{
    inp.addEventListener('change', ()=>{
      const id = inp.getAttribute('data-cgd-amount');
      const it = state.cgd.items.find(x=>x.id===id);
      if(it){ it.amount = Math.max(0, Number(inp.value)||0); saveState(); renderCgdPanel(); }
    });
  });
  const btnTransfer = container.querySelector('[data-cgd-transfer]');
  if(btnTransfer) btnTransfer.addEventListener('click', ()=>{
    const amt = computeCgdRemainder();
    const entry = {
      id: uid(), type: 'receita', date: todayISO(), owner: 'afonso',
      category: 'Salário', amount: amt, desc: 'Transferência CGD para ActivoBank',
      essential: false, immediate: true, generated: true, templateId: state.cgd.templateId || undefined
    };
    state.entries.push(entry);
    state.cgd.transferred = true; state.cgd.transferEntryId = entry.id;
    state.settings.lastIncomeConfirmedDate.afonso['Salário'] = todayISO();
    saveState();
    renderAll();
    showToast(`+${fmtMoney(amt)} somados à conta à ordem (ActivoBank).`);
  });
}
function buildLeaderDonutDesk(segments, opts){
  opts = opts || {};
  const total = segments.reduce((s,x)=>s+Math.max(0,x.value),0) || 1;
  const r = 68, strokeW = opts.strokeW || 20, rOuter = r + strokeW/2, circ = 2*Math.PI*r;
  const fontSize = 12, charW = fontSize*0.62;
  const textOf = x => {
    const main = `${x.label} ${fmtMoney(Math.max(0,x.value))}`;
    return x.sub && x.sub.length > main.length ? x.sub : main;
  };
  // Escolhe a rotação do donut (o ponto onde a 1ª fatia começa) que deixa cada fatia o mais
  // "horizontal" possível — ou seja, minimiza o quanto os traços têm de subir/descer até ao
  // rótulo. Testa várias rotações e fica com a que dá o menor desvio vertical total (pesado
  // pelo valor de cada fatia, para as fatias maiores pesarem mais na escolha).
  let offset = 0;
  const baseAngles = segments.map(seg=>{
    const val = Math.max(0, seg.value);
    const frac = val/total;
    const segStartOffset = offset;
    offset += frac*circ;
    const midOffset = segStartOffset + (offset-segStartOffset)/2;
    return { val, angle: (midOffset/circ) * 2*Math.PI - Math.PI/2 };
  });
  let bestRotation = 0, bestCost = Infinity;
  for(let step=0; step<360; step++){
    const rot = (step/360) * 2*Math.PI;
    // Todas as fatias pesam o mesmo aqui (não só as maiores) — queremos todos os traços o mais
    // direitos possível, não só o da fatia com mais peso.
    const cost = baseAngles.reduce((s,a)=> s + Math.abs(Math.sin(a.angle+rot)), 0);
    if(cost < bestCost){ bestCost = cost; bestRotation = rot; }
  }
  const rotDeg = bestRotation * 180/Math.PI;
  offset = 0;
  const labelsRaw = [];
  segments.forEach((seg,i)=>{
    const val = Math.max(0, seg.value);
    const midAngle = baseAngles[i].angle + bestRotation;
    // Cada fatia vai para o lado (esquerda/direita) mais próximo da sua posição real no anel —
    // em vez de forçar todas para o mesmo lado, o que criava linhas compridas a atravessar o
    // donut. Assim, os rótulos ficam à volta do anel, tal como as fatias.
    labelsRaw.push({ seg, val, angle: midAngle, side: Math.cos(midAngle) >= 0 ? 'right' : 'left' });
  });
  const leftLabels = labelsRaw.filter(l=>l.side==='left');
  const rightLabels = labelsRaw.filter(l=>l.side==='right');
  const maxCharsSide = list => list.length ? Math.max(...list.map(l=>textOf(l.seg).length)) : 0;
  const leftTextW = maxCharsSide(leftLabels)*charW;
  const rightTextW = maxCharsSide(rightLabels)*charW;
  const colGap = 26, pad = 16;
  const cx = opts.fixedCx || (pad + leftTextW + colGap + rOuter);
  const viewW = opts.fixedW || (cx + rOuter + colGap + rightTextW + pad);
  const rowH = 38;
  const height = opts.fixedH || Math.max(170, Math.max(leftLabels.length, rightLabels.length)*rowH + 30);
  const cy = height/2;
  const leftColumnX = cx - rOuter - colGap;
  const rightColumnX = cx + rOuter + colGap;
  labelsRaw.forEach(l=>{
    l.px = cx + rOuter*Math.cos(l.angle);
    l.py = cy + rOuter*Math.sin(l.angle);
  });
  [leftLabels, rightLabels].forEach(list=>{
    list.sort((a,b)=>a.py-b.py);
    const topY = 20, spacing = list.length>1 ? (height-40)/(list.length-1) : 0;
    list.forEach((l,i)=>{ l.ly = list.length>1 ? topY + i*spacing : cy; });
  });
  // Desenha os arcos por cima (mesma ordem/ângulos já calculados para os rótulos).
  offset = 0;
  let arcs = '';
  segments.forEach(seg=>{
    const val = Math.max(0, seg.value);
    if(seg.spentValue != null){
      // Divide a fatia em duas: a parte já gasta/poupada (tom mais leve) e a que falta (cor
      // normal) — o rótulo continua a ser um só, para a fatia inteira. Com allowOverflow, a
      // parte já poupada não fica limitada ao tamanho da própria fatia — se poupaste mais do
      // que o recomendado, o verde claro estende-se e fica por cima da fatia seguinte (como já
      // é desenhada depois, no mesmo círculo, cobre naturalmente o que estiver nesse espaço).
      const rawSpent = Math.max(0, seg.spentValue);
      const spent = seg.allowOverflow ? rawSpent : Math.min(rawSpent, val);
      const remaining = Math.max(0, val - spent);
      const dashSpent = spent/total*circ;
      const dashRemaining = remaining/total*circ;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.spentColor || seg.color}" stroke-width="${strokeW}" stroke-opacity="${seg.allowOverflow ? 0.4 : 1}" stroke-dasharray="${dashSpent.toFixed(2)} ${(circ-dashSpent).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(${(-90+rotDeg).toFixed(2)} ${cx} ${cy})"/>`;
      offset += dashSpent;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${strokeW}" stroke-dasharray="${dashRemaining.toFixed(2)} ${(circ-dashRemaining).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(${(-90+rotDeg).toFixed(2)} ${cx} ${cy})"/>`;
      offset += dashRemaining;
    } else {
      const dash = val/total*circ;
      arcs += `<circle ${opts.clickable ? `class="donut-seg" data-seg="${escapeHtml(seg.key || seg.label)}" style="cursor:pointer;"` : ''} cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${strokeW}" stroke-dasharray="${dash.toFixed(2)} ${(circ-dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(${(-90+rotDeg).toFixed(2)} ${cx} ${cy})"/>`;
      offset += dash;
    }
  });
  let lines = '';
  labelsRaw.forEach(l=>{
    // Traço em 2 partes: um pequeno "tick" radial (perpendicular ao anel, no ângulo real da
    // fatia) seguido de uma diagonal única até ao rótulo do lado certo. Fatias a 0€ não têm
    // largura real no anel (não há um ponto certo para apontar), por isso ficam só com o texto,
    // sem linha — evita traços a convergir todos para o mesmo sítio.
    const columnX = l.side==='right' ? rightColumnX : leftColumnX;
    const textAnchor = l.side==='right' ? 'start' : 'end';
    const textX = l.side==='right' ? columnX+6 : columnX-6;
    if(l.val > 0.005){
      // Curva suave (em vez de um cotovelo reto): sai da fatia na direção real dela, e dobra
      // progressivamente até ficar na horizontal, junto ao rótulo — evita o aspeto "torto" que
      // um traço reto tinha quando a fatia calhava numa posição vertical.
      const tickX = l.px + 22*Math.cos(l.angle);
      const tickY = l.py + 22*Math.sin(l.angle);
      lines += `<path d="M${l.px.toFixed(1)},${l.py.toFixed(1)} Q${tickX.toFixed(1)},${tickY.toFixed(1)} ${columnX.toFixed(1)},${l.ly.toFixed(1)}" fill="none" stroke="var(--text-dim)" stroke-width="1"/>`;
    }
    if(l.seg.sub){
      lines += `<text class="dl" data-ly="${l.ly.toFixed(1)}" data-row="0" x="${textX.toFixed(1)}" y="${(l.ly).toFixed(1)}" font-size="${fontSize}" fill="var(--text-primary)" font-family="var(--font-mono)" text-anchor="${textAnchor}">${l.seg.label} <tspan class="money-blur">${fmtMoney(l.val)}</tspan></text>`;
      lines += `<text class="dl money-blur" data-ly="${l.ly.toFixed(1)}" data-row="1" x="${textX.toFixed(1)}" y="${(l.ly+15).toFixed(1)}" font-size="${fontSize}" fill="var(--text-dim)" font-family="var(--font-mono)" text-anchor="${textAnchor}">${l.seg.sub}</text>`;
    } else {
      lines += `<text class="dl" data-ly="${l.ly.toFixed(1)}" data-row="0" x="${textX.toFixed(1)}" y="${(l.ly-2).toFixed(1)}" font-size="${fontSize}" fill="var(--text-primary)" font-family="var(--font-mono)" text-anchor="${textAnchor}">${l.seg.label}</text>`;
      lines += `<text class="dl money-blur" data-ly="${l.ly.toFixed(1)}" data-row="1" x="${textX.toFixed(1)}" y="${(l.ly+13).toFixed(1)}" font-size="${fontSize}" fill="var(--text-dim)" font-family="var(--font-mono)" text-anchor="${textAnchor}">${fmtMoney(l.val)}</text>`;
    }
  });
  return `<svg viewBox="0 0 ${viewW.toFixed(0)} ${height}" width="100%" style="display:block; max-width:${viewW.toFixed(0)}px; height:auto; margin:0 auto;">${arcs}${lines}${opts.center ? `<text x="${cx}" y="${cy-2}" text-anchor="middle" font-size="11" fill="var(--text-dim)">${opts.center[0]}</text><text x="${cx}" y="${cy+16}" text-anchor="middle" font-size="17" font-weight="700" fill="var(--text-primary)" class="money-blur">${opts.center[1]}</text>` : ''}</svg>`;
}
function buildLeaderDonutMob(segments, opts){
  opts = opts || {};
  const total = segments.reduce((s,x)=>s+Math.max(0,x.value),0) || 1;
  const r = 68, strokeW = opts.strokeW || 20, rOuter = r + strokeW/2, circ = 2*Math.PI*r;
  const fontSize = 12, charW = fontSize*0.62;
  const textOf = x => {
    const main = `${x.label} ${fmtMoney(Math.max(0,x.value))}`;
    return x.sub && x.sub.length > main.length ? x.sub : main;
  };
  // Escolhe a rotação do donut (o ponto onde a 1ª fatia começa) que deixa cada fatia o mais
  // "horizontal" possível — ou seja, minimiza o quanto os traços têm de subir/descer até ao
  // rótulo. Testa várias rotações e fica com a que dá o menor desvio vertical total (pesado
  // pelo valor de cada fatia, para as fatias maiores pesarem mais na escolha).
  let offset = 0;
  const baseAngles = segments.map(seg=>{
    const val = Math.max(0, seg.value);
    const frac = val/total;
    const segStartOffset = offset;
    offset += frac*circ;
    const midOffset = segStartOffset + (offset-segStartOffset)/2;
    return { val, angle: (midOffset/circ) * 2*Math.PI - Math.PI/2 };
  });
  let bestRotation = 0, bestCost = Infinity;
  for(let step=0; step<360; step++){
    const rot = (step/360) * 2*Math.PI;
    // Todas as fatias pesam o mesmo aqui (não só as maiores) — queremos todos os traços o mais
    // direitos possível, não só o da fatia com mais peso.
    const cost = baseAngles.reduce((s,a)=> s + Math.abs(Math.sin(a.angle+rot)), 0);
    if(cost < bestCost){ bestCost = cost; bestRotation = rot; }
  }
  bestRotation = 0; const rotDeg = 0;
  offset = 0;
  const labelsRaw = [];
  segments.forEach((seg,i)=>{
    const val = Math.max(0, seg.value);
    const midAngle = baseAngles[i].angle + bestRotation;
    // Cada fatia vai para o lado (esquerda/direita) mais próximo da sua posição real no anel —
    // em vez de forçar todas para o mesmo lado, o que criava linhas compridas a atravessar o
    // donut. Assim, os rótulos ficam à volta do anel, tal como as fatias.
    labelsRaw.push({ seg, val, angle: midAngle, side: Math.cos(midAngle) >= 0 ? 'right' : 'left' });
  });
  const leftLabels = labelsRaw.filter(l=>l.side==='left');
  const rightLabels = labelsRaw.filter(l=>l.side==='right');
  const maxCharsSide = list => list.length ? Math.max(...list.map(l=>textOf(l.seg).length)) : 0;
  const leftTextW = maxCharsSide(leftLabels)*charW;
  const rightTextW = maxCharsSide(rightLabels)*charW;
  const colGap = 26, pad = 16;
  const cx = rOuter + 12;
  const viewW = opts.fixedW || (cx + rOuter + colGap + rightTextW + pad);
  const rowH = 38;
  const height = opts.fixedH || Math.max(170, Math.max(leftLabels.length, rightLabels.length)*rowH + 30);
  const cy = cx;
  const leftColumnX = cx - rOuter - colGap;
  const rightColumnX = cx + rOuter + colGap;
  labelsRaw.forEach(l=>{
    l.px = cx + rOuter*Math.cos(l.angle);
    l.py = cy + rOuter*Math.sin(l.angle);
  });
  [leftLabels, rightLabels].forEach(list=>{
    list.sort((a,b)=>a.py-b.py);
    const topY = 20, spacing = list.length>1 ? (height-40)/(list.length-1) : 0;
    list.forEach((l,i)=>{ l.ly = list.length>1 ? topY + i*spacing : cy; });
  });
  // Desenha os arcos por cima (mesma ordem/ângulos já calculados para os rótulos).
  offset = 0;
  let arcs = '';
  segments.forEach(seg=>{
    const val = Math.max(0, seg.value);
    if(seg.spentValue != null){
      // Divide a fatia em duas: a parte já gasta/poupada (tom mais leve) e a que falta (cor
      // normal) — o rótulo continua a ser um só, para a fatia inteira. Com allowOverflow, a
      // parte já poupada não fica limitada ao tamanho da própria fatia — se poupaste mais do
      // que o recomendado, o verde claro estende-se e fica por cima da fatia seguinte (como já
      // é desenhada depois, no mesmo círculo, cobre naturalmente o que estiver nesse espaço).
      const rawSpent = Math.max(0, seg.spentValue);
      const spent = seg.allowOverflow ? rawSpent : Math.min(rawSpent, val);
      const remaining = Math.max(0, val - spent);
      const dashSpent = spent/total*circ;
      const dashRemaining = remaining/total*circ;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.spentColor || seg.color}" stroke-width="${strokeW}" stroke-opacity="${seg.allowOverflow ? 0.4 : 1}" stroke-dasharray="${dashSpent.toFixed(2)} ${(circ-dashSpent).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(${(-90+rotDeg).toFixed(2)} ${cx} ${cy})"/>`;
      offset += dashSpent;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${strokeW}" stroke-dasharray="${dashRemaining.toFixed(2)} ${(circ-dashRemaining).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(${(-90+rotDeg).toFixed(2)} ${cx} ${cy})"/>`;
      offset += dashRemaining;
    } else {
      const dash = val/total*circ;
      arcs += `<circle ${opts.clickable ? `class="donut-seg" data-seg="${escapeHtml(seg.key || seg.label)}" style="cursor:pointer;"` : ''} cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${strokeW}" stroke-dasharray="${dash.toFixed(2)} ${(circ-dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(${(-90+rotDeg).toFixed(2)} ${cx} ${cy})"/>`;
      offset += dash;
    }
  });
  let lines = '';
  labelsRaw.forEach(l=>{
    // Traço em 2 partes: um pequeno "tick" radial (perpendicular ao anel, no ângulo real da
    // fatia) seguido de uma diagonal única até ao rótulo do lado certo. Fatias a 0€ não têm
    // largura real no anel (não há um ponto certo para apontar), por isso ficam só com o texto,
    // sem linha — evita traços a convergir todos para o mesmo sítio.
    const columnX = l.side==='right' ? rightColumnX : leftColumnX;
    const textAnchor = l.side==='right' ? 'start' : 'end';
    const textX = l.side==='right' ? columnX+6 : columnX-6;
    if(l.val > 0.005){
      // Curva suave (em vez de um cotovelo reto): sai da fatia na direção real dela, e dobra
      // progressivamente até ficar na horizontal, junto ao rótulo — evita o aspeto "torto" que
      // um traço reto tinha quando a fatia calhava numa posição vertical.
      const tickX = l.px + 22*Math.cos(l.angle);
      const tickY = l.py + 22*Math.sin(l.angle);
      lines += `<path d="M${l.px.toFixed(1)},${l.py.toFixed(1)} Q${tickX.toFixed(1)},${tickY.toFixed(1)} ${columnX.toFixed(1)},${l.ly.toFixed(1)}" fill="none" stroke="var(--text-dim)" stroke-width="1"/>`;
    }
    if(l.seg.sub){
      lines += `<text x="${textX.toFixed(1)}" y="${(l.ly).toFixed(1)}" font-size="${fontSize}" fill="var(--text-primary)" font-family="var(--font-mono)" text-anchor="${textAnchor}">${l.seg.label} <tspan class="money-blur">${fmtMoney(l.val)}</tspan></text>`;
      lines += `<text x="${textX.toFixed(1)}" y="${(l.ly+15).toFixed(1)}" font-size="${fontSize}" fill="var(--text-dim)" font-family="var(--font-mono)" text-anchor="${textAnchor}" class="money-blur">${l.seg.sub}</text>`;
    } else {
      lines += `<text x="${textX.toFixed(1)}" y="${(l.ly+4).toFixed(1)}" font-size="${fontSize}" fill="var(--text-primary)" font-family="var(--font-mono)" text-anchor="${textAnchor}">${l.seg.label} <tspan class="money-blur">${fmtMoney(l.val)}</tspan></text>`;
    }
  });
  const size = (cx*2).toFixed(0);
  const ctr = opts.center || ['Total', fmtMoney(total)];
  const pct = v=> { const p=v/total*100; return p>0&&p<1?'<1%':Math.round(p)+'%'; };
  const legend = segments.map(seg=>{ const v=Math.max(0,seg.value);
    return `<div class="dn-row${opts.clickable?' donut-seg':''}" ${opts.clickable?`data-seg="${escapeHtml(seg.key||seg.label)}" style="cursor:pointer;"`:''}><span class="dn-dot" style="background:${seg.color}"></span><span class="dn-name">${seg.label}${seg.sub?`<small class="money-blur">${seg.sub}</small>`:''}</span><span class="dn-val"><b class="money-blur">${fmtMoney(v)}</b><em>${pct(v)}</em></span></div>`; }).join('');
  return `<div class="dn"><svg viewBox="0 0 ${size} ${size}" class="dn-svg">${arcs}<text x="${cx}" y="${cy}" pointer-events="none" dominant-baseline="central" text-anchor="middle" font-size="20" font-weight="700" fill="var(--text-primary)" class="money-blur">${ctr[1]}</text></svg><div class="dn-leg">${legend}</div></div>`;
}
function buildLeaderDonut(segments, opts){
  return `<div class="dn-desk">${buildLeaderDonutDesk(segments,opts)}</div><div class="dn-mob">${buildLeaderDonutMob(segments,opts)}</div>`;
}
function renderSavingsAdvice(owner){
  const input = document.getElementById(`${owner}-budget`);
  input.value = state.settings.personalBudget[owner];
  const a = computeSavingsAdvice(owner);
  const mKey = monthKey(new Date());
  const actualSpend = computeActualPersonalSpend(owner, mKey);
  const pctSpend = a.budget > 0 ? Math.min(100, (actualSpend/a.budget)*100) : (actualSpend>0 ? 100 : 0);
  const recommended = Math.max(0, a.recommended);
  const diff = recommended - a.plannedSavings;
  const savedDiff = a.actualSaved - recommended;
  const pctSaved = recommended > 0 ? Math.min(100, (a.actualSaved/recommended)*100) : (a.actualSaved>0 ? 100 : 0);
  const box = document.getElementById(`${owner}-advice`);
  window.__advHtml = window.__advHtml || {}; window.__advHtml[owner] = `      <div class="allowance-row"><span>Receita do mês <span class="micro" style="font-weight:normal;">(entra na ActivoBank, sem a Ajuda)</span></span><span class="num pos">${fmtMoney(a.income)}</span></div>
      <div style="margin:6px 0 4px 0;">${renderIncomeConfirmButtons(owner)}</div>
      ${a.billsCgd > 0 ? `<div class="micro" style="color:var(--text-dim); margin-top:8px;">+ ${fmtMoney(a.billsCgd)} de gastos fixos pagos pela CGD (não contam aqui)</div>` : ''}
      ${a.recommended < 0 ? `<div class="micro" style="color:var(--expense); margin-top:6px;">Os gastos fixos + orçamento ultrapassam a receita confirmada em ${fmtMoney(-a.recommended)}.</div>` : ''}
      ${isMortgageActiveNow() ? `<div class="allowance-row" style="margin-top:2px;"><span style="padding-left:12px;">amortização extra do crédito</span><span class="num" style="color:var(--invest);">${fmtMoney(computeMortgageMonthlyExtraForOwner(owner))}</span></div>` : ''}
      <div class="allowance-row" style="margin-top:6px;"><span>Poupança automática já definida</span><span class="num">${fmtMoney(a.plannedSavings)}</span></div>
      ${Math.abs(diff) > 1 ? `<div class="micro" style="color:var(--savings); margin-top:2px;">${diff>0 ? 'Podias poupar mais '+fmtMoney(diff)+'/mês automaticamente.' : 'Já poupas '+fmtMoney(-diff)+'/mês acima do recomendado.'}</div>` : ''}
`;
  const spendOver = actualSpend > a.budget && a.budget > 0;
  const leftSpend = a.budget - actualSpend;
  box.innerHTML = `
    <div class="meters">
      <div class="meter" data-adv-info="${owner}">
        <div class="m-q">Gastos pessoais</div>
        <div class="m-v money-blur"><b>${fmtMoney(actualSpend)}</b> <span>de ${fmtMoney(a.budget)}</span></div>
        <div class="gauge-track"><div class="gauge-fill" style="width:${pctSpend}%; background:${spendOver?'var(--expense)':'var(--income)'};"></div></div>
        <div class="m-s" style="color:${spendOver?'var(--expense)':'var(--text-dim)'};">${a.budget>0 ? (leftSpend>=0 ? 'Ainda podes gastar '+fmtMoney(leftSpend) : 'Passaste o orçamento em '+fmtMoney(-leftSpend)) : 'Define um orçamento acima'}</div>
      </div>
      <div class="meter" data-adv-info="${owner}">
        <div class="m-q">Poupança</div>
        <div class="m-v money-blur"><b>${fmtMoney(a.actualSaved)}</b> <span>de ${fmtMoney(recommended)}</span></div>
        <div class="gauge-track"><div class="gauge-fill" style="width:${pctSaved}%; background:${savedDiff>=0?'var(--income)':'var(--savings)'};"></div></div>
        <div class="m-s" style="color:${savedDiff>=0&&recommended>0?'var(--income)':'var(--text-dim)'};">${recommended>0 ? (savedDiff>=0 ? '✓ Recomendado atingido' : 'Faltam '+fmtMoney(-savedDiff)+' para o recomendado') : 'Este ciclo não sobra nada para poupar'}</div>
      </div>
    </div>
  `;
}


function renderPulse(aggH){
  const nowKey = monthKey(new Date());
  const from = addMonths(nowKey, -23);
  const months = enumerateMonths(from, nowKey);
  const nets = months.map(m => aggH[m] ? (aggH[m].income - aggH[m].expense) : null);
  const maxAbs = Math.max(1, ...nets.map(n => n===null ? 0 : Math.abs(n)));
  const container = document.getElementById('pulse-strip');
  container.innerHTML = '';
  months.forEach((m,i)=>{
    const n = nets[i];
    const col = document.createElement('div'); col.className = 'bar-col';
    const bar = document.createElement('div'); bar.className = 'bar';
    let heightPct, color;
    if(n === null){ heightPct = 4; color = 'var(--border)'; }
    else{ heightPct = Math.max(4, Math.round((Math.abs(n)/maxAbs)*100)); color = n >= 0 ? 'var(--income)' : 'var(--expense)'; }
    bar.style.height = heightPct + '%'; bar.style.background = color;
    const tip = document.createElement('div'); tip.className = 'tip';
    tip.textContent = monthLabel(m) + ': ' + (n===null ? 'sem dados' : fmtMoney(n));
    col.appendChild(bar); col.appendChild(tip); container.appendChild(col);
  });
  const axis = document.getElementById('pulse-axis');
  axis.innerHTML = '';
  [months[0], months[Math.floor(months.length/2)], months[months.length-1]].forEach(m=>{
    const s = document.createElement('span'); s.textContent = monthLabel(m); axis.appendChild(s);
  });
}

/* ======================= RENDER: TRANSAÇÕES ======================= */
function updateQuemOptions(){
  const tipo = document.getElementById('t-tipo').value;
  const sel = document.getElementById('t-quem');
  const current = sel.value;
  let opts = tipo === 'despesa' ? ['afonso','leonor','conjunto'] : ['afonso','leonor'];
  if(isSingleUser()) opts = ['afonso'];
  sel.innerHTML = opts.map(o => `<option value="${o}">${o==='conjunto' ? 'Conjunto (dividido)' : OWNER_LABEL[o]}</option>`).join('');
  if(opts.includes(current)) sel.value = current;
  toggleTransSplitWrap();
}
function syncSegs(){
  document.querySelectorAll('.seg[data-seg-for]').forEach(g=>{ const sel=document.getElementById(g.getAttribute('data-seg-for')); if(!sel) return; g.querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.getAttribute('data-v')===sel.value)); });
  const pw=document.getElementById('t-split-pct-wrap'), st=document.getElementById('t-split-type'); if(pw&&st) pw.style.display = st.value==='percentagem' ? 'flex' : 'none';
}
document.addEventListener('click', ev=>{ const b=ev.target.closest && ev.target.closest('.seg[data-seg-for] button'); if(!b) return; const sel=document.getElementById(b.parentElement.getAttribute('data-seg-for')); sel.value=b.getAttribute('data-v'); sel.dispatchEvent(new Event('change')); syncSegs(); });
document.addEventListener('click', ()=>setTimeout(syncSegs,0));
document.addEventListener('change', ()=>syncSegs());
function resetSplitDefaults(){
  const q=document.getElementById('t-quem'); if(q && q.options.length){ q.value=q.options[0].value; }
  document.getElementById('t-split-type').value='igual'; document.getElementById('t-split-pct').value=50;
  document.getElementById('t-split-pct-hint').innerHTML = '<span data-owner-name="leonor">'+OWNER_LABEL.leonor+'</span> fica com 50%';
  document.getElementById('t-payer').value='afonso';
  toggleTransSplitWrap();
}
function toggleTransSplitWrap(){
  syncSegs();
  document.getElementById('t-split-wrap').style.display = document.getElementById('t-quem').value === 'conjunto' ? 'flex' : 'none';
}
function updateBtField(){
  const wrap = document.getElementById('t-bt-wrap'); if(!wrap) return;
  const show = document.getElementById('t-tipo').value === 'despesa' && document.getElementById('t-categoria').value === 'Business trip';
  wrap.style.display = show ? 'flex' : 'none';
  if(!show) return;
  const dl = document.getElementById('t-bt-list'); dl.innerHTML = bizList().map(b=>`<option value="${escapeHtml(b.name)}">`).join('');
  document.getElementById('t-excluir-budget').checked = true;
  const q = document.getElementById('t-quem'); if(q.value === 'conjunto' && q.options.length){ q.value = q.options[0].value; window.__quemAuto = false; toggleTransSplitWrap(); }
}
function updateViagemField(selectedTripId){
  try{ updateBtField(); }catch(e){ console.error(e); }
  const wrap = document.getElementById('t-viagem-wrap'); if(!wrap) return;
  const tipo = document.getElementById('t-tipo').value, cat = document.getElementById('t-categoria').value;
  const show = tipo === 'despesa' && cat === 'Viagens';
  wrap.style.display = show ? 'flex' : 'none';
  if(!show) return;
  const sel = document.getElementById('t-viagem');
  const prev = selectedTripId !== undefined ? selectedTripId : sel.value;
  const trips = [...(state.trips||[])].sort((a,b)=> (b.inicio||'').localeCompare(a.inicio||''));
  sel.innerHTML = '<option value="">— sem viagem associada —</option>' + trips.map(t=>`<option value="${t.id}">${escapeHtml(t.nome)} (${formatDatePT(t.inicio)} – ${formatDatePT(t.fim)})</option>`).join('');
  if(prev && trips.some(t=>t.id===prev)) sel.value = prev;
}
function populateCategorySelect(keepValue){
  const tipo = document.getElementById('t-tipo').value;
  const sel = document.getElementById('t-categoria');
  const prev = keepValue || sel.value;
  const cats = tipo === 'receita' ? getReceitaCategories() : getDespesaCategories();
  sel.innerHTML = categorySelectOptionsHtml(cats, tipo === 'despesa');
  if(cats.includes(prev)) sel.value = prev;
  document.getElementById('t-essencial-wrap').style.display = tipo === 'despesa' ? 'flex' : 'none';
  document.getElementById('t-essencial').checked = ESSENTIAL_DEFAULT.has(sel.value) || state.customCategoryType[sel.value] === 'bill';
  document.getElementById('t-excluir-budget-wrap').style.display = tipo === 'despesa' ? 'flex' : 'none';
  document.getElementById('t-proximo-mes-wrap').style.display = tipo === 'despesa' ? 'flex' : 'none';
  if(tipo === 'receita') document.getElementById('t-proximo-mes').checked = false;
  if(tipo === 'receita') document.getElementById('t-excluir-budget').checked = false;
  updateViagemField();
}

function renderFundoEmergenciaLista(){
  const container = document.getElementById('fundo-emergencia-lista');
  const { rows, monthsUsed } = computeFundoEmergenciaCategoryAverages();
  rows.sort((a,b) => b.avg - a.avg);
  const max = Math.max(...rows.map(r=>r.avg), 1);
  let html = '<div class="barlist">';
  rows.forEach(r=>{
    const pct = Math.max(3, (r.avg/max)*100);
    html += `<div class="brow"><span class="name">${escapeHtml(r.cat)}</span><div class="track"><div class="fill" style="width:${pct}%; background:var(--savings);"></div></div><span class="amt fe-amt"><input type="number" step="0.01" min="0" inputmode="decimal" class="fe-input" data-fe-key="${escapeHtml(r.key)}" value="${r.avg.toFixed(2)}" ${r.edited?'data-edited="1"':''}>€/mês<button type="button" class="fe-del" data-fe-key="${escapeHtml(r.key)}" title="Remover">✕</button><span class="fe-slot">${r.edited?`<button type="button" class="fe-reset" data-fe-key="${escapeHtml(r.key)}" title="Repor valor calculado (${fmtMoney(r.calc)})">Repor</button>`:''}</span></span></div>`;
  });
  html += '</div>';
  const nHidden = (state.settings.fundoHidden||[]).length;
  html += `<div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:12px;"><input type="text" id="fe-new-name" placeholder="Nova categoria" style="flex:1; min-width:120px;"><input type="number" id="fe-new-amt" step="0.01" min="0" inputmode="decimal" placeholder="€/mês" class="fe-input-new" style="width:90px; text-align:right;"><button type="button" class="fe-add btn">Adicionar</button>${nHidden?`<button type="button" class="fe-restore btn" style="opacity:.7;">Repor removidas (${nHidden})</button>`:''}</div>`;
  html += `<p class="helptext" style="margin-top:12px;">Podes editar cada valor (o fundo de emergência atualiza logo; o botão Repor repõe o calculado). Média mensal por categoria, com base nos últimos ${monthsUsed} mes(es) em que existem dados (cada categoria conta só pelos meses em que teve despesas, não pelo total da janela) — a mesma base usada para calcular o fundo de emergência.</p>`;
  container.innerHTML = html;
  if(!container.dataset.feBound){
    container.dataset.feBound = '1';
    container.addEventListener('change', ev=>{
      const inp = ev.target.closest('.fe-input'); if(!inp) return;
      const v = parseFloat(String(inp.value).replace(',','.'));
      if(!state.settings.fundoOverrides) state.settings.fundoOverrides = {};
      const cu = (state.settings.fundoCustom||[]).find(c => c.id === inp.dataset.feKey);
      if(cu){ cu.amount = (isNaN(v)||v<0) ? 0 : v; }
      else if(isNaN(v) || v < 0) delete state.settings.fundoOverrides[inp.dataset.feKey];
      else state.settings.fundoOverrides[inp.dataset.feKey] = v;
      saveState(); renderAll();
    });
    container.addEventListener('click', ev=>{
      const d = ev.target.closest('.fe-del');
      if(d){
        const k = d.dataset.feKey;
        if(k.startsWith('custom-')) state.settings.fundoCustom = state.settings.fundoCustom.filter(c => c.id !== k);
        else { state.settings.fundoHidden = state.settings.fundoHidden||[]; if(!state.settings.fundoHidden.includes(k)) state.settings.fundoHidden.push(k); }
        saveState(); renderAll(); return;
      }
      if(ev.target.closest('.fe-restore')){ state.settings.fundoHidden = []; saveState(); renderAll(); return; }
      if(ev.target.closest('.fe-add')){
        const n = document.getElementById('fe-new-name').value.trim();
        const v = parseFloat(String(document.getElementById('fe-new-amt').value).replace(',','.'));
        if(!n || isNaN(v) || v < 0) return;
        state.settings.fundoCustom = state.settings.fundoCustom||[];
        state.settings.fundoCustom.push({ id: 'custom-'+Date.now(), name: n, amount: v });
        saveState(); renderAll(); return;
      }
      const b = ev.target.closest('.fe-reset'); if(!b) return;
      delete state.settings.fundoOverrides[b.dataset.feKey];
      saveState(); renderAll();
    });
  }
}
let expandedTxMonths = null;
function computeCategoryMonthlyTotals(category, year){
  const totals = new Array(12).fill(0);
  state.entries.forEach(e=>{
    if(e.type !== 'despesa' || e.category !== category) return;
    const [y,m] = e.date.split('-');
    if(parseInt(y,10) !== year) return;
    totals[parseInt(m,10)-1] += Number(e.amount)||0;
  });
  return totals;
}
function renderCategoryTrend(){
  const select = document.getElementById('cat-trend-select');
  if(!select) return;
  // Só preenche as opções uma vez — repopular a cada render perdia a seleção do utilizador.
  if(!select.dataset.filled){
    select.insertAdjacentHTML('beforeend', categorySelectOptionsHtml(getDespesaCategories(), true).replace(/<option value="__new__">[^<]*<\/option>/, ''));
    select.dataset.filled = '1';
  }
  const category = select.value;
  const compare = document.getElementById('cat-trend-compare').checked;
  const container = document.getElementById('cat-trend-chart');
  if(!category){
    container.innerHTML = '<p class="empty">Escolhe uma categoria para veres a evolução mensal do gasto.</p>';
    return;
  }
  const monthLabelsShort = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const nowYear = new Date().getFullYear();
  const curTotals = computeCategoryMonthlyTotals(category, nowYear);
  const series = [{ color:'var(--savings)', points: curTotals.map((v,i)=>({label:monthLabelsShort[i], value:v})) }];
  if(compare){
    const prevTotals = computeCategoryMonthlyTotals(category, nowYear-1);
    series.push({ color:'var(--text-dim)', dashed:true, points: prevTotals.map((v,i)=>({label:monthLabelsShort[i], value:v})) });
  }
  drawHoverChart(container, { labels: monthLabelsShort.map(l=>l+' '+String(nowYear).slice(2)), tipTitle:i=>monthLabelsShort[i]+' '+nowYear, zero:true,
    series:[{ name: category+' — '+nowYear, color:'#1f8a5c', values:curTotals, area:true, dots:true }].concat(compare?[{ name: category+' — '+(nowYear-1), color:'#7c8696', values:computeCategoryMonthlyTotals(category, nowYear-1), dash:true, dots:true }]:[]) });
}
// Saldo da conta à ordem DEPOIS de cada movimento, em ordem cronológica (data; no mesmo dia, pela
// ordem em que foram registados; as transferências desse dia contam ANTES dos lançamentos, porque
// normalmente servem para os cobrir). Só para
// mostrar na lista — usa as mesmas regras de computeBalancesTimeline e não altera nada.
// Ordem de INSERÇÃO: o carimbo de tempo está nos primeiros 8 caracteres do id (uid()). Ids sem esse
// formato usam a data do movimento. O desempate é a posição na lista.
function insertionTs(o){
  const id = String(o && o.id || '');
  if(/^[0-9a-z]{13}$/.test(id)){ const v = parseInt(id.slice(0,8),36); if(v > 1e11 && v < 1e13) return v; }
  const d = Date.parse((o && o.date || '') + 'T12:00:00'); return isNaN(d) ? 0 : d;
}
function computeEntryRunningBalances(){
  const bal = {}; ALL_ACCOUNT_KEYS.forEach(k => bal[k] = Number(state.initial[k])||0);
  const events = [];
  state.entries.forEach((e,i)=> events.push({ ts:insertionTs(e), seq:i, e }));
  state.transfers.forEach((t,i)=> events.push({ ts:insertionTs(t), seq:100000+i, t }));
  events.sort((a,b)=> a.ts-b.ts || a.seq-b.seq);
  const result = {};
  events.forEach(ev=>{
    if(ev.t){
      const t = ev.t, amt = Number(t.amount)||0;
      bal[accKey(t.fromOwner, t.fromType)] -= amt;
      bal[accKey(t.toOwner, t.toType)] += amt;
      let who = null;
      if(t.toType === 'corrente') who = t.toOwner; else if(t.fromType === 'corrente') who = t.fromOwner;
      if(who) result[t.id] = { who, value: bal[accKey(who,'corrente')] };
      return;
    }
    const e = ev.e, amt = Number(e.amount)||0;
    let who = null;
    if(e.type === 'receita'){
      if(OWNERS.includes(e.owner)){ bal[accKey(e.owner,'corrente')] += amt; who = e.owner; }
    } else if(OWNERS.includes(e.owner)){ bal[accKey(e.owner,'corrente')] -= amt; who = e.owner; }
    else if(e.owner === 'conjunto'){
      if(e.payer){ bal[accKey(e.payer,'corrente')] -= amt; who = e.payer; }
      else {
        const sh = splitShares(amt, e.splitType, e.splitPercentAfonso);
        bal[accKey('afonso','corrente')] -= sh.afonso; bal[accKey('leonor','corrente')] -= sh.leonor;
        who = 'afonso';
      }
    }
    if(who) result[e.id] = { who, value: bal[accKey(who,'corrente')] };
  });
  return result;
}
function renderLastEntry(){
  const el = document.getElementById('last-entry-card'); if(!el) return;
  const list = (state.entries||[]).filter(e=>e && e.id);
  if(!list.length){ el.style.display='none'; return; }
  let last = list[0];
  list.forEach(e=>{ const a=String(e.id), b=String(last.id); if(a.length>b.length || (a.length===b.length && a>b)) last=e; });
  const inc = last.type === 'receita';
  const who = (typeof OWNER_LABEL!=='undefined' && OWNER_LABEL[last.owner]) ? OWNER_LABEL[last.owner] : (last.owner==='conjunto'?'Conjunto':'');
  const d = String(last.date||'').split('-').reverse().join('/');
  const esc = t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  el.innerHTML = `<div class="le-dot ${inc?'inc':'exp'}"></div><div class="le-main"><div class="le-k">Último registo</div><div class="le-t">${esc(last.desc || last.bt || last.category || '—')}</div><div class="le-s">${esc(last.category||'')}${who?' · '+esc(who):''}${d?' · '+d:''}</div></div><div class="le-v ${inc?'inc':'exp'}">${fmtMoney(last.amount)}</div>`;
  el.style.display='flex';
}
function renderTransacoes(){
  try{ renderLastEntry(); }catch(e){ console.error(e); }
  renderReembolsoHistory();
  renderCategoryTrend();
  renderBankSync();
  const filterTipo = document.getElementById('filter-tipo').value;
  const filterQuem = document.getElementById('filter-quem').value;
  const runBal = computeEntryRunningBalances();
  // Movimentos + transferências, tudo por ordem de inserção (o mais recente primeiro).
  const rows = [
    ...state.entries.filter(e => (filterTipo==='todos' || e.type===filterTipo) && (filterQuem==='todos' || e.owner===filterQuem)).map((e,i)=>({ kind:'e', e, id:e.id, ts:insertionTs(e), seq:i })),
    ...(filterTipo==='todos' || filterTipo==='transferencia' ? state.transfers.filter(t => filterQuem==='todos' || t.fromOwner===filterQuem || t.toOwner===filterQuem).map((t,i)=>({ kind:'t', t, id:t.id, ts:insertionTs(t), seq:100000+i })) : [])
  ].sort((a,b)=> b.ts-a.ts || b.seq-a.seq);

  const container = document.getElementById('tabela-transacoes');
  if(rows.length === 0){ container.innerHTML = '<div class="empty">Ainda não há registos. Adiciona o primeiro acima.</div>'; return; }

  // Agrupado por mês, para não seres obrigado a fazer scroll por uma lista corrida — só o mês
  // atual começa aberto, os restantes ficam colapsados (clica no título para abrir/fechar).
  if(!expandedTxMonths) expandedTxMonths = new Set([monthKey(new Date())]);
  const groups = [];
  rows.forEach(r=>{
    const dt = new Date(r.ts || Date.now());
    const mKey = dt.getFullYear() + '-' + String(dt.getMonth()+1).padStart(2,'0');
    let g = groups[groups.length-1];
    if(!g || g.mKey !== mKey){ g = { mKey, rows: [] }; groups.push(g); }
    g.rows.push(r);
  });

  const lrBadge = (txt)=> escapeHtml(String(txt||'?').trim().charAt(0).toUpperCase() || '?');
  const lrAct = (editAttr, delAttr)=> `<div class="lr-act">${editAttr?`<button class="icon-btn" ${editAttr} title="Editar">✎</button>`:''}${delAttr?`<button class="icon-btn" ${delAttr} title="Remover">✕</button>`:''}</div>`;
  const xferRowHtml = (t) => {
    const rb = runBal[t.id];
    const fromL = ACCOUNT_TYPE_LABEL[t.fromType], toL = ACCOUNT_TYPE_LABEL[t.toType];
    const title = (t.desc||'').trim() || (fromL+' para '+toL);
    const who = t.fromOwner === t.toOwner ? OWNER_LABEL[t.fromOwner] : (OWNER_LABEL[t.fromOwner]+' para '+OWNER_LABEL[t.toOwner]);
    const whoCls = t.fromOwner === t.toOwner ? (t.fromOwner==='afonso'?'a':'l') : 'c';
    const chips = `${t.templateId ? '<span class="lr-chip">recorrente</span>' : ''}${t.auto ? '<span class="lr-chip">automático</span>' : ''}`;
    return `<div class="lr neu">
      <div class="lr-dot">${lrBadge(title)}</div>
      <div class="lr-main"><div class="lr-t">${escapeHtml(title)}${chips}</div><div class="lr-s">Transferência<span class="lr-sub"> · ${escapeHtml(who)}</span></div></div>
      <div class="lr-c lr-who ${whoCls}">${escapeHtml(who)}</div>
      <div class="lr-c">${fromL} para ${toL}</div>
      <div class="lr-amt"><b>${fmtMoney(t.amount)}</b>${rb ? `<small title="Saldo da conta à ordem de ${OWNER_LABEL[rb.who]} depois deste movimento">${fmtMoney(rb.value)}</small>` : ''}</div>
      ${lrAct('', `data-del-xfer="${t.id}"`)}
    </div>`;
  };
  const rowHtml = (e) => {
    const isIncome = e.type === 'receita';
    let whoTxt, whoCls, note = '';
    if(e.owner === 'conjunto'){
      const shares = splitShares(e.amount, e.splitType, e.splitPercentAfonso);
      note = e.payer
        ? `Paga ${OWNER_LABEL[e.payer]}, ${OWNER_LABEL[otherOwnerOf(e.payer)]} reembolsa ${fmtMoney(shares[otherOwnerOf(e.payer)])}`
        : `${OWNER_LABEL.afonso} ${fmtMoney(shares.afonso)}, ${OWNER_LABEL.leonor} ${fmtMoney(shares.leonor)}`;
      whoTxt = 'Conjunto'; whoCls = 'c';
    } else { whoTxt = OWNER_LABEL[e.owner]; whoCls = e.owner==='afonso'?'a':'l'; }
    const title = (e.desc||'').trim() || e.category;
    const sub = (e.desc||'').trim() ? e.category : '';
    const chips = `${(!isIncome && e.essential) ? '<span class="lr-chip">essencial</span>' : ''}${e.generated ? '<span class="lr-chip">recorrente</span>' : ''}${(!isIncome && e.excludeFromBudget) ? '<span class="lr-chip" title="Não conta para o orçamento pessoal">fora do orçamento</span>' : ''}`;
    const rb = runBal[e.id];
    return `<div class="lr ${isIncome?'inc':'exp'}">
      <div class="lr-dot">${lrBadge(title)}</div>
      <div class="lr-main"><div class="lr-t">${escapeHtml(title)}${chips}</div><div class="lr-s">${escapeHtml(sub||e.category)}<span class="lr-sub"> · ${escapeHtml(whoTxt)}</span>${note?`<span class="lr-note"> · ${escapeHtml(note)}</span>`:''}</div></div>
      <div class="lr-c lr-who ${whoCls}">${escapeHtml(whoTxt)}</div>
      <div class="lr-c">${e.banco ? escapeHtml(e.banco) : ''}</div>
      <div class="lr-amt"><b>${fmtMoney(e.amount)}</b>${rb ? `<small title="Saldo da conta à ordem de ${OWNER_LABEL[rb.who]} depois deste movimento">${fmtMoney(rb.value)}</small>` : ''}</div>
      ${lrAct(`data-edit-entry="${e.id}"`, `data-del-entry="${e.id}"`)}
    </div>`;
  };
  const lrDayLabel = (iso)=>{ const [y,m,d]=iso.split('-').map(Number); const mn=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][m-1]; return d+' de '+mn+(y!==new Date().getFullYear()?' de '+y:''); };

  let html = '';
  groups.forEach(g=>{
    const isOpen = expandedTxMonths.has(g.mKey);
    html += `<div class="month-group">
      <button type="button" class="month-group-header" data-month-toggle="${g.mKey}">
        <span class="month-group-caret">${isOpen ? 'Ocultar' : 'Ver'}</span>
        <span class="month-group-title">${monthLabel(g.mKey)}</span>
        <span class="month-group-count micro">${g.rows.length} registo${g.rows.length===1?'':'s'}</span>
      </button>`;
    if(isOpen){
      html += `<div class="month-group-body"><div class="lr-colh"><span></span><span>Descrição</span><span>De quem</span><span>Banco</span><span>Valor</span><span></span></div>`;
      let lastDay = '';
      g.rows.forEach(r=>{
        const dIso = r.kind==='t' ? r.t.date : r.e.date;
        if(dIso !== lastDay){ lastDay = dIso; html += `<div class="lr-dh">${lrDayLabel(dIso)}</div>`; }
        html += r.kind==='t' ? xferRowHtml(r.t) : rowHtml(r.e);
      });
      html += `</div>`;
    }
    html += `</div>`;
  });
  container.innerHTML = html;

  container.querySelectorAll('[data-month-toggle]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const m = btn.getAttribute('data-month-toggle');
      if(expandedTxMonths.has(m)) expandedTxMonths.delete(m); else expandedTxMonths.add(m);
      renderTransacoes();
    });
  });
  container.querySelectorAll('[data-del-xfer]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      snapUndo();
      const id = btn.getAttribute('data-del-xfer');
      const t = state.transfers.find(x=>x.id===id);
      if(t && t.templateId){
        const tpl = state.recurring.find(x=>x.id===t.templateId);
        if(tpl){ tpl.skippedMonths = tpl.skippedMonths || []; const m = t.date.slice(0,7); if(!tpl.skippedMonths.includes(m)) tpl.skippedMonths.push(m); }
      }
      state.transfers = state.transfers.filter(x=>x.id !== id);
      saveState(); renderAll(); showToast('Transferência removida.', true);
    });
  });
  container.querySelectorAll('[data-edit-entry]').forEach(btn=>{
    btn.addEventListener('click', ()=> startEditEntry(btn.getAttribute('data-edit-entry')));
  });
  container.querySelectorAll('[data-del-entry]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = btn.getAttribute('data-del-entry');
      snapUndo();
      const entry = state.entries.find(e=>e.id===id);
      if(entry && entry.templateId){
        const tpl = state.recurring.find(t=>t.id===entry.templateId);
        if(tpl){ tpl.skippedMonths = tpl.skippedMonths || []; const m = entry.date.slice(0,7); if(!tpl.skippedMonths.includes(m)) tpl.skippedMonths.push(m); }
      }
      state.entries = state.entries.filter(e=>e.id !== id);
      if(entry) cgdEntryRemoved(entry);
      saveState(); renderAll(); showToast('Registo removido.', true);
    });
  });
}

function formatDatePT(iso){ const [y,m,d] = iso.split('-'); return `${d}/${m}/${y}`; }
function escapeHtml(s){ const div = document.createElement('div'); div.textContent = s; return div.innerHTML; }

/* ======================= RENDER: RECORRÊNCIAS ======================= */
function updateRecQuemOptions(){
  const kind = document.getElementById('r-kind').value;
  const sel = document.getElementById('r-quem');
  const current = sel.value;
  let opts = kind === 'despesa' ? ['afonso','leonor','conjunto'] : ['afonso','leonor'];
  if(isSingleUser()) opts = ['afonso'];
  sel.innerHTML = opts.map(o => `<option value="${o}">${o==='conjunto' ? 'Conjunto (dividido)' : OWNER_LABEL[o]}</option>`).join('');
  if(opts.includes(current)) sel.value = current;
  updateRecFormVisibility();
}
function updateRecFormVisibility(keepValue){
  const kind = document.getElementById('r-kind').value;
  const quem = document.getElementById('r-quem').value;
  document.getElementById('r-categoria-wrap').style.display = kind === 'transferencia' ? 'none' : 'flex';
  document.getElementById('r-essencial-wrap').style.display = kind === 'despesa' ? 'flex' : 'none';
  document.getElementById('r-split-wrap').style.display = (kind === 'despesa' && quem === 'conjunto') ? 'flex' : 'none';
  document.getElementById('r-destino-wrap').style.display = kind === 'transferencia' ? 'flex' : 'none';
  document.getElementById('r-proximo-mes-wrap').style.display = kind === 'despesa' ? 'flex' : 'none';
  document.getElementById('r-proximo-mes-note').style.display = kind === 'despesa' ? 'block' : 'none';
  document.getElementById('r-receita-lag-note').style.display = kind === 'receita' ? 'block' : 'none';
  if(kind !== 'despesa') document.getElementById('r-proximo-mes').checked = false;
  if(kind !== 'transferencia'){
    const sel = document.getElementById('r-categoria');
    const prev = keepValue || sel.value;
    const cats = kind === 'receita' ? getReceitaCategories() : getDespesaCategories();
    sel.innerHTML = categorySelectOptionsHtml(cats, kind === 'despesa');
    if(cats.includes(prev)) sel.value = prev;
    document.getElementById('r-essencial').checked = ESSENTIAL_DEFAULT.has(sel.value) || state.customCategoryType[sel.value] === 'bill';
  }
}

function renderRecorrentes(){
  const container = document.getElementById('tabela-recorrentes');
  if(state.recurring.length === 0){ container.innerHTML = '<div class="empty">Ainda não criaste nenhuma recorrência.</div>'; return; }
  const kindLabel = { receita:'Receita', despesa:'Despesa', transferencia:'Transferência' };
  let html = `<div class="lr-wrap"><div class="lr-colh"><span></span><span>Descrição</span><span>De quem</span><span>Banco</span><span>Valor habitual</span><span></span></div>`;
  state.recurring.forEach(tpl=>{
    const quemLabel = tpl.owner === 'conjunto' ? 'Conjunto' : OWNER_LABEL[tpl.owner];
    const isConjuntoDespesa = tpl.kind === 'despesa' && tpl.owner === 'conjunto';
    const payerCell = isConjuntoDespesa
      ? `<label class="lr-opt"><span>Paga primeiro</span><select class="payer-inline" data-payer-rec="${tpl.id}">
          <option value="afonso" ${tpl.payer==='afonso'?'selected':''}>Afonso</option>
          <option value="leonor" ${tpl.payer==='leonor'?'selected':''}>Leonor</option>
          <option value="" ${!tpl.payer?'selected':''}>Dividido na hora</option>
        </select></label>`
      : '';
    const otherTemplates = state.recurring.filter(t => t.id !== tpl.id);
    const offsetCell = (tpl.kind === 'despesa' || tpl.kind === 'receita')
      ? `<label class="lr-opt"><span>Abater</span><select class="offset-inline" data-offset-rec="${tpl.id}">
          <option value="">Nenhuma</option>
          ${otherTemplates.map(t=>`<option value="${t.id}" ${tpl.offsetTemplateId===t.id?'selected':''}>${escapeHtml(t.name)}</option>`).join('')}
        </select></label>`
      : '';
    const tone = tpl.kind==='receita' ? 'inc' : (tpl.kind==='despesa' ? 'exp' : 'neu');
    html += `<div class="lr ${tone}${tpl.active?'':' off'}">
      <div class="lr-dot">${escapeHtml(String(tpl.name||'?').charAt(0).toUpperCase())}</div>
      <div class="lr-main"><div class="lr-t">${escapeHtml(tpl.name)}${tpl.forNextMonth ? '<span class="lr-chip">mês seguinte</span>' : ''}</div>
        <div class="lr-s">${kindLabel[tpl.kind]}${tpl.kind==='transferencia' ? ', '+ACCOUNT_TYPE_LABEL[tpl.paraTipo||'poupanca'] : ''}<span class="lr-sub"> · ${quemLabel}</span><span class="lr-since"> · desde ${monthLabel(tpl.startMonth)}</span> · <button type="button" class="lr-toggle" data-toggle-rec="${tpl.id}" style="color:${tpl.active?'var(--income)':'var(--text-dim)'};">${tpl.active?'Ativa':'Pausada'}</button></div>
</div>
      <div class="lr-c lr-who">${quemLabel}</div>
      <div class="lr-c">${tpl.banco ? escapeHtml(tpl.banco) : ''}</div>
      <div class="lr-amt"><b>${fmtMoney(tpl.amount)}</b></div>
      <div class="lr-act"><button class="icon-btn" data-edit-rec="${tpl.id}" title="Editar">✎</button><button class="icon-btn" data-del-rec="${tpl.id}" title="Remover">✕</button></div>
      ${(payerCell||offsetCell) ? `<div class="lr-opts">${payerCell}${offsetCell}</div>` : ''}
    </div>`;
  });
  html += '</div>';
  container.innerHTML = html;

  container.querySelectorAll('[data-edit-rec]').forEach(btn=>{
    btn.addEventListener('click', ()=> startEditRecurring(btn.getAttribute('data-edit-rec')));
  });
  container.querySelectorAll('[data-payer-rec]').forEach(sel=>{
    sel.addEventListener('change', ()=>{
      const tplId = sel.getAttribute('data-payer-rec');
      const tpl = state.recurring.find(t=>t.id===tplId);
      if(!tpl) return;
      const newPayer = sel.value || undefined;
      tpl.payer = newPayer;
      // apply retroactively to already-generated entries from this recurrence
      state.entries.forEach(e=>{ if(e.templateId === tplId) e.payer = newPayer; });
      saveState(); renderAll();
      showToast('Atualizado — aplicado também aos registos já gerados por esta recorrência.');
    });
  });

  container.querySelectorAll('[data-offset-rec]').forEach(sel=>{
    sel.addEventListener('change', ()=>{
      const tplId = sel.getAttribute('data-offset-rec');
      const tpl = state.recurring.find(t=>t.id===tplId);
      if(!tpl) return;
      tpl.offsetTemplateId = sel.value || undefined;
      saveState(); renderAll();
      showToast(tpl.offsetTemplateId ? 'A partir de agora, esta recorrência é abatida pela que escolheste (só afeta meses ainda por gerar).' : 'Abatimento removido.');
    });
  });

  container.querySelectorAll('[data-toggle-rec]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const tpl = state.recurring.find(t=>t.id === btn.getAttribute('data-toggle-rec'));
      if(tpl){ tpl.active = !tpl.active; saveState(); renderAll(); showToast(tpl.active ? 'Recorrência ativada.' : 'Recorrência pausada.'); }
    });
  });
  container.querySelectorAll('[data-del-rec]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      state.recurring = state.recurring.filter(t=>t.id !== btn.getAttribute('data-del-rec'));
      saveState(); renderAll(); showToast('Recorrência removida (os registos já gerados mantêm-se).');
    });
  });
}

function populateOverrideTemplateSelect(){
  const sel = document.getElementById('ov-template');
  const current = sel.value;
  sel.innerHTML = state.recurring.map(t=>`<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');
  if([...sel.options].some(o=>o.value===current)) sel.value = current;
}

function renderOverridesTable(){
  const container = document.getElementById('tabela-overrides');
  const rows = [];
  state.recurring.forEach(tpl=>{
    Object.entries(tpl.overrides||{}).forEach(([m, amt])=>{
      rows.push({ tplId: tpl.id, name: tpl.name, month: m, amount: amt });
    });
  });
  rows.sort((a,b)=> b.month.localeCompare(a.month));
  if(rows.length === 0){ container.innerHTML = '<div class="empty">Sem exceções definidas.</div>'; return; }
  let html = `<table><thead><tr><th>Recorrência</th><th>Mês</th><th style="text-align:right;">Valor</th><th></th></tr></thead><tbody>`;
  rows.forEach(r=>{
    html += `<tr><td>${escapeHtml(r.name)}</td><td>${monthLabel(r.month)}</td><td class="num">${fmtMoney(r.amount)}</td>
      <td><div class="row-actions"><button class="icon-btn" data-del-override="${r.tplId}|${r.month}">✕</button></div></td></tr>`;
  });
  html += '</tbody></table>';
  container.innerHTML = html;

  container.querySelectorAll('[data-del-override]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const [tplId, m] = btn.getAttribute('data-del-override').split('|');
      const tpl = state.recurring.find(t=>t.id===tplId);
      if(tpl && tpl.overrides){
        delete tpl.overrides[m];
        const entry = state.entries.find(e=>e.templateId===tplId && e.date.slice(0,7)===m);
        if(entry) entry.amount = Number(tpl.amount)||0;
        const transfer = state.transfers.find(t=>t.templateId===tplId && t.date.slice(0,7)===m);
        if(transfer) transfer.amount = Number(tpl.amount)||0;
      }
      saveState(); renderAll(); showToast('Exceção removida.');
    });
  });
}

/* ======================= RENDER: TRANSFERÊNCIAS ======================= */
function renderTransferSavingsAdvice(){
  const container = document.getElementById('transfer-savings-advice');
  let html = '<div class="grid grid-2">';
  OWNERS.forEach(owner=>{
    const a = computeSavingsAdvice(owner);
    const recommended = Math.max(0, a.recommended);
    const savedDiff = a.actualSaved - recommended;
    const pct = recommended > 0 ? Math.min(100, (a.actualSaved/recommended)*100) : (a.actualSaved>0?100:0);
    html += `<div class="stat">
      <div class="lbl ${owner==='afonso'?'tag-afonso':'tag-leonor'}">${OWNER_LABEL[owner]}</div>
      <div class="val gold">${fmtMoney(recommended)}</div>
      <div class="sub">já automatizado: ${fmtMoney(a.plannedSavings)} · já colocaste este mês: ${fmtMoney(a.actualSaved)}</div>
      <div class="gauge-track" style="margin-top:8px;"><div class="gauge-fill" style="width:${pct}%; background:${savedDiff>=0?'var(--income)':'var(--savings)'};"></div></div>
      ${recommended>0 ? `<div class="micro" style="margin-top:4px;">${savedDiff>=0 ? 'recomendado atingido' : 'faltam '+fmtMoney(-savedDiff)}</div>` : ''}
    </div>`;
  });
  html += '</div>';
  container.innerHTML = html;
}
function renderTransferInitial(){
  ALL_ACCOUNT_KEYS.forEach(k=>{
    const el = document.getElementById('init-' + k.replace('_','-'));
    if(el) el.value = state.initial[k];
  });
}
function populateTransferSelects(){
  const keys = isSingleUser() ? ALL_ACCOUNT_KEYS.filter(k=>k.startsWith('afonso_')) : ALL_ACCOUNT_KEYS;
  const opts = keys.map(k=>{
    const [owner, type] = k.split('_');
    return `<option value="${k}">${owner==='afonso' ? '' : OWNER_LABEL[owner] + ' · '}${ACCOUNT_TYPE_LABEL[type]}</option>`;
  }).join('');
  document.getElementById('x-de').innerHTML = opts;
  document.getElementById('x-para').innerHTML = opts;
  if(keys.includes('afonso_poupanca') && keys.includes('afonso_corrente')){ document.getElementById('x-de').value = 'afonso_poupanca'; document.getElementById('x-para').value = 'afonso_corrente'; }
  else document.getElementById('x-para').selectedIndex = Math.min(1, keys.length-1);
  const sc = document.getElementById('x-shortcuts');
  if(sc){
    const owners = isSingleUser() ? ['afonso'] : ['afonso','leonor'];
    sc.innerHTML = owners.map(o=>['poupanca','investimento'].map(t=>`<button type="button" class="btn secondary" data-shortcut="${o}_corrente|${o}_${t}|${o}" style="padding:5px 12px; font-size:13px;">${OWNER_LABEL[o]}: ${ACCOUNT_TYPE_LABEL.corrente} para ${ACCOUNT_TYPE_LABEL[t]}</button>`).join('')).join('');
    sc.querySelectorAll('[data-shortcut]').forEach(b=> b.addEventListener('click', ()=>{
      const [de, para, o] = b.getAttribute('data-shortcut').split('|');
      document.getElementById('x-de').value = de; document.getElementById('x-para').value = para;
      try{ const r = computeSavingsAdvice(o).recommended; if(para.endsWith('poupanca') && r > 0 && !document.getElementById('x-valor').value) document.getElementById('x-valor').value = Math.round(r*100)/100; }catch(e){}
      document.getElementById('x-valor').focus(); updateXPreview();
    }));
  }
}
let transferFilter = 'todos';
let transferMonth = null;
function transferKind(t){
  if(t.toType==='poupanca' && t.fromType!=='poupanca') return 'poupanca';
  if(t.toType==='investimento' && t.fromType!=='investimento') return 'investimento';
  if((t.fromType==='poupanca' || t.fromType==='investimento') && t.toType==='corrente') return 'retirada';
  return 'outro';
}
const KIND_INFO = { poupanca:['Poupança','#3aa76d'], investimento:['Investimento','#4f7fd1'], retirada:['Retirada','#d9534f'], outro:['Outro','#7c8a99'] };
function renderTransferSummary(){
  const box = document.getElementById('transfer-summary'); if(!box) return;
  const today = todayISO();
  const cs = computeCycleStart('afonso') || (monthKey(new Date()) + '-01');
  const sums = { poupanca:[0,0], investimento:[0,0], retirada:[0,0] };
  state.transfers.forEach(t=>{ if(t.date < cs || t.date > today) return; const k = transferKind(t); if(sums[k]){ sums[k][0] += Number(t.amount)||0; sums[k][1]++; } });
  const netSaved = Math.max(0, sums.poupanca[0] - sums.retirada[0]);
  const card = (k, label) => `<div style="flex:1 1 150px; padding:14px 16px; border:1px solid rgba(128,128,128,.25); border-radius:14px; background:rgba(128,128,128,.07);">
      <div style="font-size:12px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--text-dim);"><span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${KIND_INFO[k][1]}; margin-right:6px;"></span>${label}</div>
      <div style="font-size:22px; font-weight:700; margin-top:6px;" class="money-blur">${fmtMoney(k==='poupanca' ? netSaved : sums[k][0])}</div>
      <div class="micro">${sums[k][1]} movimento${sums[k][1]===1?'':'s'}${k==='poupanca' ? ' · já sem retiradas' : ''}</div></div>`;
  box.innerHTML = `<div class="card"><div class="card-title">Neste ciclo <span class="micro" style="text-transform:none; letter-spacing:0;">· desde ${formatDatePT(cs)}</span></div>
    <div style="display:flex; gap:12px; flex-wrap:wrap;">${card('poupanca','Para poupança')}${card('investimento','Para investimento')}${card('retirada','Retiradas')}</div></div>`;
}
function cycLabel(c){ return formatDatePT(c.start).slice(0,5) + ' a ' + formatDatePT(c.end).slice(0,5) + (c.current ? ' (atual)' : ''); }
function renderTransferChart(){
  const box = document.getElementById('transfer-chart'); if(!box) return;
  const cyc = computeCycleList().slice(-6), N = cyc.length;
  const data = cyc.map(c=>({ m:c.start, c, poupanca:0, investimento:0, retirada:0 }));
  state.transfers.forEach(t=>{ const d = data.find(x=>t.date>=x.c.start && t.date<=x.c.end); if(!d) return; const k = transferKind(t); if(d[k] != null) d[k] += Number(t.amount)||0; });
  const max = Math.max(1, ...data.flatMap(d=>[d.poupanca,d.investimento,d.retirada]));
  const col = { poupanca:KIND_INFO.poupanca[1], investimento:KIND_INFO.investimento[1], retirada:KIND_INFO.retirada[1] };
  const H = 150;
  const cols = data.map(d=>{
    const bar = k => `<div data-tbar="${d.m}|${k}" title="${cycLabel(d.c)} · ${KIND_INFO[k][0]} · ${fmtMoney(d[k])}" style="flex:1 1 0; min-width:0; height:${(d[k]/max*100).toFixed(1)}%; min-height:${d[k]>0?2:0}px; background:${col[k]}; border-radius:3px 3px 0 0; cursor:pointer; opacity:${transferMonth && transferMonth!==d.m ? .35 : 1};"></div>`;
    return `<div style="flex:1 1 0; min-width:0; display:flex; align-items:flex-end; gap:2px; height:${H}px; padding:0 4px;">${bar('poupanca')}${bar('investimento')}${bar('retirada')}</div>`;
  }).join('');
  const nets = data.map(d=>{ const n = d.poupanca + d.investimento - d.retirada; return n; });
  const labels = data.map((d,i)=>`<div data-tmonth="${d.m}" style="flex:1 1 0; min-width:0; text-align:center; cursor:pointer; ${transferMonth===d.m?'font-weight:700;':''}"><div style="font-size:12px;">${formatDatePT(d.c.start).slice(0,5)}${d.c.current?' ●':''}</div><div style="font-size:11px; font-weight:600; color:${nets[i]>=0?'#3aa76d':'#d9534f'};" class="money-blur">${nets[i]>=0?'+':'−'}${fmtMoney(Math.abs(nets[i])).replace(' €','')}</div></div>`).join('');
  const lg = k => `<span style="display:inline-flex; align-items:center; gap:5px; font-size:12px; margin-right:14px;"><span style="width:10px; height:10px; border-radius:2px; background:${col[k]};"></span>${KIND_INFO[k][0]}</span>`;
  box.innerHTML = `<div style="margin-bottom:10px;">${lg('poupanca')}${lg('investimento')}${lg('retirada')}<span class="micro">Número por baixo = saldo do ciclo (poupado + investido − retirado)</span></div>
    <div style="position:relative; border-bottom:1px solid rgba(128,128,128,.4);">
      <div style="display:flex;">${cols}</div>
</div>
    <div style="display:flex; margin-top:6px;">${labels}</div>
    <div class="micro" style="margin-top:8px;">Cada ciclo começa no dia em que recebes o salário (● = ciclo atual). Toca numa barra ou num ciclo para filtrar o histórico; toca noutro sítio para ver todos.</div>`;
  box.querySelectorAll('[data-tbar]').forEach(b=> b.addEventListener('click', ()=>{ const [m,k] = b.getAttribute('data-tbar').split('|'); transferMonth = m; transferFilter = k; renderTransferencias(); }));
  box.querySelectorAll('[data-tmonth]').forEach(b=> b.addEventListener('click', ()=>{ transferMonth = b.getAttribute('data-tmonth'); renderTransferencias(); }));
}
document.addEventListener('click', ev=>{
  if(!transferMonth) return;
  if(ev.target.closest('[data-tbar], [data-tmonth], #tabela-transferencias, #transfer-filters')) return;
  transferMonth = null; transferFilter = 'todos'; renderTransferencias();
});
function renderTransferencias(){
  renderTransferSummary(); renderTransferChart();
  const fbox = document.getElementById('transfer-filters');
  if(fbox){
    const opts = [['todos','Todos'],['poupanca','Poupança'],['investimento','Investimento'],['retirada','Retiradas'],['outro','Outros']];
    fbox.innerHTML = opts.map(([k,l])=>`<button type="button" data-tfilter="${k}" style="padding:4px 12px; border-radius:999px; border:1px solid rgba(128,128,128,.35); background:${transferFilter===k?'rgba(128,128,128,.35)':'transparent'}; color:inherit; font-size:12px; cursor:pointer;">${l}</button>`).join('');
    fbox.querySelectorAll('[data-tfilter]').forEach(b=> b.addEventListener('click', ()=>{ transferFilter = b.getAttribute('data-tfilter'); renderTransferencias(); }));
  }
  const rows = [...state.transfers].filter(t=> (transferFilter==='todos' || transferKind(t)===transferFilter) && (!transferMonth || (()=>{ const c = computeCycleList().find(x=>x.start===transferMonth); return c && t.date>=c.start && t.date<=c.end; })())).sort((a,b)=> b.date.localeCompare(a.date));
  const container = document.getElementById('tabela-transferencias');
  if(rows.length === 0){ container.innerHTML = '<div class="empty">Sem transferências para mostrar.</div>'; return; }
  const cycAll = computeCycleList();
  const cycOf = t => { const c = cycAll.find(x=>t.date>=x.start && t.date<=x.end); return c ? c.start : '0000-00-00'; };
  const months = {}; rows.forEach(t=>{ const k = cycOf(t); (months[k] = months[k] || []).push(t); });
  let html = '';
  Object.keys(months).sort().reverse().forEach(m=>{
    const list = months[m], tot = list.reduce((a,t)=>a+(Number(t.amount)||0),0), cc = cycAll.find(x=>x.start===m);
    html += `<div style="display:flex; justify-content:space-between; margin:14px 0 4px; font-weight:600;"><span>${cc ? 'Ciclo ' + cycLabel(cc) : 'Antes do primeiro ciclo'}</span><span class="micro money-blur">${fmtMoney(tot)} movidos</span></div>`;
    html += '<div class="lr-wrap">';
    list.forEach(t=>{
      const considera = t.considerarPoupanca !== false, ki = KIND_INFO[transferKind(t)];
      const fromTxt = OWNER_LABEL[t.fromOwner]+', '+ACCOUNT_TYPE_LABEL[t.fromType], toTxt = OWNER_LABEL[t.toOwner]+', '+ACCOUNT_TYPE_LABEL[t.toType];
      const title = (t.desc||'').trim() || (ACCOUNT_TYPE_LABEL[t.fromType]+' para '+ACCOUNT_TYPE_LABEL[t.toType]);
      html += `<div class="lr neu">
        <div class="lr-dot" style="background:${ki[1]}22;color:${ki[1]};">${escapeHtml(title.charAt(0).toUpperCase())}</div>
        <div class="lr-main"><div class="lr-t">${escapeHtml(title)}${t.templateId ? '<span class="lr-chip">recorrente</span>' : ''}${t.auto ? '<span class="lr-chip">automático</span>' : ''}</div><div class="lr-s">${ki[0]}<span class="lr-sub"> · ${formatDatePT(t.date).slice(0,5)}</span></div></div>
        <div class="lr-c lr-who ${t.fromOwner===t.toOwner?(t.fromOwner==='afonso'?'a':'l'):'c'}">${escapeHtml(t.fromOwner===t.toOwner ? OWNER_LABEL[t.fromOwner] : (OWNER_LABEL[t.fromOwner]+' para '+OWNER_LABEL[t.toOwner]))}</div><div class="lr-c"></div>
        <div class="lr-amt"><b class="money-blur">${fmtMoney(t.amount)}</b><small><button type="button" class="lr-toggle" data-toggle-considera="${t.id}" title="Conta para poupança? Clica para mudar" style="color:${considera?'var(--income)':'var(--text-dim)'};">${considera ? 'conta' : 'não conta'}</button></small></div>
        <div class="lr-act"><button class="icon-btn" data-del-transfer="${t.id}" title="Remover">✕</button></div></div>`;
    });
    html += '</div>';
  });
  container.innerHTML = html;

  container.querySelectorAll('[data-toggle-considera]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = btn.getAttribute('data-toggle-considera');
      const t = state.transfers.find(x=>x.id===id);
      if(t){ t.considerarPoupanca = (t.considerarPoupanca === false); }
      saveState(); renderAll();
      showToast('Atualizado.');
    });
  });
  container.querySelectorAll('[data-del-transfer]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const id = btn.getAttribute('data-del-transfer');
      const t = state.transfers.find(x=>x.id===id);
      if(t && t.templateId){
        const tpl = state.recurring.find(x=>x.id===t.templateId);
        if(tpl){ tpl.skippedMonths = tpl.skippedMonths || []; const m = t.date.slice(0,7); if(!tpl.skippedMonths.includes(m)) tpl.skippedMonths.push(m); }
      }
      if(t && t.prodAdj && t.fromSub){ const pr=state.investmentProducts.find(x=>'p:'+x.id===t.fromSub); if(pr) pr.currentValue=(Number(pr.currentValue)||0)+(Number(t.amount)||0); }
      state.transfers = state.transfers.filter(x=>x.id !== id);
      saveState(); renderAll(); showToast('Transferência removida.');
    });
  });
}

/* ======================= RENDER: DESPESAS FUTURAS ======================= */
function updateFuturaQuemOptions(){
  const sel = document.getElementById('f-quem');
  const opts = isSingleUser() ? ['afonso'] : ['afonso','leonor','conjunto'];
  sel.innerHTML = opts.map(o=>`<option value="${o}">${o==='conjunto'?'Conjunto (dividido)':OWNER_LABEL[o]}</option>`).join('');
  toggleFuturaSplitWrap();
}
function populateFuturaCategorySelect(keepValue){
  const sel = document.getElementById('f-categoria');
  const prev = keepValue || sel.value;
  const cats = getFuturaCategories();
  sel.innerHTML = categorySelectOptionsHtml(cats);
  if(cats.includes(prev)) sel.value = prev;
}
function toggleFuturaSplitWrap(){
  document.getElementById('f-split-wrap').style.display = document.getElementById('f-quem').value === 'conjunto' ? 'flex' : 'none';
}
// Barra temporal de cada despesa: o que tens (excedente de poupança acima do fundo de emergência de
// 12 meses, a crescer ao ritmo atual, + o investimento alocado com juros) contra o custo.
function futAllocs(f){ return f.allocs || (f.alloc ? [f.alloc] : []); }
function futAllocSum(f){ return futAllocs(f).reduce((t,a)=>t+(Number(a.amount)||0),0); }
// Fundo de emergência (12 meses) com a Renda atual e com a Renda simulada a 732,67 €.
function fundTargetsBoth(){
  const f = computeHouseholdEmergencyFund(); let alt = null;
  const tpl = state.recurring.find(t => t.category === 'Renda' && t.kind === 'despesa');
  if(tpl){ const o = tpl.amount; tpl.amount = 732.67; try{ alt = computeHouseholdEmergencyFund().target12; } finally { tpl.amount = o; } }
  return { cur: f.target12, alt };
}
function futureTimelineCtx(nowK){
  const fund = computeHouseholdEmergencyFund(), rate = computeFutureFeasibilityTimeline().monthlyRate || 0;
  const allocAll = state.future.reduce((t,f)=>t+futAllocSum(f),0);
  return { target:fund.target12||0, base:(fund.totalSavings||0), rate };
}
function ownerMonthlyBase(o){
  return computeMonthlySavingsContribution(o,'poupanca',false) + computeMonthlySavingsContribution(o,'investimento',false);
}
function futureAllocSeries(f, nowK){
  const items = futAllocs(f).map(a=>({a, p:state.investmentProducts.find(x=>x.id===a.pid)})).filter(x=>x.p);
  if(!items.length) return null;
  const n = Math.max(0, monthsBetweenKeys(nowK, f.month));
  const monthly = { afonso: Number(f.monthly)>0 ? Number(f.monthly) : ownerMonthlyBase('afonso'), leonor: Number(f.monthlyL)>0 ? Number(f.monthlyL) : ownerMonthlyBase('leonor') };
  const bal = items.map(x=>Number(x.a.amount)||0);
  const inv=[], sur=[], mon=[], vals=[];
  let monAcc = 0;
  const NMAX = Math.max(n, 240);
  for(let m=0;m<=NMAX;m++){
    if(m>0){
      // O dinheiro que juntas por mês (normal e de subsídio) também é posto a render, à taxa média
      // dos investimentos alocados a esta despesa.
      let wSum = 0, wRate = 0;
      items.forEach((x,k)=>{ let ra=0; try{ ra=Number(ivRateAt(x.p, addMonths(nowK,m)+'-01'))||0; }catch(e){ ra=Number(x.p.annualRate)||0; } const w = Number(x.a.amount)||0; wSum += w; wRate += w*ra; bal[k]*=Math.pow(1+ra/100,1/12); });
      const avgRa = wSum > 0 ? wRate/wSum : 0;
      const key = addMonths(nowK, m);
      let add = 0; OWNERS.forEach(o=>{ add += monthly[o] + futureSubsidyUplift(key, [o]); });
      monAcc = (monAcc + add) * Math.pow(1+avgRa/100, 1/12);
    }
    const iv = bal.reduce((t,v)=>t+v,0);
    inv.push(iv); sur.push(0); mon.push(monAcc); vals.push(iv+monAcc);
  }
  const cost = Number(f.amount)||0;
  const cov = vals.findIndex(v=>v>=cost);
  const horizon = cov >= 0 ? Math.min(NMAX, cov + 2) : n;
  return { items, n, vals, inv, sur, mon, monthly, cov, horizon };
}
function drawFutureTimeline(container, f, nowK){
  const box = container.querySelector(`[data-fu-tl="${f.id}"]`), sum = container.querySelector(`[data-fu-sum="${f.id}"]`);
  const r = futureAllocSeries(f, nowK); if(!box || !r) return;
  const cost = Number(f.amount)||0, now = r.vals[0], end = r.vals[r.n];
  const falta = Math.max(0, cost - end);
  const vals = r.vals.slice(0, r.horizon+1);
  const fb = fundTargetsBoth();
  const labels = vals.map((_,i)=>{ const k = addMonths(nowK, i); return (i===0?'Hoje':monthNamesShort[parseInt(k.slice(5),10)-1]+' '+k.slice(2,4)); });
  const tile = (l,v,cls)=>`<div class="stat" style="padding:10px 12px;"><div class="lbl" style="margin-bottom:4px;">${l}</div><div class="val ${cls||''}" style="font-size:18px;">${v}</div></div>`;
  sum.innerHTML = `<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:8px; margin-top:10px;">
    ${tile('Tenho hoje', fmtMoney(now))}${tile('Em '+monthLabel(f.month), fmtMoney(end))}${tile(end-cost>=0?'Sobra depois da despesa':'Falta para a despesa', fmtMoney(Math.abs(end-cost)), end-cost>=0?'':'gold')}${tile(falta>0.005?'Falta':'Estado', falta>0.005?fmtMoney(falta):'Coberta', 'gold')}</div>`
    + (()=>{ const left = end - cost, fb2 = fundTargetsBoth();
      const chip = (l,t)=>{ const d = left - t; return `<span style="display:inline-flex; align-items:baseline; gap:6px; padding:3px 10px; border:1px solid var(--border-soft); border-radius:999px; background:var(--surface); font-size:12px; white-space:nowrap;"><span style="color:var(--text-dim);">${l}</span><strong>${fmtMoney(Math.abs(d))}</strong><span style="color:${d>=0?'var(--income)':'var(--expense)'};">${d>=0?'acima':'abaixo'}</span></span>`; };
      let h = `<div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:8px;"><span class="micro" style="margin-right:2px;">Face ao fundo de emergência:</span>`;
      if(fb2.cur>0) h += chip('renda atual', fb2.cur);
      if(fb2.alt>0 && Math.abs(fb2.alt-fb2.cur)>1) h += chip('renda 732,67 €', fb2.alt);
      return h + '</div>'; })();
  drawHoverChart(box, { h:280, labels, tipTitle:i=>labels[i],
    series:[ {name:'Tenho (total)', color:'#1f8a5c', values:vals, area:true}, {name:'Custo da despesa', color:'#b04a3e', values:vals.map(()=>cost), dash:true} ].concat(fb.cur>0?[{name:'Fundo de emergência (renda atual)', color:'#c9a227', values:vals.map(()=>fb.cur), dash:true, width:1.5}]:[]).concat(fb.alt>0 && Math.abs(fb.alt-fb.cur)>1?[{name:'Fundo de emergência (renda 732,67 €)', color:'#8a5cc2', values:vals.map(()=>fb.alt), dash:true, width:1.5}]:[]),
    tipExtra:i=>`<br><span style="color:#8fe0b9">Falta: ${fmtMoney(Math.max(0,cost-vals[i]))}</span>` });
}
let allocRows = [];
function ivAllocated(pid, exceptId){
  return (state.future||[]).filter(f=>f.id!==exceptId).reduce((t,f)=>t+futAllocs(f).filter(a=>a.pid===pid).reduce((x,a)=>x+(Number(a.amount)||0),0),0);
}
function ivAvailable(p, exceptId){ return Math.max(0, (Number(p.currentValue)||0) - ivAllocated(p.id, exceptId)); }
function refreshAllocUI(){
  const list = document.getElementById('f-alloc-list'); if(!list) return;
  try{ document.getElementById('f-monthly').placeholder = 'Projeções: ' + fmtMoney(ownerMonthlyBase('afonso')); document.getElementById('f-monthly-l').placeholder = 'Projeções: ' + fmtMoney(ownerMonthlyBase('leonor')); }catch(e){}
  const prods = state.investmentProducts || [];
  document.getElementById('f-alloc-wrap').style.display = prods.length ? '' : 'none';
  let ex = null; try{ ex = editingFutureId; }catch(e){}
  allocRows = allocRows.filter(r=>prods.some(p=>p.id===r.pid));
  list.innerHTML = allocRows.map((r,i)=>{
    const used = new Set(allocRows.filter((_,k)=>k!==i).map(x=>x.pid));
    const p = prods.find(x=>x.id===r.pid), av = p ? ivAvailable(p, ex) : 0;
    return `<div class="alloc-row" data-i="${i}" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:8px;">
      <select data-a="prod" style="flex:1 1 220px;">${prods.filter(x=>!used.has(x.id)).map(x=>`<option value="${x.id}" ${x.id===r.pid?'selected':''}>${escapeHtml(x.name)} — disponível ${fmtMoney(ivAvailable(x, ex))}</option>`).join('')}</select>
      <button type="button" class="btn small ${r.mode==='tudo'?'':'secondary'}" data-a="all">Usar tudo</button>
      <button type="button" class="btn small ${r.mode==='parte'?'':'secondary'}" data-a="part">Usar parte</button>
      ${r.mode==='parte'?`<input type="number" data-a="amt" step="any" min="0" max="${av}" value="${r.amount||''}" placeholder="Valor (€)" style="width:130px;">`:''}
      <button type="button" class="icon-btn" data-a="del" title="Remover">✕</button>
      <div class="field-hint" style="flex:1 1 100%; margin:0;">${r.mode==='tudo'?`Vão ser alocados ${fmtMoney(av)}.`:`Máximo disponível: ${fmtMoney(av)} (valor registado: ${fmtMoney(p?p.currentValue:0)}).`}</div>
    </div>`;
  }).join('');
  const addBtn = document.getElementById('f-alloc-add');
  addBtn.style.display = (allocRows.length < prods.length) ? '' : 'none';
}
function allocAdd(){
  const prods = state.investmentProducts||[], used = new Set(allocRows.map(r=>r.pid));
  const p = prods.find(x=>!used.has(x.id)); if(!p) return;
  allocRows.push({ pid:p.id, mode:null, amount:0 }); refreshAllocUI();
}
function futureAllocsFromForm(){
  let ex = null; try{ ex = editingFutureId; }catch(e){}
  const out = [];
  allocRows.forEach(r=>{
    const p = state.investmentProducts.find(x=>x.id===r.pid); if(!p || !r.mode) return;
    const av = ivAvailable(p, ex);
    const amount = r.mode==='tudo' ? av : Math.min(av, Number(r.amount)||0);
    if(amount > 0) out.push({ pid:r.pid, amount, mode:r.mode });
  });
  return out;
}
function renderFuturas(){
  refreshAllocUI();
  const rows = [...state.future].sort((a,b)=> a.month.localeCompare(b.month));
  const container = document.getElementById('tabela-futuras'), hero = document.getElementById('futuras-hero');
  const nowK = monthKey(new Date());
  const emo = c => { c=(c||'').toLowerCase(); return /casa|obra|renda|habita/.test(c)?'':/carro|auto|transp|combust/.test(c)?'':/viag|f[eé]rias|lazer/.test(c)?'':/sa[uú]de|m[eé]dic/.test(c)?'':/solar|energia|luz/.test(c)?'':/educa|curso/.test(c)?'':''; };
  const upcoming = rows.filter(f=>f.month >= nowK), past = rows.filter(f=>f.month < nowK);
  const total = upcoming.reduce((s,f)=>s+f.amount,0);
  const byOwner = o => upcoming.filter(f=>f.owner===o).reduce((s,f)=>s+f.amount,0);
  const byAcc = {}; upcoming.forEach(f=>{ byAcc[f.account]=(byAcc[f.account]||0)+f.amount; });
  const next = upcoming[0];
  const mAway = f => monthsBetweenKeys(nowK, f.month);
  const away = f => { const n = mAway(f); return n<=0 ? 'este mês' : n===1 ? 'para o mês que vem' : 'daqui a '+(n>=12 ? Math.floor(n/12)+(Math.floor(n/12)===1?' ano':' anos')+(n%12?' e '+(n%12)+(n%12===1?' mês':' meses'):'') : n+' meses'); };
  hero.innerHTML = `<div class="fu-hero">
    <div class="fu-top"><div><div class="cr-lbl">A caminho</div><div class="cr-big">${fmtMoney(total)}</div><div class="fu-sub">${upcoming.length} ${upcoming.length===1?'despesa planeada':'despesas planeadas'}${past.length?' · '+past.length+' já '+(past.length===1?'passou':'passaram'):''}</div></div>
      ${next?`<div class="fu-next"><div class="cr-lbl">A próxima</div><b>${escapeHtml(next.name)}</b><span>${monthLabel(next.month)} · ${away(next)}</span></div>`:''}
      <button type="button" class="btn" id="fu-add">Nova despesa</button></div>
    ${upcoming.length?`<div class="cr-chips">${OWNERS.map(o=>byOwner(o)>0?`<span class="cr-chip">${OWNER_LABEL[o]} <b>${fmtMoney(byOwner(o))}</b></span>`:'').join('')}${byOwner('conjunto')>0?`<span class="cr-chip">Conjunto <b>${fmtMoney(byOwner('conjunto'))}</b></span>`:''}${Object.keys(byAcc).map(k=>`<span class="cr-chip">sai da ${ACCOUNT_TYPE_LABEL[k]} <b>${fmtMoney(byAcc[k])}</b></span>`).join('')}</div>`:''}
  </div>`;
  const addBtn = document.getElementById('fu-add'); if(addBtn) addBtn.addEventListener('click', ()=>{ const c=document.getElementById('futura-form-card'); const show=c.style.display==='none'; if(show){ cancelEditFuture(); } c.style.display=show?'':'none'; if(show) c.scrollIntoView({behavior:'smooth',block:'start'}); });
  if(rows.length === 0){ container.innerHTML = '<div class="empty">Ainda não planeaste nenhuma despesa futura. Carrega em "Nova despesa".</div>'; return; }
  const maxAmt = Math.max(...rows.map(f=>f.amount),1);
  const card = (f, isPast) => {
    const quemHtml = f.owner === 'conjunto' ? `<span class="tag">Conjunto</span>` : `<span class="tag ${f.owner==='afonso'?'tag-afonso':'tag-leonor'}">${OWNER_LABEL[f.owner]}</span>`;
    const [yy,mm] = f.month.split('-'); const mon = monthLabel(f.month).split(' ')[0];
    return `<div class="fu-card ${isPast?'past':''}${(futAllocs(f).length && !isPast)?' wide':''}">
      <div class="fu-date"><b>${mon}</b><span>${yy}</span></div>
      <div class="fu-main"><div class="fu-name">${emo(f.category)} ${escapeHtml(f.name)}</div>
        <div class="fu-meta">${quemHtml} <span class="tag">${f.category}</span> <span class="fu-acc">sai da ${ACCOUNT_TYPE_LABEL[f.account]}</span>${futAllocs(f).map(a=>{const ip=state.investmentProducts.find(x=>x.id===a.pid);return ip?` <span class="tag">${fmtMoney(a.amount)} de ${escapeHtml(ip.name)}</span>`:'';}).join('')}</div>
        <div class="fu-bar"><i style="width:${(f.amount/maxAmt*100).toFixed(1)}%"></i></div></div>
      <div class="fu-right"><div class="fu-val">${fmtMoney(f.amount)}</div><div class="fu-away">${isPast?'já passou':away(f)}</div>
        <div class="row-actions"><button class="icon-btn" data-edit-future="${f.id}" title="Editar">✎</button><button class="icon-btn" data-del-future="${f.id}" title="Remover">✕</button></div></div>
    ${(futAllocs(f).length && !isPast && futAllocs(f).some(a=>state.investmentProducts.some(x=>x.id===a.pid)))?`<div class="fu-tlsum" data-fu-sum="${f.id}"></div><div class="fu-tl" data-fu-tl="${f.id}" style="margin-top:8px;"></div>`:''}
    </div>`;
  };
  let html = '';
  const years = [...new Set(upcoming.map(f=>f.month.slice(0,4)))];
  years.forEach(y=>{ const list = upcoming.filter(f=>f.month.startsWith(y)); html += `<div class="fu-year"><span>${y}</span><i></i><em>${fmtMoney(list.reduce((s,f)=>s+f.amount,0))}</em></div><div class="fu-list">${list.map(f=>card(f,false)).join('')}</div>`; });
  if(past.length) html += `<div class="fu-year"><span>Já passaram</span><i></i></div><div class="fu-list">${past.map(f=>card(f,true)).join('')}</div>`;
  container.innerHTML = html;

  rows.forEach(f=>{ if(futAllocs(f).length && f.month >= nowK) try{ drawFutureTimeline(container, f, nowK); }catch(e){ console.error(e); } });
  container.querySelectorAll('[data-edit-future]').forEach(btn=>{
    btn.addEventListener('click', ()=> startEditFuture(btn.getAttribute('data-edit-future')));
  });
  container.querySelectorAll('[data-del-future]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      state.future = state.future.filter(f=>f.id !== btn.getAttribute('data-del-future'));
      saveState(); renderAll(); showToast('Despesa futura removida.');
    });
  });
}

/* ======================= PROJECTIONS ======================= */
function computeFallbackMonthlyDeltasFromRecurring(){
  const mKey = monthKey(new Date());
  const deltas = {}; ALL_ACCOUNT_KEYS.forEach(k=>deltas[k]=0);
  let totalIncome = 0;
  state.recurring.forEach(tpl=>{
    if(!tpl.active) return;
    const amt = templateAmountForMonth(tpl, mKey);
    if(tpl.kind === 'receita'){
      if(OWNERS.includes(tpl.owner)){ deltas[accKey(tpl.owner,'corrente')] += amt; totalIncome += amt; }
    } else if(tpl.kind === 'despesa'){
      if(OWNERS.includes(tpl.owner)){
        deltas[accKey(tpl.owner,'corrente')] -= amt;
      } else if(tpl.owner === 'conjunto'){
        const shares = splitShares(amt, tpl.splitType, tpl.splitPercentAfonso);
        deltas['afonso_corrente'] -= shares.afonso;
        deltas['leonor_corrente'] -= shares.leonor;
      }
    } else if(tpl.kind === 'transferencia'){
      deltas[accKey(tpl.owner,'corrente')] -= amt;
      deltas[accKey(tpl.owner, tpl.paraTipo||'poupanca')] += amt;
    }
  });
  // Safety margin: recurring templates never capture 100% of real life (restaurantes,
  // compras avulsas, imprevistos). Assume a % of total recurring income goes to this,
  // so the estimate isn't unrealistically optimistic before there's real history.
  const folgaPct = (state.settings.projectionFolgaPct != null) ? state.settings.projectionFolgaPct : 10;
  const folgaTotal = totalIncome * (folgaPct/100);
  deltas.afonso_corrente -= folgaTotal/2;
  deltas.leonor_corrente -= folgaTotal/2;
  deltas.monthsUsed = 0;
  deltas.usingFallback = true;
  deltas.folgaApplied = folgaTotal;
  return deltas;
}
function computeActualTransferToTypeThisMonth(owner, toType){
  // Usa o mesmo CICLO (desde a última vez que confirmaste "Já recebi") que o resto da app —
  // não o mês de calendário. Ex: se confirmas o salário de Setembro a 25 de Agosto, tudo o que
  // transferires a partir daí conta para o ciclo "Setembro", mesmo com data de calendário em Agosto.
  const mKey = monthKey(new Date());
  const today = todayISO();
  const cycleStart = computeCycleStart(owner);
  let net = 0;
  state.transfers.forEach(t=>{
    if(t.fromOwner !== owner || t.toOwner !== owner) return;
    const inWindow = cycleStart ? (t.date >= cycleStart && t.date <= today) : (t.date.slice(0,7) === mKey);
    if(!inWindow) return;
    if(t.considerarPoupanca === false) return;
    if(t.toType === toType) net += Number(t.amount)||0;
    if(t.fromType === toType) net -= Number(t.amount)||0;
  });
  return net;
}
function computeAverageMonthlyDeltas(lookbackMonths){
  const tl = computeBalancesTimeline();
  if(tl.length < 2) return computeFallbackMonthlyDeltasFromRecurring();
  const deltas = [];
  for(let i=1;i<tl.length;i++){ const d = {}; ALL_ACCOUNT_KEYS.forEach(k => d[k] = tl[i][k] - tl[i-1][k]); deltas.push(d); }
  // The very first delta is always a one-off "cold start" artifact: income only starts being
  // recognized the month AFTER it's earned, so the transition into the first tracked month
  // always looks like an artificially huge jump (everything unlocking at once). Drop it so the
  // projection reflects steady-state months, not that one-time bootstrap effect.
  const steadyDeltas = deltas.slice(1);
  if(steadyDeltas.length === 0) return computeFallbackMonthlyDeltasFromRecurring();
  const slice = lookbackMonths >= steadyDeltas.length ? steadyDeltas : steadyDeltas.slice(-lookbackMonths);
  const n = slice.length || 1;
  const sum = {}; ALL_ACCOUNT_KEYS.forEach(k=>sum[k]=0);
  slice.forEach(d => ALL_ACCOUNT_KEYS.forEach(k => sum[k] += d[k]));
  const avg = {}; ALL_ACCOUNT_KEYS.forEach(k => avg[k] = sum[k]/n);
  avg.monthsUsed = n;
  return avg;
}
function computeMonthlySavingsContribution(owner, toType, isFirstMonth, key){
  const ps = (state.settings.projSavings||{})[owner];
  // A caixa "Poupança mensal considerada" é o total que se poupa: não se soma a fatia dos Produtos por cima.
  // Vale também para o 1º mês (em vez das transferências reais).
  // Esse total divide-se em Poupança / Produtos / Amortização ("Como dividir esse dinheiro"), sem duplicar nada.
  if(ps && ps.normal != null){ const a = computeOwnerAllocation(owner, key); return toType === 'poupanca' ? a.poupanca : a.produtos; }
  if(isFirstMonth) return computeActualTransferToTypeThisMonth(owner, toType);
  const desired = state.settings.desiredMonthlySavings && state.settings.desiredMonthlySavings[owner];
  if(desired != null){
    // A desired value replaces the assumption entirely — applied fully to poupança, since
    // "produtos" already has its own dedicated allocation via the Poupança/Produtos split.
    const a = computeOwnerAllocation(owner);
    return (toType === 'investimento') ? a.produtos : Math.max(0, desired - a.produtos);
  }
  // Fora do modo "valor desejado", a poupança e os investimentos vêm sempre do modelo de duas
  // camadas (Crédito Habitação / "Como dividir esse dinheiro"): a base de poupança de cada
  // pessoa divide-se em Poupança / Produtos / Amortização — o que sobra para Produtos é o que
  // conta aqui como contribuição para Investimentos.
  const a = computeOwnerAllocation(owner);
  return toType === 'investimento' ? a.produtos : a.poupanca;
}
// Reconstrói o que a projeção "diria" mês a mês, desde o 1º mês com dados reais até hoje — sem
// NUNCA usar nenhuma transferência real, só o modelo assumido (Crédito Habitação / valor
// desejado), tal como a projeção normal usa a partir do 2º mês em diante. Isto dá-te uma previsão
// "pura", independente do que realmente aconteceu — para comparares genuinamente "o que estava
// previsto" com "o que aconteceu de verdade", em vez de comparares a realidade com ela própria
// (o que dava sempre 0% de diferença, sem nunca mostrar discrepância nenhuma).
function savingsBreakdown(owner){
  const bal = currentBalances(), total = Number(bal[accKey(owner,'poupanca')])||0;
  const gr = (state.settings.returnRates||{}).poupanca||0;
  const rows = [];
  const given = p => (p.reforcos||[]).filter(r=>r.por && r.por!==p.owner).reduce((a,r)=>a+(Number(r.amount)||0),0);
  (state.investmentProducts||[]).filter(p=>p.owner===owner && p.inSavings && p.type==='Depósito a prazo').forEach(p=>
    rows.push({ id:'p:'+p.id, name:p.name, bank:p.bank, amount:(Number(p.currentValue)||0)-given(p), rate:Number(ivRateAt(p,todayISO()))||0, kind:'prod' }));
  (state.investmentProducts||[]).filter(p=>p.owner!==owner && p.inSavings && p.type==='Depósito a prazo').forEach(p=>{
    const sh=(p.reforcos||[]).filter(r=>r.por===owner).reduce((a,r)=>a+(Number(r.amount)||0),0);
    if(sh>0.004) rows.push({ id:'ps:'+p.id, name:p.name+' (dinheiro teu)', bank:p.bank, amount:sh, rate:Number(ivRateAt(p,todayISO()))||0, kind:'prod' }); });
  (state.savingsSubs||[]).filter(x=>x.owner===owner).forEach(x=>
    rows.push({ id:x.id, name:x.name, bank:x.bank, amount:Number(x.amount)||0, rate:Number(x.rate)||0, kind:'sub' }));
  (state.transfers||[]).forEach(t=>{
    if(t.date > todayISO()) return;
    rows.forEach(r=>{
      if(r.kind==='prod') return; // o valor do produto já inclui os reforços registados
      if(t.fromSub===r.id && t.fromOwner===owner && t.fromType==='poupanca') r.amount -= Number(t.amount)||0;
      if(t.toSub===r.id && t.toOwner===owner && t.toType==='poupanca') r.amount += Number(t.amount)||0;
    });
  });
  if(owner==='leonor' && leoSnap()){
    const own=Number(leoSnap().poupanca)||0, shr=rows.filter(r=>r.id.startsWith('ps:')).reduce((a,r)=>a+r.amount,0);
    const rr=rows.filter(r=>r.id.startsWith('ps:'));
    if(own>0.004 || !rr.length) rr.push({ id:'rest', name:'Restante', amount:own, rate:gr, kind:'rest' });
    return { rows: rr, total: own+shr };
  }
  const used = rows.reduce((a,r)=>a+r.amount,0);
  const rest = Math.max(0, total - used);
  if(rest > 0.004 || !rows.length) rows.push({ id:'rest', name:'Restante', amount:rest, rate:gr, kind:'rest' });
  return { rows, total: Math.max(total, used) };
}
function poupRate(owner){
  { const ov = state.settings.poupRate; if(ov !== '' && ov != null && !isNaN(Number(ov))) return Number(ov); }
  const b = savingsBreakdown(owner);
  if(b.total <= 0) return (state.settings.returnRates||{}).poupanca||0;
  return b.rows.reduce((a,r)=>a+r.amount*r.rate,0)/b.total;
}
function openSavSubsModal(owner){
  let m = document.getElementById('savings-modal');
  if(!m){ m = document.createElement('div'); m.className='modal-overlay'; m.id='savings-modal'; document.body.appendChild(m);
    m.addEventListener('click', e=>{ if(e.target===m) m.classList.remove('show'); }); }
  const b = savingsBreakdown(owner), nm = OWNER_LABEL[owner];
  const row = r => `<div class="sv-row"><div class="sv-n"><b>${escapeHtml(r.name)}</b>${r.bank?` <span class="muted">${escapeHtml(r.bank)}</span>`:''}</div><div class="sv-r">${(Math.round(r.rate*100)/100).toString().replace('.',',')}%</div><div class="sv-a money-blur">${fmtMoney(r.amount)}</div>${r.kind==='sub'?`<button class="btn secondary sv-x" data-del="${r.id}">Apagar</button>`:'<span></span>'}</div>`;
  m.innerHTML = `<div class="modal-box"><div class="modal-title">Poupança de ${escapeHtml(nm)}</div>
    <div class="modal-body"><div class="sv-list">${b.rows.map(row).join('')}</div>
    <div class="sv-tot"><span>Total</span><b class="money-blur">${fmtMoney(b.total)}</b><span>Taxa média ${(Math.round(poupRate(owner)*100)/100).toString().replace('.',',')}%</span></div>
    <div class="sv-add"><input id="sv-name" class="set-pill" placeholder="Conta"><input id="sv-amt" class="set-pill" type="number" step="0.01" placeholder="Valor"><input id="sv-rate" class="set-pill" type="number" step="0.01" placeholder="Taxa %"><button class="btn" id="sv-save">Adicionar</button></div></div>
    <div class="modal-actions"><button class="btn secondary" id="sv-close">Fechar</button></div></div>`;
  m.classList.add('show');
  m.querySelector('#sv-close').onclick = ()=>m.classList.remove('show');
  m.querySelectorAll('[data-del]').forEach(bt=>bt.onclick=()=>{ state.savingsSubs = state.savingsSubs.filter(x=>x.id!==bt.dataset.del); saveState(); renderAll(); openSavSubsModal(owner); });
  m.querySelector('#sv-save').onclick = ()=>{
    const name = m.querySelector('#sv-name').value.trim(), amount = parseFloat(m.querySelector('#sv-amt').value), rate = parseFloat(m.querySelector('#sv-rate').value);
    if(!name || !(amount>=0) || !(rate>=0)) return;
    state.savingsSubs.push({ id:uid(), owner, name, amount, rate }); saveState(); renderAll(); openSavSubsModal(owner);
  };
}
window.openSavSubsModal = openSavSubsModal;
function openInvSumModal(owner){
  let m = document.getElementById('invsum-modal');
  if(!m){ m = document.createElement('div'); m.className='modal-overlay'; m.id='invsum-modal'; document.body.appendChild(m);
    m.addEventListener('click', e=>{ if(e.target===m) m.classList.remove('show'); }); }
  const nm = OWNER_LABEL[owner], ps = (state.investmentProducts||[]).filter(p=>p.owner===owner && p.type!=='Depósito a prazo' && p.type!=='Certificados de Aforro');
  const tot = liveBalances()[accKey(owner,'investimento')]||0;
  const row = p => `<div class="sv-row"><div class="sv-n"><b>${escapeHtml(p.name)}</b> <span class="muted">${escapeHtml(p.type)}${p.bank?' · '+escapeHtml(p.bank):''}</span></div><div class="sv-r"></div><div class="sv-a money-blur">${fmtMoney(Number(p.currentValue)||0)}</div><span></span></div>`;
  const used = ps.reduce((a,p)=>a+(Number(p.currentValue)||0),0), rest = Math.max(0, tot-used);
  m.innerHTML = `<div class="modal-box"><div class="modal-title">Investimentos de ${escapeHtml(nm)}</div>
    <div class="modal-body"><div class="sv-list">${ps.map(row).join('')}${rest>0.004?`<div class="sv-row"><div class="sv-n"><b>Restante</b></div><div class="sv-r"></div><div class="sv-a money-blur">${fmtMoney(rest)}</div><span></span></div>`:''}${!ps.length&&rest<=0.004?'<p class="empty">Sem investimentos.</p>':''}</div>
    <div class="sv-tot"><span>Total</span><b class="money-blur">${fmtMoney(tot)}</b><span></span></div></div>
    <div class="modal-actions"><button class="btn secondary" id="iv-close">Fechar</button></div></div>`;
  m.classList.add('show');
  m.querySelector('#iv-close').onclick = ()=>m.classList.remove('show');
}
window.openInvSumModal = openInvSumModal;
function computeBackfilledProjection(anchorMonth){
  const nowKey = monthKey(new Date());
  const realByMonthLocal = {};
  computeBalancesTimeline().forEach(r => { realByMonthLocal[r.month] = r; });
  const anchorBal = realByMonthLocal[anchorMonth] || (() => { const b={}; ALL_ACCOUNT_KEYS.forEach(k=>b[k]=Number(state.initial[k])||0); return b; })();
  const rates = state.settings.returnRates || { poupanca:0, investimento:0 };
  const monthlyRatePoupanca = Math.pow(1 + (rates.poupanca||0)/100, 1/12) - 1;
  const monthlyRateInvest = Math.pow(1 + (rates.investimento||0)/100, 1/12) - 1;
  let cur = {};
  OWNERS.forEach(o=>{
    cur[accKey(o,'poupanca')] = Number(anchorBal[accKey(o,'poupanca')])||0;
    cur[accKey(o,'investimento')] = Number(anchorBal[accKey(o,'investimento')])||0;
    cur[accKey(o,'corrente')] = Number(anchorBal[accKey(o,'corrente')])||0; // fica fixa — o modelo não prevê a conta à ordem
  });
  const months = enumerateMonths(anchorMonth, nowKey);
  const results = [{...cur, month: anchorMonth}];
  for(let i=1;i<months.length;i++){
    const key = months[i];
    OWNERS.forEach(owner=>{
      ['poupanca','investimento'].forEach(toType=>{
        cur[accKey(owner,toType)] += computeMonthlySavingsContribution(owner, toType, false);
      });
      cur[accKey(owner,'poupanca')] *= (1 + monthlyRatePoupanca);
      cur[accKey(owner,'investimento')] *= (1 + monthlyRateInvest);
    });
    results.push({...cur, month:key});
  }
  return results;
}
// Certificados de Aforro: cada tranche capitaliza a cada 3 meses, com a sua taxa, e os juros pagam imposto (mesma logica de caNet).
function caMonthIdx(key){ const [y,m] = key.split('-').map(Number); return y*12 + m - 1; }
function caProjValue(x, key){
  const [y,m] = key.split('-').map(Number), last = new Date(y, m, 0).getDate(), asOf = key + '-' + String(last).padStart(2,'0');
  const ov = (state.settings.prodRate||{})[x.id], hasOv = ov !== '' && ov != null && !isNaN(Number(ov)), today = todayISO();
  let t = 0;
  (x.p.holdings||[]).forEach(h=>{ if(!h.ca) return; const hh = hasOv ? Object.assign({}, h, { rates:(h.rates||[]).concat([{ from:today, rate:Number(ov) }]) }) : h; t += caNet(hh, asOf); });
  const e = caMonthIdx(key);
  x.vt.forEach(v=>{ const el = e - v.s, k = Math.floor(el/3), rem = el - 3*k, days = rem*30.4 + (last-1);
    const g = v.c * Math.pow(1 + v.r/100*3/12, k) * (1 + v.r/100*days/365);
    t += g > v.c ? v.c + (g - v.c)*(1 - CA_TAX) : g; });
  return t - x.adj;
}
function computeProjection(monthsAhead){
  const nowKey = monthKey(new Date());
  const bal = projectionStart();
  // Produtos de investimento (sem depósitos a prazo): crescem à taxa de cada um e pagam, primeiro,
  // as despesas futuras a que foram alocados.
  const prodList = (state.investmentProducts||[]).filter(p=>p.type!=='Depósito a prazo' && OWNERS.includes(p.owner)).map(p=>{ try{ ivEnsure(p); }catch(e){} const ca = p.type==='Certificados de Aforro' && (p.holdings||[]).some(h=>h.ca); return { id:p.id, owner:p.owner, p, v:Number(p.currentValue)||0, ca, vt:[], adj:0 }; });
  const futureQueue = (featOn('futuras') ? state.future : []).filter(f => f.account==='poupanca' || f.account==='investimento').map(f=>({...f, applied:false}));
  const hasLoan = hasLoanCfg();
  const mortgageMonthlyExtra = hasLoan ? computeMortgageMonthlyExtra() : 0;
  const mortgageAnnualBonus = hasLoan ? computeMortgageMonthlyPoupanca()*12*((state.mortgage.pctAnnualBonus||0)/100) : 0;
  const rates = state.settings.returnRates || { poupanca:0, investimento:0 };
  const monthlyRatePoupanca = Math.pow(1 + (rates.poupanca||0)/100, 1/12) - 1;
  const monthlyRateInvest = Math.pow(1 + (rates.investimento||0)/100, 1/12) - 1;
  const results = [];
  let flowP = 0, flowI = 0;
  let cur = {};
  OWNERS.forEach(o=>{
    cur[accKey(o,'poupanca')] = bal[accKey(o,'poupanca')];
    cur[accKey(o,'investimento')] = bal[accKey(o,'investimento')];
    cur[accKey(o,'corrente')] = bal[accKey(o,'corrente')]; // fica fixa — o modelo não prevê a conta à ordem, mas também não pode assumir que é zero
  });
  for(let i=1;i<=monthsAhead;i++){
    const key = addMonths(nowKey, i);
    const prodDep = {};
    if(prodList.length){ const T = OWNERS.reduce((t,o)=> t + computeMonthlySavingsContribution(o,'investimento',i===1,key), 0), sh = psShares(); prodList.forEach((x,ix)=>{ prodDep[x.id] = T * (sh[ix]||0) / 100; }); }
    OWNERS.forEach(owner=>{
      ['poupanca','investimento'].forEach(toType=>{
        let contrib = computeMonthlySavingsContribution(owner, toType, i===1, key);
        if(toType === 'investimento' && prodList.length){ contrib = 0; }
        // Meses de subsídio (Jun/Nov): só na Poupança (não Investimento/Produtos), e só quando
        // a contribuição vem do modelo assumido (não no 1º mês, que usa transferências reais).
        // Afonso: +75% sobre o valor normal desse mês. Leonor: valor fixo de 600€ (substitui).
        const psx = (state.settings.projSavings||{})[owner];
        if(psOverride(owner)){ /* ja considera os meses de subsidio */ }
        else if(toType === 'poupanca' && isDoubleSalaryMonth(key) && psx && psx.sub != null){
          contrib = psx.sub;
        } else if(toType === 'poupanca' && i !== 1 && isDoubleSalaryMonth(key)){
          if(owner === 'afonso') contrib *= 1.75;
          else if(owner === 'leonor') contrib = 600;
        }
        if(toType === 'poupanca'){ flowP += contrib; } else { flowI += contrib; }
        cur[accKey(owner,toType)] += contrib;
      });
      cur[accKey(owner,'poupanca')] *= (1 + Math.pow(1 + poupRate(owner)/100, 1/12) - 1);
      const pOwn = prodList.filter(x=>x.owner===owner);
      pOwn.forEach(x=>{ const dep = prodDep[x.id] || 0; if(dep){ x.v += dep; cur[accKey(owner,'investimento')] += dep; flowI += dep; if(x.ca){ let r0 = 0; try{ r0 = Number(ivRateAt(x.p, key+'-01'))||0; }catch(e){} const ov0 = (state.settings.prodRate||{})[x.id]; if(ov0 !== '' && ov0 != null && !isNaN(Number(ov0))) r0 = Number(ov0); x.vt.push({ c:dep, r:r0, s:caMonthIdx(key) }); } } });
      const pBefore = pOwn.reduce((t,x)=>t+x.v,0);
      pOwn.forEach(x=>{ if(x.ca){ x.v = caProjValue(x, key); return; } let ra=0; try{ ra=Number(ivRateAt(x.p, key+'-01'))||0; }catch(e){ ra=Number(x.p.annualRate)||0; } { const ov = (state.settings.prodRate||{})[x.id]; if(ov !== '' && ov != null && !isNaN(Number(ov))) ra = Number(ov); } x.v *= Math.pow(1+ra/100,1/12); });
      const pAfter = pOwn.reduce((t,x)=>t+x.v,0);
      cur[accKey(owner,'investimento')] = (cur[accKey(owner,'investimento')] - pBefore) * (1 + monthlyRateInvest) + pAfter;
    });
    // A partir do 2º mês, a amortização já está excluída da Poupança/Produtos pelo próprio
    // modelo de duas camadas (Crédito Habitação) — só se desconta aqui separadamente no 1º mês,
    // que usa transferências reais e não sabe nada sobre esse modelo.
    const psAll = state.settings.projSavings || {};
    const overridden = OWNERS.every(o=>psAll[o] && psAll[o].normal != null);
    if(i === 1 && hasLoan && !overridden && key >= (state.mortgage.startMonth || '0000-00')){
      const mortgageExtraThisMonth = mortgageMonthlyExtra * (isDoubleSalaryMonth(key) ? 2 : 1);
      cur.afonso_poupanca -= mortgageExtraThisMonth/2;
      cur.leonor_poupanca -= mortgageExtraThisMonth/2;
      flowP -= mortgageExtraThisMonth;
      if(key.slice(5,7) === '12'){
        cur.afonso_poupanca -= mortgageAnnualBonus/2;
        cur.leonor_poupanca -= mortgageAnnualBonus/2;
        flowP -= mortgageAnnualBonus;
      }
    }
    futureQueue.forEach(f=>{
      if(!f.applied && f.month === key){
        let amt = Number(f.amount)||0;
        // O que foi alocado a produtos sai desses produtos; só o resto sai da conta indicada.
        futAllocs(f).forEach(a=>{
          const x = prodList.find(q=>q.id===a.pid); if(!x) return;
          const take = Math.min(Number(a.amount)||0, x.v, amt); if(take<=0) return;
          x.v -= take; if(x.ca) x.adj += take; amt -= take; cur[accKey(x.owner,'investimento')] -= take; flowI -= take;
        });
        if(f.owner === 'conjunto'){
          const shares = splitShares(amt, f.splitType, f.splitPercentAfonso);
          cur[accKey('afonso', f.account)] -= shares.afonso;
          cur[accKey('leonor', f.account)] -= shares.leonor;
        } else { cur[accKey(f.owner, f.account)] -= amt; }
        if(f.account === 'poupanca') flowP -= amt; else flowI -= amt;
        f.applied = true;
      }
    });
    const snap = {...cur}; snap.month = key; snap.flowP = flowP; snap.flowI = flowI;
    results.push(snap);
  }
  return { results };
}
function syncProjSavingsInputs(){
  if(!state.settings.projSavings) state.settings.projSavings = { afonso:{normal:null,sub:null}, leonor:{normal:null,sub:null} };
  ['afonso','leonor'].forEach(o=>['normal','sub'].forEach(k=>{
    const el = document.getElementById(`ps-${o}-${k}`); if(!el || document.activeElement===el) return;
    const v = state.settings.projSavings[o][k]; el.value = v == null ? '' : v;
  }));
}
['afonso','leonor'].forEach(o=>['normal','sub'].forEach(k=>{
  const el = document.getElementById(`ps-${o}-${k}`); if(!el) return;
  el.addEventListener('change', ()=>{
    if(!state.settings.projSavings) state.settings.projSavings = { afonso:{normal:null,sub:null}, leonor:{normal:null,sub:null} };
    state.settings.projSavings[o][k] = el.value === '' ? null : Math.max(0, parseFloat(el.value)||0);
    saveState(); renderAll();
  });
}));

/* ======================= ORÇAMENTO ANUAL ======================= */
let orcYear = new Date().getFullYear(), orcView = 'casal';
function orcCfg(){
  const d = { prestacao:0, ajuda:0, pctAfonso:50, annualExtras:{afonso:0,leonor:0},
    wage:{ afonso:{normal:0,sub:0,meal:0,mealMonths:12}, leonor:{normal:0,sub:0,meal:0,mealMonths:12} },
    irs:{ afonso:{kind:'none',amount:0,month:6}, leonor:{kind:'none',amount:0,month:6} },
    cats:{}, budgetCats:{},
    split:[40,30,30] };
  const a = state.annualBudget || {};
  const m = Object.assign({}, d, a);
  m.wage = { afonso:Object.assign({},d.wage.afonso,(a.wage||{}).afonso), leonor:Object.assign({},d.wage.leonor,(a.wage||{}).leonor) };
  m.irs = { afonso:Object.assign({},d.irs.afonso,(a.irs||{}).afonso), leonor:Object.assign({},d.irs.leonor,(a.irs||{}).leonor) };
  m.cats = a.cats || {}; m.budgetCats = a.budgetCats || {};
  m.annualExtras = Object.assign({afonso:0,leonor:0}, a.annualExtras||{});
  if(!Array.isArray(m.split) || m.split.length!==3) m.split = d.split;
  return m;
}
function orcStore(){ if(!state.annualBudget) state.annualBudget = orcCfg(); return state.annualBudget; }
function orcRecTpls(kind){ return (state.recurring||[]).filter(t=>t.active && t.kind===kind); }
function orcCoveredCats(){ return new Set(orcRecTpls('despesa').map(t=>t.category).filter(Boolean)); }
function orcRentTpl(){ return orcRecTpls('despesa').find(t=>t.category==='Renda'||t.category==='Habitação') || null; }
function orcShare(tpl, amt, o){ if(tpl.owner===o) return amt; if(tpl.owner==='conjunto') return (splitShares(amt, tpl.splitType, tpl.splitPercentAfonso)[o])||0; return 0; }
function orcAjuda(c){ const e = Number(c.ajuda)||0; if(e>0) return e; const t=(state.recurring||[]).find(x=>x.kind==='receita' && x.category==='Ajuda'); return t ? (Number(t.amount)||0) : 0; }
function orcRecMonth(o, key, c){
  const r = { sal:0, sub:0, oth:0, pre:0, fix:0 };
  const dbl = isDoubleSalaryMonth(key), offIds = new Set(orcRecTpls('despesa').concat(orcRecTpls('receita')).filter(t=>t.offsetTemplateId).map(t=>t.offsetTemplateId));
  const sals = orcRecTpls('receita').filter(t=>t.owner===o && t.category==='Salário');
  if(sals.length){ sals.forEach(t=>{ const a = templateAmountForMonth(t, key); const base = dbl ? a/2 : a; r.sal += base; r.sub += a-base; }); }
  else { const w = Number(c.wage[o].normal)||0; r.sal = w; r.sub = dbl ? w : 0; }
  orcRecTpls('receita').forEach(t=>{ if(t.owner!==o || t.category==='Salário' || t.category==='Ajuda' || offIds.has(t.id)) return; r.oth += templateAmountForMonth(t, key); });
  const rent = orcRentTpl();
  orcRecTpls('despesa').forEach(t=>{
    let a = templateAmountForMonth(t, key);
    const isRent = rent && t.id===rent.id;
    if(isRent){ const off = t.offsetTemplateId && (state.recurring||[]).find(x=>x.id===t.offsetTemplateId && x.active); if(!off) a = Math.max(0, a - orcAjuda(c)); }
    const sh = orcShare(t, a, o);
    if(isRent) r.pre += sh; else r.fix += sh;
  });
  if(!rent){ const pa = Math.min(100,Math.max(0,Number(c.pctAfonso)||0))/100, net = Math.max(0,(Number(c.prestacao)||0)-orcAjuda(c)); r.pre = net*(o==='afonso'?pa:1-pa); }
  return r;
}
let orcOpenSecs = { casa:true, desp:true };
function orcSecOpen(k){ return orcOpenSecs[k] ? 'open' : ''; }
function orcRecAvg(o, c){ let t=0; for(let m=1;m<=12;m++) t += orcRecMonth(o, orcYear+'-'+String(m).padStart(2,'0'), c).fix; return t/12; }
function orcDailyAuto(){ return { afonso:{}, leonor:{} }; }
function orcDailyTotal(o, c){
  let t = 0, food = 0;
  Object.keys(c.cats||{}).forEach(cat=>{ if(orcCoveredCats().has(cat)) return;
    const a = Number(c.cats[cat] && c.cats[cat][o]) || 0;
    if(cat==='Alimentação' || cat==='Restauração' || cat==='Supermercado') food += a; else t += a;
  });
  // o cartão de refeição paga primeiro a Alimentação, a Restauração e o Supermercado; só o que passar disso é despesa
  const meal = (Number(c.wage[o].meal)||0) * Math.min(12,Math.max(0,Number(c.wage[o].mealMonths)))/12;
  return t + Math.max(0, food - meal);
}
function orcBudgetMonthly(o, c){
  let t = 0, food = 0, foodIn = 0;
  Object.keys(c.cats||{}).forEach(cat=>{ if(orcCoveredCats().has(cat)) return;
    const a = Number(c.cats[cat] && c.cats[cat][o]) || 0, inb = !(c.budgetCats && c.budgetCats[cat]===false);
    if(cat==='Alimentação' || cat==='Restauração' || cat==='Supermercado'){ food += a; if(inb) foodIn += a; }
    else if(inb) t += a;
  });
  const meal = (Number(c.wage[o].meal)||0) * Math.min(12,Math.max(0,Number(c.wage[o].mealMonths)))/12;
  return t + (food>0 ? Math.max(0, food - meal) * foodIn / food : 0);
}
function orcCompute(year){
  const c = orcCfg(), auto = orcDailyAuto();
  const z = ()=> Array.from({length:12},()=>0);
  const L = { sal:{afonso:z(),leonor:z()}, sub:{afonso:z(),leonor:z()}, oth:{afonso:z(),leonor:z()}, irsR:{afonso:z(),leonor:z()},
              pre:{afonso:z(),leonor:z()}, fix:{afonso:z(),leonor:z()}, dia:{afonso:z(),leonor:z()}, fut:{afonso:z(),leonor:z()}, irsP:{afonso:z(),leonor:z()} };
  OWNERS.forEach(o=>{
    for(let m=0;m<12;m++){
      const r = orcRecMonth(o, year+'-'+String(m+1).padStart(2,'0'), c);
      L.sal[o][m] = r.sal; L.sub[o][m] = r.sub; L.oth[o][m] = r.oth; L.pre[o][m] = r.pre; L.fix[o][m] = r.fix;
      const irs = c.irs[o];
      if(irs.kind==='receita' && Number(irs.month)===m+1) L.irsR[o][m] = Number(irs.amount)||0;
      if(irs.kind==='despesa' && Number(irs.month)===m+1) L.irsP[o][m] = Number(irs.amount)||0;
      L.dia[o][m] = orcDailyTotal(o, c);
      L.fut[o][m] = (Number(c.annualExtras[o])||0)/12;
    }
  });
  return { c, L, auto };
}
function orcCatsModal(){
  const c = orcCfg(), auto = orcDailyAuto();
  let m = document.getElementById('orc-cat-modal');
  if(!m){ m = document.createElement('div'); m.className='modal-overlay'; m.id='orc-cat-modal'; document.body.appendChild(m); }
  const cov = orcCoveredCats();
  const inp = (cat,o)=>{ if(cov.has(cat)) return '<span class="micro">recorrente</span>'; const set = c.cats[cat] && c.cats[cat][o]; const ph = Math.round(auto[o][cat]||0);
    return `<span class="set-pill"><input type="number" step="0.01" min="0" data-oc="${escapeHtml(cat)}" data-oo="${o}" value="${set===undefined||set===null||set===''?'':set}" placeholder="${ph}"><b>€</b></span>`; };
  m.innerHTML = `<div class="modal-box" style="max-width:520px;"><div class="modal-title">Despesas por mês</div>
    <div class="modal-body"><div class="orc-oc orc-oc-h"><span></span><span>${OWNER_LABEL.afonso}</span><span>${OWNER_LABEL.leonor}</span><span title="Conta para o orçamento mensal">Orç.</span></div>
    ${getDespesaCategories().map(cat=>`<div class="orc-oc"><span>${escapeHtml(cat)}</span>${inp(cat,'afonso')}${inp(cat,'leonor')}${cov.has(cat)?'<span></span>':`<input type="checkbox" data-ob="${escapeHtml(cat)}" ${c.budgetCats[cat]===false?'':'checked'} title="Conta para o orçamento mensal">`}</div>`).join('')}</div>
    <div class="modal-actions"><button class="btn secondary" data-occ>Cancelar</button><button class="btn" data-ocs>Guardar</button></div></div>`;
  m.classList.add('show');
  m.querySelector('[data-occ]').onclick = ()=>m.classList.remove('show');
  m.querySelector('[data-ocs]').onclick = ()=>{
    const cats = {};
    m.querySelectorAll('input[data-oc]').forEach(i=>{ if(i.value==='') return; const k=i.dataset.oc; (cats[k] = cats[k]||{})[i.dataset.oo] = parseFloat(i.value)||0; });
    const bc = {}; m.querySelectorAll('input[data-ob]').forEach(i=>{ if(!i.checked) bc[i.dataset.ob] = false; });
    orcStore().cats = cats; orcStore().budgetCats = bc; saveState(); m.classList.remove('show'); renderOrcamento();
  };
}
function orcViewData(){
  const { c, L, auto } = orcCompute(orcYear);
  const owners = orcView==='casal' ? OWNERS : [orcView];
  const sum = (k)=> Array.from({length:12},(_,m)=> owners.reduce((t,o)=>t+L[k][o][m],0));
  const rows = {}; Object.keys(L).forEach(k=> rows[k]=sum(k));
  const inc = Array.from({length:12},(_,m)=> rows.sal[m]+rows.sub[m]+rows.oth[m]+rows.irsR[m]);
  const exp = Array.from({length:12},(_,m)=> rows.pre[m]+rows.fix[m]+rows.dia[m]+rows.fut[m]+rows.irsP[m]);
  const net = inc.map((v,m)=>v-exp[m]);
  return { c, rows, inc, exp, net, auto };
}
const ORC_DEFS = [['Poupanças','var(--income)'],['Investimentos','var(--invest)'],['Crédito à habitação','var(--expense)']];
function orcDistHtml(v){
  const sg = (k,br)=>`<div data-oseg="${k}" style="background:${ORC_DEFS[k][1]};border-radius:${br};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:15px;overflow:hidden;white-space:nowrap;"></div>`;
  const hd = n=>`<div data-orc-h="${n}" style="position:absolute;top:0;bottom:0;width:20px;margin-left:-10px;cursor:ew-resize;touch-action:none;display:flex;align-items:center;justify-content:center;z-index:2;"><div class="split-knob"></div></div>`;
  return `<div id="orc-bar" style="position:relative;display:flex;height:54px;border-radius:14px;overflow:visible;touch-action:none;user-select:none;margin:6px 0 16px;">${sg(0,'14px 0 0 14px')}${sg(1,'0')}${sg(2,'0 14px 14px 0')}${hd(1)}${hd(2)}</div>
    ${ORC_DEFS.map((d,i)=>`<div class="orc-leg"><span class="dot" style="background:${d[1]};"></span><span class="orc-ln">${d[0]}</span><span class="money-blur micro" data-orc-yr="${i}"></span><b class="money-blur" data-orc-mo="${i}"></b></div>`).join('')}`;
}
function orcApplySplit(n){
  const bar = document.getElementById('orc-bar'); if(!bar) return;
  const pos = Math.max(0, orcViewData().net.reduce((a,b)=>a+b,0));
  n.forEach((val,k)=>{
    const sg = bar.querySelector('[data-oseg="'+k+'"]'); sg.style.width = val+'%'; sg.textContent = val>=9 ? val+'%' : '';
    const yr = document.querySelector('#orc-dist [data-orc-yr="'+k+'"]'); if(yr) yr.textContent = val+'% · '+fmtMoney(pos*val/100)+' no ano';
    const mo = document.querySelector('#orc-dist [data-orc-mo="'+k+'"]'); if(mo) mo.textContent = fmtMoney(pos*val/100/12)+' por mês';
  });
  bar.querySelector('[data-orc-h="1"]').style.left = n[0]+'%';
  bar.querySelector('[data-orc-h="2"]').style.left = (n[0]+n[1])+'%';
}
function renderOrcamento(){
  const root = document.getElementById('orc-root'); if(!root) return;
  const v = orcViewData(), c = v.c;
  const mo = (name,key,val,unit,ph)=>`<label class="orc-f"><span>${name}</span><span class="set-pill"><input type="number" step="0.01" min="0" data-orc="${key}" value="${val===null||val===undefined||val===0?'':val}" placeholder="${ph||'0'}"><b>${unit||'€'}</b></span></label>`;
  const ownerBox = o=>`<details class="orc-sec" data-orc-sec="${o}" ${orcSecOpen(o)}><summary><b><span class="dot" style="background:${o==='afonso'?'#2a78d6':'#b0508a'};display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;"></span>${OWNER_LABEL[o]}</b><span class="money-blur">Salário ${fmtMoney(orcRecMonth(o,orcYear+'-01',c).sal)}</span></summary><div class="orc-sbody">
    <div class="orc-grid">${orcRecTpls('receita').some(t=>t.owner===o&&t.category==='Salário')?`<div class="orc-f"><span>Salário (recorrente)</span><b class="money-blur">${fmtMoney(orcRecMonth(o,orcYear+'-01',c).sal)}</b></div><div class="micro" style="grid-column:1/-1">Em junho e novembro recebe o dobro, como na app.</div>`:mo('Salário por mês','wage.'+o+'.normal',c.wage[o].normal)}${mo('Extras anuais (por ano)','annualExtras.'+o,c.annualExtras[o])}${mo('Subsídio de refeição por mês','wage.'+o+'.meal',c.wage[o].meal)}${mo('Meses com subsídio de refeição','wage.'+o+'.mealMonths',c.wage[o].mealMonths,'meses','12')}
    <label class="orc-f"><span>IRS</span><select data-orc="irs.${o}.kind" class="orc-sel"><option value="none"${c.irs[o].kind==='none'?' selected':''}>Nenhum</option><option value="receita"${c.irs[o].kind==='receita'?' selected':''}>Reembolso</option><option value="despesa"${c.irs[o].kind==='despesa'?' selected':''}>A pagar</option></select></label>
    ${c.irs[o].kind!=='none'?mo('Valor do IRS','irs.'+o+'.amount',c.irs[o].amount)+`<label class="orc-f"><span>Mês do IRS</span><select data-orc="irs.${o}.month" class="orc-sel">${monthNamesShort.map((n,i)=>`<option value="${i+1}"${Number(c.irs[o].month)===i+1?' selected':''}>${n}</option>`).join('')}</select></label>`:''}</div></div></details>`;
  const tot = a=>a.reduce((x,y)=>x+y,0);
  const lines = [['Salários',v.rows.sal,1],['Subsídios',v.rows.sub,1],['Outras receitas',v.rows.oth,1],['IRS reembolso',v.rows.irsR,1],['Prestação da casa (líquida)',v.rows.pre,0],['Despesas recorrentes',v.rows.fix,0],['Despesas',v.rows.dia,0],['Extras anuais',v.rows.fut,0],['IRS a pagar',v.rows.irsP,0]].filter(l=>tot(l[1])>0.004);
  let acc = 0;
  const monthRows = v.net.map((n,m)=>{ acc += n; return `<div class="orc-row"><span class="orc-m">${monthNamesShort[m]}</span><span class="money-blur" style="color:var(--income)">${fmtMoney(v.inc[m])}</span><span class="money-blur" style="color:var(--expense)">${fmtMoney(v.exp[m])}</span><b class="money-blur" style="color:${n>=0?'var(--income)':'var(--expense)'}">${fmtMoney(n)}</b><span class="money-blur micro">${fmtMoney(acc)}</span></div>`; }).join('');
  root.innerHTML = `
    <div class="orc-top"><div class="orc-year"><button type="button" class="btn small secondary" data-orc-year="-1">Anterior</button><b>${orcYear}</b><button type="button" class="btn small secondary" data-orc-year="1">Seguinte</button></div>
      <div class="sim-tabs orc-tabs">${[['casal','Casal'],['afonso',OWNER_LABEL.afonso],['leonor',OWNER_LABEL.leonor]].map(t=>`<button type="button" data-orc-view="${t[0]}" class="${orcView===t[0]?'on':''}">${t[1]}</button>`).join('')}</div></div>
    <div class="orc-tiles">
      <div class="stat orc-net"><div class="lbl">Sobra no ano</div><div class="val money-blur" style="color:${tot(v.net)>=0?'#1d5fb0':'var(--expense)'}">${fmtMoney(tot(v.net))}</div></div>
      <div class="stat"><div class="lbl">Receitas no ano</div><div class="val money-blur" style="color:var(--income)">${fmtMoney(tot(v.inc))}</div></div>
      <div class="stat"><div class="lbl">Despesas no ano</div><div class="val money-blur" style="color:var(--expense)">${fmtMoney(tot(v.exp))}</div><div class="orc-bud money-blur">Gastos no orçamento mensal <b>${fmtMoney((orcView==='casal'?OWNERS:[orcView]).reduce((a,o)=>a+orcBudgetMonthly(o,c),0))}</b></div></div>
    </div>
    <div class="card"><div class="card-title">Para onde vai a sobra</div><div id="orc-dist">${orcDistHtml(v)}</div></div>
    <div class="card"><div class="card-title">Mês a mês</div>
      <div class="orc-row orc-head"><span></span><span>Receitas</span><span>Despesas</span><span>Sobra</span><span>Acumulado</span></div>${monthRows}</div>
    <div class="card"><div class="card-title">Resumo do ano</div>${(()=>{
      const grp=(title,arr,color)=>{ const t=arr.reduce((a,l)=>a+tot(l[1]),0); if(!arr.length) return '';
        return `<div class="orc-rg"><div class="orc-rh"><span>${title}</span><b class="money-blur" style="color:${color}">${fmtMoney(t)}</b></div>${arr.map(l=>{ const val=tot(l[1]), pc=t>0?Math.min(100,val/t*100):0; return `<div class="orc-rl"><div class="orc-rt"><span>${l[0]}</span><span class="money-blur">${fmtMoney(val)}</span></div><div class="orc-rb"><i style="width:${pc}%;background:${color};"></i></div></div>`; }).join('')}</div>`; };
      const ins=lines.filter(l=>l[2]), outs=lines.filter(l=>!l[2]);
      return (grp('Receitas',ins,'var(--income)')+grp('Despesas',outs,'var(--expense)')+`<div class="orc-rh orc-rs"><span>Sobra no ano</span><b class="money-blur" style="color:${tot(v.net)>=0?'#1d5fb0':'var(--expense)'}">${fmtMoney(tot(v.net))}</b></div>`) || '<p class="empty">Sem dados.</p>';
    })()}</div>
    <div class="card"><div class="card-title">Dados do ano</div>
      <details class="orc-sec" data-orc-sec="casa" ${orcSecOpen('casa')}><summary><b>Casa</b><span class="money-blur">${fmtMoney(OWNERS.reduce((a,o)=>a+orcRecMonth(o,orcYear+'-01',c).pre,0))} por mês</span></summary><div class="orc-sbody"><div class="orc-grid">${orcRentTpl()?`<div class="orc-f"><span>${escapeHtml(orcRentTpl().name)} (recorrente)</span><b class="money-blur">${fmtMoney(Number(orcRentTpl().amount)||0)}</b></div>`:mo('Prestação por mês','prestacao',c.prestacao)+mo('Afonso paga','pctAfonso',c.pctAfonso,'%','50')}${mo('Ajuda (abate à renda)','ajuda',c.ajuda,'€',String(orcAjuda({ajuda:0})))}</div></div></details>
      <details class="orc-sec" data-orc-sec="desp" ${orcSecOpen('desp')}><summary><b>Despesas</b><span class="money-blur">${fmtMoney(OWNERS.reduce((a,o)=>a+orcDailyTotal(o,c)+orcRecAvg(o,c),0))} por mês</span></summary><div class="orc-sbody"><div class="orc-sum"><div class="orc-sr orc-sh"><span></span><span>Fixas</span><span>Orçamento</span><span>Total</span></div>${OWNERS.map(o=>{ const tt=orcDailyTotal(o,c)+orcRecAvg(o,c), bb=orcBudgetMonthly(o,c); return `<div class="orc-sr"><span>${OWNER_LABEL[o]}</span><span class="money-blur">${fmtMoney(Math.max(0,tt-bb))}</span><span class="money-blur">${fmtMoney(bb)}</span><b class="money-blur">${fmtMoney(tt)}</b></div>`; }).join('')}<div class="orc-sr orc-st"><span>Casal</span>${(()=>{ const t=OWNERS.reduce((a,o)=>a+orcDailyTotal(o,c)+orcRecAvg(o,c),0), b=OWNERS.reduce((a,o)=>a+orcBudgetMonthly(o,c),0); return `<span class="money-blur">${fmtMoney(Math.max(0,t-b))}</span><span class="money-blur">${fmtMoney(b)}</span><b class="money-blur">${fmtMoney(t)}</b>`; })()}</div><div class="micro" style="margin-top:6px;">Por mês. Fixas são as categorias sem a caixa "Orç." marcada.</div></div><div style="margin-top:10px;"><button type="button" class="btn small secondary" data-orc-cats>Inserir despesas</button></div></div></div></details>
      ${OWNERS.map(ownerBox).join('')}
    </div>`;
  orcApplySplit(c.split);
}
document.addEventListener('toggle', ev=>{ const d = ev.target; if(d && d.dataset && d.dataset.orcSec) orcOpenSecs[d.dataset.orcSec] = d.open; }, true);
(function(){
  function setPath(obj, path, val){ const k = path.split('.'); let o = obj; for(let i=0;i<k.length-1;i++){ o[k[i]] = o[k[i]] || {}; o = o[k[i]]; } o[k[k.length-1]] = val; }
  document.addEventListener('click', ev=>{
    const root = document.getElementById('orc-root'); if(!root || !root.contains(ev.target)) return;
    const y = ev.target.closest('[data-orc-year]'); if(y){ orcYear += parseInt(y.dataset.orcYear,10); renderOrcamento(); return; }
    const t = ev.target.closest('[data-orc-view]'); if(t){ orcView = t.dataset.orcView; renderOrcamento(); return; }
    if(ev.target.closest('[data-orc-cats]')) orcCatsModal();
  });
  document.addEventListener('change', ev=>{
    const root = document.getElementById('orc-root'); if(!root || !root.contains(ev.target)) return;
    const el = ev.target;
    if(el.dataset.orc){
      const st = orcStore(); const isSel = el.tagName==='SELECT';
      let val = isSel ? (el.dataset.orc.endsWith('.kind') ? el.value : parseInt(el.value,10)) : (el.value===''? 0 : (parseFloat(el.value)||0));
      setPath(st, el.dataset.orc, val); saveState(); renderOrcamento();
    } else if(el.dataset.orcChk){ orcStore()[el.dataset.orcChk] = el.checked; saveState(); renderOrcamento(); }
  });
  document.addEventListener('pointerdown', ev=>{
    const h = ev.target.closest && ev.target.closest('[data-orc-h]'); if(!h) return;
    ev.preventDefault(); h.setPointerCapture(ev.pointerId);
    const bar = document.getElementById('orc-bar'); let which = h.dataset.orcH;
    const overlap = orcCfg().split[1] === 0, startX = ev.clientX;
    const rc0 = bar.getBoundingClientRect(), hr = h.getBoundingClientRect();
    const off = (ev.clientX - (hr.left + hr.width/2)) / rc0.width * 100;
    const move = e=>{
      if(overlap && !h._dec){ if(Math.abs(e.clientX-startX)<3) return; h._dec=1; which = e.clientX<startX ? '1' : '2'; }
      const rc = bar.getBoundingClientRect();
      const x = Math.round(Math.min(100, Math.max(0, (e.clientX - rc.left)/rc.width*100 - off)));
      const cur = orcCfg().split.slice(); let n = cur.slice();
      if(which==='1'){
        const rest = 100 - x, osum = cur[1]+cur[2];
        n[0] = x;
        if(osum<=0){ n[1] = Math.round(rest/2); n[2] = rest - n[1]; } else { n[1] = Math.round(rest*cur[1]/osum); n[2] = rest - n[1]; }
      } else {
        const maxv = 100 - cur[0], a = Math.min(maxv, Math.max(0, 100 - x));
        n[2] = a; n[1] = maxv - a;
      }
      orcStore().split = n; orcApplySplit(n);
    };
    const up = e=>{ h._dec=0; h.removeEventListener('pointermove',move); h.removeEventListener('pointerup',up); h.removeEventListener('pointercancel',up); saveState(); };
    h.addEventListener('pointermove',move); h.addEventListener('pointerup',up); h.addEventListener('pointercancel',up);
  });
})();
function renderProjecoes(){
  syncProjSavingsInputs();
  const { results: res5 } = computeProjection(60);
  const { results: res10 } = computeProjection(120);
  const start = projectionStart();
  const end5 = res5[res5.length-1];
  const end10 = res10[res10.length-1];

  document.getElementById('proj5-summary').innerHTML = summaryBlock(start, end5);
  document.getElementById('proj10-summary').innerHTML = summaryBlock(start, end10);

  renderSavingsAutomations();

  const emergencyFund = computeHouseholdEmergencyFund();
  const realTimeline = computeBalancesTimeline();
  // Previsão "pura", independente da realidade: reconstruída desde o 1º mês com dados reais até
  // hoje, usando sempre o modelo assumido (nunca transferências reais) — para poderes comparar
  // "o que estava previsto" com "o que aconteceu de verdade" e veres a diferença entre os dois,
  // em vez de comparares a realidade com ela própria (que dava sempre 0%).
  const backfillAnchor = realTimeline[0] ? realTimeline[0].month : monthKey(new Date());
  const backfilled = computeBackfilledProjection(backfillAnchor);
  const projectedFull = [...backfilled, ...res10]; // passado "puro" + futuro, sem sobreposição (backfilled termina em "hoje", res10 começa no mês seguinte)
  const backfilledByMonth = {};
  backfilled.forEach(r => { backfilledByMonth[r.month] = r; });

  // Projeção "da realidade": média das % de diferença real vs. previsto — só com base no
  // histórico do AFONSO (não do casal), excluindo o mês-âncora (dá sempre 0% por definição).
  // Aplica-se só à parte dele nos meses futuros; a parte da Leonor mantém-se sempre no valor
  // puramente projetado, sem qualquer ajuste — mostrado a cinzento na tabela e tracejado no
  // gráfico, para nunca se confundir com um valor real de verdade.
  const realMonthsSorted = realTimeline.filter(r => r.month <= monthKey(new Date())).sort((a,b)=>a.month.localeCompare(b.month));
  const pctSamples = realMonthsSorted.slice(1).map(m=>{
    const projRow = backfilledByMonth[m.month] || m;
    const proj = ownerRealTotal(projRow,'afonso');
    const real = ownerRealTotal(m,'afonso');
    return proj === 0 ? null : ((real - proj) / Math.abs(proj)) * 100;
  }).filter(v => v != null);
  const avgPct = pctSamples.length ? (pctSamples.reduce((s,v)=>s+v,0) / pctSamples.length) : null;
  // Recebe a LINHA projetada (não um total já somado) — para poder ajustar só a fatia do Afonso
  // e manter a da Leonor intocada, antes de somar as duas.
  const estimateFromProjected = (projRow) => avgPct != null
    ? ownerRealTotal(projRow,'afonso') * (1 + avgPct/100) + ownerRealTotal(projRow,'leonor')
    : null;
  const estimateHtml = (val) => `<span style="color:var(--text-dim);" title="Estimativa — ${OWNER_LABEL.afonso} ajustado pela média de ${pctSamples.length} mês(es) real(is); ${OWNER_LABEL.leonor} sem ajuste (valor projetado). Não é um valor real">${fmtMoney(val)}</span>`;

  // Encontra o primeiro mês em que cada linha ultrapassa o fundo de emergência — usado para
  // marcar esse ponto no gráfico e na tabela (ambos), tanto na linha do modelo (projetado) como
  // na linha real/estimada (real até hoje, depois estimativa ao teu ritmo).
  const findCrossMonth = (rows, getVal) => {
    for(const r of rows){ if(getVal(r) >= emergencyFund.target12) return r.month; }
    return null;
  };
  const projCrossMonth = findCrossMonth(projectedFull, r => householdRealTotal(r));
  const realEstSeries = [
    ...realTimeline,
    ...(avgPct != null ? res10.map(r => ({ month: r.month, _estimatedTotal: estimateFromProjected(r) })) : [])
  ];
  try{
    const kb = document.getElementById('proj-kpis');
    if(kb){
      const now = householdSavingsTotal(start);
      const months = emergencyFund.avgEssential > 0 ? emergencyFund.totalSavings / emergencyFund.avgEssential : 0;
      const falta = Math.max(0, emergencyFund.target12 - emergencyFund.totalSavings);
      const hitFund = falta > 0 ? res10.find(r => householdSavingsTotal(r) >= emergencyFund.target12) : null;
      const fundDate = hitFund ? monthLabel(hitFund.month) : null;
      const fundSub = falta <= 0 ? '✓ 12 meses completos' : (fundDate ? 'faltam ' + fmtMoney(falta) + ' · completo em ' + fundDate : 'faltam ' + fmtMoney(falta) + ' · não completa em 10 anos');
      const sEl = document.getElementById('proj-sentence');
      if(sEl){
        const v2 = res5[23] ? householdSavingsTotal(res5[23]) : null;
        sEl.innerHTML = 'Ao ritmo atual, ' + (v2 != null ? 'vais ter <strong>' + fmtMoney(v2) + '</strong> daqui a 2 anos e ' : 'vais ter ') + '<strong>' + fmtMoney(householdSavingsTotal(end5)) + '</strong> daqui a 5 anos' + (falta <= 0 ? '. O teu fundo de emergência de 12 meses já está completo.' : (fundDate ? ', e completas o fundo de emergência em <strong>' + fundDate + '</strong>.' : '. Com o ritmo atual, o fundo de emergência não chega a completar-se nos próximos 10 anos.'));
      }
      try{
        const tm = document.getElementById('proj-timemachine');
        if(tm){
          const maxM = Math.min(120, res10.length);
          const rowAt = m => m<=0 ? start : res10[m-1];
          const totalAt = m => householdSavingsTotal(rowAt(m));
          const fundM = (falta > 0 && hitFund) ? (res10.indexOf(hitFund)+1) : (falta<=0 ? 0 : null);
          const idxOf = mk => { const i = res10.findIndex(r=>r.month===mk); return i>=0 && i+1<=maxM ? i+1 : null; };
          const nowK = monthKey(new Date());
          const ms = [];
          if(fundM) ms.push({ m:fundM, e:'', l:'Fundo de emergência completo' });
          const exI = featOn('credito') && state.mortgage && state.mortgage.startMonth ? idxOf(state.mortgage.startMonth) : null;
          if(exI) ms.push({ m:exI, e:'', l:'Começa a amortização extra do crédito' });
          (featOn('futuras') ? state.future : []).filter(f=>f.month>nowK).forEach(f=>{ const i = idxOf(f.month); if(i) ms.push({ m:i, e:'', l:f.name + ' (' + fmtMoney(f.amount) + ')' }); });
          const stops = [[0,'Hoje'],[12,'1 ano'],[24,'2 anos'],[60,'5 anos'],[maxM,'10 anos']];
          if(window.__tmM == null) window.__tmM = 0;
          tm.innerHTML = `            <div style="display:flex; align-items:baseline; gap:14px; flex-wrap:wrap;">
              <div id="tm-total" style="font-size:38px; font-weight:700; line-height:1.1;" class="money-blur"></div>
              <div id="tm-when" style="font-size:15px; font-weight:600;"></div>
              <div id="tm-delta" class="micro"></div></div>
            <input type="range" id="tm-slider" min="0" max="${maxM}" step="1" style="width:100%; margin:16px 0 0; --slider-color:var(--savings);">
            <div style="position:relative; height:28px; margin:2px 10px 6px 10px;">${ms.map(x=>`<button type="button" data-tm="${x.m}" title="${escapeHtml(x.l)} · ${monthLabel(rowAt(x.m).month)}" style="position:absolute; left:${(x.m/maxM*100).toFixed(2)}%; transform:translateX(-50%); border:none; background:none; cursor:pointer; font-size:17px; padding:0;">${x.e}</button>`).join('')}</div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">${stops.map(([m,l])=>`<button type="button" class="btn secondary" data-tm="${m}" style="padding:4px 12px; font-size:12px;">${l}</button>`).join('')}</div>
            <div style="margin-top:16px;">
              <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;"><span>Fundo de emergência (12 meses)</span><span id="tm-fund-txt"></span></div>
              <div style="height:14px; border-radius:7px; background:rgba(128,128,128,.22); overflow:hidden;"><div id="tm-fund-bar" style="height:100%; width:0; background:#3aa76d; transition:width .15s;"></div></div></div>`;
          const c2 = document.getElementById('proj-chart2');
          if(c2){
            const vals = Array.from({length:maxM+1}, (_,m)=> totalAt(m));
            const afVals = Array.from({length:maxM+1}, (_,m)=> ownerSavingsTotal(rowAt(m),'afonso'));
            const firstAt = (arr, tgt) => { const i = arr.findIndex(v=>v>=tgt); return i; };
            const tgt0 = emergencyFund.target12 || 0;
            const casalM = tgt0>0 ? firstAt(vals, tgt0) : -1, afM = tgt0>0 ? firstAt(afVals, tgt0) : -1;
            const mLbl = i => i===0 ? 'já atingido' : monthLabel(rowAt(i).month);
            const target = emergencyFund.target12 || 0;
            const yMax = Math.max(...vals, target) * 1.08 || 1;
            const afLine = afVals.map((v,m)=> (m?'L':'M') + (m/maxM*1000).toFixed(1) + ',' + (240 - v/yMax*240).toFixed(1)).join(' ');
            const X = m => (m/maxM*1000), Y = v => 240 - (v/yMax*240);
            const line = vals.map((v,m)=> (m?'L':'M') + X(m).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
            const nowK2 = monthKey(new Date());
            const yearsLbl = [0,1,2,5,10].filter(y=>y*12<=maxM).map(y=>`<span style="white-space:nowrap; position:absolute; left:${(y*12/maxM*100).toFixed(2)}%; transform:translateX(${y===0?'0':(y*12>=maxM?'-100%':'-50%')});">${y===0?'Hoje':y+(y===1?' ano':' anos')}</span>`).join('');
            const yTicks = [0,.5,1].map(f=>`<div style="position:absolute; left:0; right:0; top:${(100-f*100/1.08*1).toFixed(2)}%; border-top:1px dashed rgba(128,128,128,.25);"></div><span style="position:absolute; left:0; top:${(100-f*100/1.08).toFixed(2)}%; transform:translateY(-110%); font-size:11px; color:var(--text-dim);" class="money-blur">${fmtMoney(f*yMax/1.08)}</span>`).join('');
            const {W,H,pL,pR,pT,pB,fs:fsz}=hcDims(c2), yM2=Math.max(...vals, target, ...afVals)*1.06||1;
            const X2=m=>pL+(W-pL-pR)*m/maxM, Y2=v=>pT+(H-pT-pB)*(1-v/yM2);
            const pth=arr=>arr.map((v,m)=>(m?'L':'M')+X2(m).toFixed(1)+' '+Y2(v).toFixed(1)).join(' ');
            let gridS=''; for(let g=0;g<=4;g++){ const v=yM2*g/4; gridS+=`<line x1="${pL}" x2="${W-pR}" y1="${Y2(v)}" y2="${Y2(v)}" stroke="rgba(128,128,128,.2)"/><text x="${pL-8}" y="${Y2(v)+4}" text-anchor="end" font-size="${fsz}" fill="#7c8696">${v>=1000?Math.round(v/1000)+'k':Math.round(v)}</text>`; }
            let xl=''; (window.innerWidth<900?[0,2,5,10]:[0,1,2,5,10]).filter(y=>y*12<=maxM).forEach(y=>{ xl+=`<text x="${X2(y*12)}" y="${H-10}" text-anchor="${y===0?'start':(y*12>=maxM?'end':'middle')}" font-size="${fsz}" fill="#7c8696">${y===0?'Hoje':y+(y===1?' ano':' anos')}</text>`; });
            const mk=(m,col)=> m>0 ? `<circle cx="${X2(m)}" cy="${Y2(target)}" r="6" fill="${col}" stroke="#fff" stroke-width="2"/>` : '';
            c2.innerHTML = `<div style="position:relative;"><svg id="pc2-svg" viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block; touch-action:pan-y; cursor:crosshair;">
                <defs><linearGradient id="pc2g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1BAF7A" stop-opacity=".30"/><stop offset="1" stop-color="#1BAF7A" stop-opacity=".03"/></linearGradient></defs>
                ${gridS}${xl}
                <path d="${pth(vals)} L ${X2(maxM)} ${Y2(0)} L ${X2(0)} ${Y2(0)} Z" fill="url(#pc2g)"/>
                ${target>0 ? `<line x1="${pL}" x2="${W-pR}" y1="${Y2(target)}" y2="${Y2(target)}" stroke="#b04a3e" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W-pR}" y="${Y2(target)-6}" text-anchor="end" font-size="${fsz}" fill="#b04a3e">Meta fundo de emergência · ${fmtMoney(target)}</text>` : ''}
                <path d="${pth(afVals)}" fill="none" stroke="var(--afonso)" stroke-width="2.2" stroke-dasharray="6 4"/>
                <path d="${pth(vals)}" fill="none" stroke="#1BAF7A" stroke-width="3"/>
                ${mk(afM,'var(--afonso)')}${mk(casalM,'#1BAF7A')}
                <line id="pc2-line" y1="${pT}" y2="${H-pB}" stroke="#0f1b2d" stroke-opacity=".55" stroke-width="1.5"/>
                <circle id="pc2-dot" r="6" fill="#1BAF7A" stroke="#fff" stroke-width="2.5"/>
                <line id="pc2-hl" y1="${pT}" y2="${H-pB}" stroke="#0f1b2d" stroke-opacity=".35" style="display:none"/>
                <circle id="pc2-h1" r="5" fill="#1BAF7A" style="display:none"/><circle id="pc2-h2" r="5" fill="var(--afonso)" style="display:none"/>
              </svg><div class="cr-tip" id="pc2-tip"></div></div>
              <div class="chart-legend" style="margin-top:6px;"><div class="item"><span class="dot" style="background:#1BAF7A"></span>Casal</div><div class="item"><span class="dot" style="background:var(--afonso)"></span>Afonso sozinho</div><div class="item"><span class="dot" style="background:#b04a3e"></span>Meta do fundo de emergência</div></div>
              <div style="display:flex; gap:12px; flex-wrap:wrap; margin-top:14px;">
                <div style="flex:1 1 240px; padding:12px 14px; border:1px solid rgba(128,128,128,.25); border-radius:12px; background:rgba(128,128,128,.07);">
                  <div class="micro"><span style="display:inline-block; width:18px; border-top:3px solid #1BAF7A; vertical-align:middle; margin-right:6px;"></span>Casal atinge o fundo de emergência</div>
                  <div style="font-size:20px; font-weight:700; margin-top:2px;">${casalM>=0 ? mLbl(casalM) : 'não atinge em 10 anos'}</div>
                  ${casalM>0 ? `<div class="micro">daqui a ${casalM} meses</div>` : ''}</div>
                <div style="flex:1 1 240px; padding:12px 14px; border:1px solid rgba(128,128,128,.25); border-radius:12px; background:rgba(128,128,128,.07);">
                  <div class="micro"><span style="display:inline-block; width:18px; border-top:2px dashed var(--afonso); vertical-align:middle; margin-right:6px;"></span>Afonso sozinho atinge o mesmo valor (${fmtMoney(tgt0)})</div>
                  <div style="font-size:20px; font-weight:700; margin-top:2px;">${afM>=0 ? mLbl(afM) : 'não atinge em 10 anos'}</div>
                  ${afM>0 ? `<div class="micro">daqui a ${afM} meses</div>` : ''}</div>
              </div>`;
            const svg=c2.querySelector('#pc2-svg'), tip=c2.querySelector('#pc2-tip');
            const idxFrom=ev=>{ const r=svg.getBoundingClientRect(); const i=Math.round(((ev.clientX-r.left)/r.width*W-pL)/(W-pL-pR)*maxM); return Math.max(0,Math.min(maxM,i)); };
            window.__pc2 = { setSel:m=>{ const l=c2.querySelector('#pc2-line'), d=c2.querySelector('#pc2-dot'); if(!l||!d) return; l.setAttribute('x1',X2(m)); l.setAttribute('x2',X2(m)); d.setAttribute('cx',X2(m)); d.setAttribute('cy',Y2(vals[m])); } };
            svg.addEventListener('pointermove', ev=>{ const i=idxFrom(ev), hl=svg.querySelector('#pc2-hl'), h1=svg.querySelector('#pc2-h1'), h2=svg.querySelector('#pc2-h2');
              hl.setAttribute('x1',X2(i)); hl.setAttribute('x2',X2(i)); hl.style.display=''; h1.setAttribute('cx',X2(i)); h1.setAttribute('cy',Y2(vals[i])); h1.style.display=''; h2.setAttribute('cx',X2(i)); h2.setAttribute('cy',Y2(afVals[i])); h2.style.display='';
              tip.innerHTML=`<b>${i===0?'Hoje':monthLabel(rowAt(i).month)}</b><br><span style="color:#8fe0b9">Casal: ${fmtMoney(vals[i])}</span><br><span style="color:#9cc4e4">Afonso: ${fmtMoney(afVals[i])}</span>`; tip.style.display='block';
              const r=svg.getBoundingClientRect(); tip.style.left=Math.max(70,Math.min(r.width-70,X2(i)/W*r.width))+'px'; tip.style.top=(Y2(vals[i])/H*r.height)+'px'; });
            svg.addEventListener('pointerleave', ()=>{ ['#pc2-hl','#pc2-h1','#pc2-h2'].forEach(q=>svg.querySelector(q).style.display='none'); tip.style.display='none'; });
            svg.addEventListener('click', ev=>{ if(window.__tmUpd) window.__tmUpd(idxFrom(ev)); });
          }
          const upd = m => {
            window.__tmM = m;
            const tot = totalAt(m), r = rowAt(m);
            tm.querySelector('#tm-total').textContent = fmtMoney(tot);
            tm.querySelector('#tm-when').textContent = (m===0 ? 'Hoje' : 'Daqui a ' + (m>=12 ? (Math.floor(m/12) + (Math.floor(m/12)===1?' ano':' anos') + (m%12 ? ' e ' + (m%12) + (m%12===1?' mês':' meses') : '')) : m + (m===1?' mês':' meses'))) + ' · ' + monthLabel(r.month);
            try{ if(window.__pc2) window.__pc2.setSel(m); }catch(e){}
            const hit = ms.filter(x=>x.m===m).map(x=>x.e+' '+x.l).join(' · ');
            if(hit) tm.querySelector('#tm-when').textContent += ' · ' + hit;
            try{
              const g = window.__chartGeom, cur = tm.ownerDocument.getElementById('tm-cursor');
              if(g && cur){
                const t = new Date((m===0 ? monthKey(new Date()) : r.month) + '-01').getTime();
                const x = g.xOf ? g.xOf(m===0 ? monthKey(new Date()) : r.month) : Math.max(g.padL, Math.min(g.width-g.padR, g.padL + (g.width-g.padL-g.padR)*((t-g.dMinTime)/g.dRange)));
                cur.innerHTML = `<rect x="${x.toFixed(1)}" y="${g.padT}" width="${(g.width-g.padR-x).toFixed(1)}" height="${g.height-g.padT-g.padB}" fill="rgba(128,128,128,.14)"/><line x1="${x.toFixed(1)}" y1="${g.padT}" x2="${x.toFixed(1)}" y2="${g.height-g.padB}" stroke="var(--text-primary)" stroke-width="2"/>`;
              }
            }catch(e){}
            tm.querySelector('#tm-delta').textContent = m===0 ? '' : '+' + fmtMoney(tot - householdSavingsTotal(start)) + ' face a hoje';
            const pct = emergencyFund.target12>0 ? Math.max(0, Math.min(100, tot/emergencyFund.target12*100)) : 0;
            tm.querySelector('#tm-fund-bar').style.width = pct + '%';
            tm.querySelector('#tm-fund-txt').textContent = tot >= emergencyFund.target12 ? '✓ completo' : 'faltam ' + fmtMoney(emergencyFund.target12 - tot);
            tm.querySelector('#tm-slider').value = m;
          };
          tm.querySelector('#tm-slider').addEventListener('input', e=> upd(Number(e.target.value)));
          tm.querySelectorAll('[data-tm]').forEach(b=> b.addEventListener('click', ()=> upd(Number(b.getAttribute('data-tm')))));
          window.__tmUpd = upd;
          upd(window.__tmM);
        }
      }catch(e){ console.error(e); }
      kb.innerHTML = `
        <div class="kpi"><div class="k-lbl">Poupança + investimentos hoje</div><div class="k-val">${fmtMoney(now)}</div><div class="k-sub">casal</div></div>
        <div class="kpi"><div class="k-lbl">Fundo de emergência</div><div class="k-val">${months.toFixed(1).replace('.',',')} meses</div><div class="k-bar"><i style="width:${Math.max(0,Math.min(100, emergencyFund.target12>0 ? emergencyFund.totalSavings/emergencyFund.target12*100 : 0))}%"></i></div><div class="k-sub">${fundSub}</div></div>
        <div class="kpi"><div class="k-lbl">Daqui a 5 anos</div><div class="k-val">${fmtMoney(householdSavingsTotal(end5))}</div><div class="k-sub">projeção do modelo</div></div>
        <div class="kpi"><div class="k-lbl">Daqui a 10 anos</div><div class="k-val">${fmtMoney(householdSavingsTotal(end10))}</div><div class="k-sub">projeção do modelo</div></div>`;
    }
  }catch(e){ console.error(e); }
  const realCrossMonth = findCrossMonth(realEstSeries, r => r._estimatedTotal != null ? r._estimatedTotal : householdRealTotal(r));

  const chartMarkers = [];
  if(projCrossMonth){
    const row = projectedFull.find(r=>r.month===projCrossMonth);
    chartMarkers.push({ date: projCrossMonth+'-01', value: householdRealTotal(row), color:'var(--savings)', label:'fundo atingido' });
  }
  if(false && realCrossMonth){
    const row = realEstSeries.find(r=>r.month===realCrossMonth);
    const val = row._estimatedTotal != null ? row._estimatedTotal : householdRealTotal(row);
    chartMarkers.push({ date: realCrossMonth+'-01', value: val, color:'#1BAF7A', label:'fundo atingido' });
  }

  // Linha "Real" — histórico verdadeiro, numa cor bem distinta das projetadas, para nunca se
  // confundir tons. A linha "Total do casal (projetado)" agora cobre o período todo (passado e
  // futuro), calculada sempre pelo modelo — por isso as duas linhas podem divergir de verdade no
  // passado, mostrando se estás a poupar mais ou menos do que estava previsto. A partir de hoje,
  // uma extensão tracejada da linha verde mostra a estimativa "ao teu ritmo real" (só a fatia do
  // Afonso ajustada; a da Leonor mantém-se projetada).
  const estimatedFutureSeries = avgPct != null
    ? [{ date: realTimeline[realTimeline.length-1].month+'-01', value: householdRealTotal(realTimeline[realTimeline.length-1]) },
       ...res10.map(r => ({ date: r.month+'-01', value: estimateFromProjected(r) }))]
    : [];
  { const mset=new Set(); projectedFull.forEach(r=>mset.add(r.month)); realTimeline.forEach(r=>mset.add(r.month));
    const months=[...mset].sort(), idxM={}; months.forEach((m,i)=>idxM[m]=i);
    const arr=(rows,fn)=>{ const a=Array(months.length).fill(null); rows.forEach(r=>{ a[idxM[r.month]]=fn(r); }); return a; };
    drawHoverChart(document.getElementById('proj-chart'), { labels: months.map(m=>monthLabel(m)), cursorG:true,
      series:[
        { name:'Afonso', color:'#3d6f8e', values: arr(projectedFull, r=>ownerRealTotal(r,'afonso')) },
        { name:'Leonor', color:'#b0627f', values: arr(projectedFull, r=>ownerRealTotal(r,'leonor')) },
        { name:'Casal (real)', color:'#1BAF7A', values: arr(realTimeline, r=>householdRealTotal(r)), area:true, dots:true },
        { name:'Casal (projeção)', color:'#1BAF7A', values: arr(projectedFull, r=>householdRealTotal(r)), dash:true, width:2.6, skipIf:2 } ],
      legend:[{name:'Casal (real até hoje, depois projeção)',color:'#1BAF7A'},{name:'Afonso',color:'#3d6f8e'},{name:'Leonor',color:'#b0627f'}],
      refLine: emergencyFund.target12>0 ? { v:emergencyFund.target12, label:'Fundo de emergência ('+fmtMoney(emergencyFund.target12)+')', color:'#b04a3e' } : null,
      markers: chartMarkers.filter(m=>idxM[m.date.slice(0,7)]!=null).map(m=>({ i:idxM[m.date.slice(0,7)], v:m.value, color:m.color.indexOf('var(')===0?'#1f8a5c':m.color, label:m.label })),
      onGeom:g=>{ window.__chartGeom={ width:g.W, height:g.H, padL:g.pL, padR:g.pR, padT:g.pT, padB:g.pB, xOf:key=>{ const i=idxM[key]; return g.X(i==null?(key<months[0]?0:months.length-1):i); } }; } }); }
  try{ if(window.__tmUpd) window.__tmUpd(window.__tmM || 0); }catch(e){}

  // Agrupa os meses projetados por ano de calendário real — o ano corrente é sempre o "Ano 0",
  // e cada ano (incluindo o 0) pode ser expandido para ver os 12 meses (ou os que restam, no
  // caso do Ano 0, que é sempre parcial a partir de hoje).
  const nowKeyForYear0 = monthKey(new Date());
  const startYear = parseInt(nowKeyForYear0.split('-')[0], 10);
  const yearGroups = {};
  // Meses REAIS já passados este ano entram primeiro, antes de "Hoje" — comparados com a previsão
  // PURA (computeBackfilledProjection), não com eles próprios, para mostrar a diferença real.
  const realByMonth = {};
  realTimeline.forEach(r => { realByMonth[r.month] = r; });
  // Os meses "reais" da tabela seguem os CICLOS de pagamento do Afonso (desde o "Já recebi" do
  // Salário até ao próximo), não o calendário — o ciclo tem o nome do mês que financia (ex: um
  // salário confirmado a 25/08 chama-se "Setembro"). O ciclo em curso conta como "hoje". Se ainda
  // não houver nenhum Salário confirmado, cai-se de volta ao calendário normal.
  const payCycles = computeAfonsoPayCycles();
  const pastRealThisYear = payCycles.length
    ? payCycles
        .filter(c => c.labelMonth.startsWith(String(startYear)) && c.labelMonth <= nowKeyForYear0)
        .map(c => ({ ...computeBalancesAtDate(c.end), month: c.labelMonth, isReal: true, isToday: c.isOngoing }))
    : realTimeline.filter(r => r.month.startsWith(String(startYear)) && r.month < nowKeyForYear0);
  yearGroups[startYear] = payCycles.length
    ? pastRealThisYear
    : [
        ...pastRealThisYear.map(r => ({ ...r, isReal: true })),
        { ...projectionStart(), month: nowKeyForYear0, isToday: true, isReal: true }
      ];
  res10.forEach(row=>{
    const y = parseInt(row.month.split('-')[0], 10);
    (yearGroups[y] ||= []).push(row);
  });
  const sortedYears = Object.keys(yearGroups).map(Number).sort((a,b)=>a-b);

  const pctDiffHtml = (real, projetado) => {
    if(projetado === 0) return '<span class="micro">—</span>';
    const pct = ((real - projetado) / Math.abs(projetado)) * 100;
    const sign = pct >= 0 ? '+' : '';
    const color = pct >= 0 ? 'var(--income)' : 'var(--expense)';
    return `<span style="color:${color};">${sign}${pct.toFixed(1)}%</span>`;
  };

  let htmlYears = `<table><thead><tr><th></th><th>Ano</th><th style="text-align:right;">${OWNER_LABEL.afonso}</th><th style="text-align:right;">${OWNER_LABEL.leonor}</th><th style="text-align:right;">Total (projetado)</th><th style="text-align:right;">% (apenas Afonso)</th><th style="text-align:right;">Total (real)</th></tr></thead><tbody>`;
  const emergencyBadge = (color) => `<span title="Fundo de emergência ultrapassado aqui" style="color:${color};">●</span> `;
  sortedYears.forEach((year, idx)=>{
    const months = yearGroups[year];
    const lastRow = months[months.length-1];
    const yearLabel = `Ano ${idx} — ${year}`;
    const rowId = `proj-year-detail-${year}`;
    const projTotal = householdRealTotal(lastRow);
    const yearEstimate = (year > startYear || (year === startYear && !lastRow.isReal)) ? estimateFromProjected(lastRow) : null;
    const yearHasProjCross = projCrossMonth && projCrossMonth.startsWith(String(year)) && projCrossMonth <= lastRow.month;
    htmlYears += `<tr class="proj-year-row" data-year-toggle="${rowId}" style="cursor:pointer;">
      <td class="proj-year-arrow">Ver</td>
      <td>${yearLabel}</td>
      <td class="num">${fmtMoney(ownerRealTotal(lastRow,'afonso'))}</td>
      <td class="num">${fmtMoney(ownerRealTotal(lastRow,'leonor'))}</td>
      <td class="num" style="font-weight:600;">${yearHasProjCross ? emergencyBadge('var(--savings)') : ''}${fmtMoney(projTotal)}</td>
      <td class="num"><span class="micro">—</span></td>
      <td class="num">${yearEstimate != null ? estimateHtml(yearEstimate) : '<span class="micro">—</span>'}</td>
    </tr>`;
    months.forEach(m=>{
      const label = monthLabel(m.month);
      // Para meses reais, o "projetado" vem da previsão PURA (backfilled), nunca do próprio mês
      // real — senão estaríamos a comparar a realidade com ela mesma, sempre dando 0%.
      const mProjRow = m.isReal ? (backfilledByMonth[m.month] || m) : m;
      const mProjTotal = householdRealTotal(mProjRow);
      const mRealTotal = m.isReal ? householdRealTotal(m) : null;
      const mEstimate = m.isReal ? null : estimateFromProjected(m);
      const realTag = m.isReal ? ' <span class="tag" style="color:var(--income);">real</span>' : '';
      const realCellVal = mRealTotal!=null ? fmtMoney(mRealTotal) : (mEstimate!=null ? estimateHtml(mEstimate) : '<span class="micro">—</span>');
      const projBadge = m.month === projCrossMonth ? emergencyBadge('var(--savings)') : '';
      const realBadge = m.month === realCrossMonth ? emergencyBadge('#1BAF7A') : '';
      htmlYears += `<tr class="proj-mrow" data-yr="${rowId}" style="display:none;"><td></td><td style="padding-left:14px; color:var(--text-muted);">${label}${realTag}</td><td class="num">${fmtMoney(ownerRealTotal(m,'afonso'))}</td><td class="num">${fmtMoney(ownerRealTotal(m,'leonor'))}</td><td class="num">${projBadge}${fmtMoney(mProjTotal)}</td><td class="num">${mRealTotal!=null ? pctDiffHtml(ownerRealTotal(m,'afonso'), ownerRealTotal(mProjRow,'afonso')) : '<span class="micro">—</span>'}</td><td class="num">${realBadge}${realCellVal}</td></tr>`;
    });
  });
  htmlYears += '</tbody></table>';
  document.getElementById('proj-table').innerHTML = htmlYears;
  document.querySelectorAll('[data-year-toggle]').forEach(row=>{
    row.addEventListener('click', ()=>{
      const id = row.getAttribute('data-year-toggle');
      const mrows = document.querySelectorAll('tr.proj-mrow[data-yr="'+id+'"]');
      const isOpen = mrows.length && mrows[0].style.display !== 'none';
      mrows.forEach(r=>{ r.style.display = isOpen ? 'none' : 'table-row'; r.style.background = 'rgba(128,128,128,.06)'; });
      row.querySelector('.proj-year-arrow').textContent = isOpen ? 'Ver' : 'Ocultar';
    });
  });

  renderProjAssumptions();
  renderProjEmergencyFund();
  renderMaxPossibleSavings();
  renderFundoEmergenciaLista();
  renderProjFutureTimeline();
}
// O fundo de emergência é só uma ESTIMATIVA das despesas do casal — nunca deve alterar dados
// reais nem nenhum outro cálculo da app. Duas correções só aqui:
//  1) A Renda conta pelo valor bruto (sem o abate da Ajuda) — aqui só, não no resto da app.
//  2) Um valor hipotético de 300€/mês de Supermercado é somado — não é um lançamento real.
const FUNDO_EMERGENCIA_SUPERMERCADO_HIPOTETICO = 500;
function computeFundoEmergenciaCategoryAverages(){
  const aggH = computeMonthlyAggregatesHousehold();
  const keys = getSortedMonthKeys(aggH).slice(-6);
  const categoryTotals = {};
  const categoryMonthCounts = {};
  keys.forEach(mKey=>{
    const seenThisMonth = new Set();
    state.entries.forEach(e=>{
      if(e.type !== 'despesa' || !e.essential || e.date.slice(0,7) !== mKey) return;
      let amt = Number(e.amount)||0;
      if(e.category === 'Renda' && e.templateId){
        const tpl = state.recurring.find(t => t.id === e.templateId);
        if(tpl) amt = Number(tpl.amount)||amt;
      }
      categoryTotals[e.category] = (categoryTotals[e.category]||0) + amt;
      seenThisMonth.add(e.category);
    });
    seenThisMonth.forEach(cat => { categoryMonthCounts[cat] = (categoryMonthCounts[cat]||0) + 1; });
  });
  // Cada categoria é dividida só pelos meses em que teve dados — senão uma despesa que só
  // começou a meio da janela aparece artificialmente reduzida (o mesmo problema de "arranque
  // a frio" que já corrigimos nas Projeções).
  const ov = (state.settings && state.settings.fundoOverrides) || {};
  const rows = Object.entries(categoryTotals).map(([cat, total]) => {
    const calc = total/(categoryMonthCounts[cat]||1);
    const has = ov[cat] != null;
    return { key: cat, cat, avg: has ? Number(ov[cat]) : calc, calc, edited: has };
  });
  const supHas = ov['Supermercado'] != null;
  rows.push({ key: 'Supermercado', cat: 'Supermercado (estimativa manual, não é um lançamento real)', avg: supHas ? Number(ov['Supermercado']) : FUNDO_EMERGENCIA_SUPERMERCADO_HIPOTETICO, calc: FUNDO_EMERGENCIA_SUPERMERCADO_HIPOTETICO, edited: supHas });
  (state.settings.fundoCustom||[]).forEach(c => rows.push({ key: c.id, cat: c.name, avg: Number(c.amount)||0, calc: Number(c.amount)||0, edited: false, custom: true }));
  const hidden = state.settings.fundoHidden || [];
  return { rows: rows.filter(r => !hidden.includes(r.key)), monthsUsed: keys.length };
}
function computeHouseholdEmergencyFund(){
  const { rows, monthsUsed } = computeFundoEmergenciaCategoryAverages();
  const avgEssential = rows.reduce((s,r)=>s+r.avg, 0);
  const bal = currentBalances();
  const totalSavings = bal.afonso_poupanca + bal.leonor_poupanca + bal.afonso_investimento + bal.leonor_investimento;
  return { avgEssential, target12: avgEssential*12, target18: avgEssential*18, totalSavings, monthsUsed };
}

function renderProjEmergencyFund(){
  const container = document.getElementById('proj-emergency-fund');
  const f = computeHouseholdEmergencyFund();
  if(f.monthsUsed === 0){
    container.innerHTML = '<div class="empty">Regista despesas marcadas como "fundo de emergência" para calcular este fundo.</div>';
    return;
  }
  // Simulação: recalcula o fundo de emergência assumindo a Renda a 732,67€ em vez do valor atual
  // da recorrência — muda o valor só temporariamente, calcula, e repõe de imediato (nunca fica
  // guardado nem afeta mais nada na app).
  const rendaTpl = state.recurring.find(t => t.category === 'Renda' && t.kind === 'despesa');
  let fAlt = null;
  if(rendaTpl){
    const originalAmount = rendaTpl.amount;
    rendaTpl.amount = 732.67;
    fAlt = computeHouseholdEmergencyFund();
    rendaTpl.amount = originalAmount;
  }
  const monthsCovered = f.avgEssential > 0 ? f.totalSavings / f.avgEssential : 0;
  const missing12 = Math.max(0, f.target12 - f.totalSavings);
  const missing18 = Math.max(0, f.target18 - f.totalSavings);
  const monthsAlt = (fAlt && fAlt.avgEssential > 0) ? f.totalSavings / fAlt.avgEssential : null;
  const barMax = Math.max(18, monthsCovered, monthsAlt||0);
  const fillPct = Math.min(100, (monthsCovered/barMax)*100);
  const m12Pct = (12/barMax)*100;
  const done12 = monthsCovered >= 12;
  const fmtM = n => n.toFixed(1).replace('.', ',');
  container.innerHTML = `
    <p style="margin-top:0; color:var(--text-muted); font-size:13px;">Média de despesas do fundo de emergência do casal (últimos ${f.monthsUsed} mes(es)): <strong style="color:var(--text)">${fmtMoney(f.avgEssential)}</strong>/mês.</p>
    <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap;">
      <div><span style="font-size:26px; font-weight:700;">${fmtM(monthsCovered)}</span> <span style="color:var(--text-muted); font-size:13px;">meses cobertos</span></div>
      <div style="font-size:13px; color:var(--text-muted);">Meta: <strong style="color:var(--text)">12 meses</strong></div>
    </div>
    <div class="gauge-track" style="height:18px; margin:10px 0 4px 0;">
      <div class="gauge-fill" style="width:${fillPct}%; background:${done12?'var(--income)':'var(--savings)'};"></div>
      <div style="position:absolute; top:0; bottom:0; left:${m12Pct}%; width:2px; background:var(--text);"></div>
    </div>
    ${monthsAlt!==null ? `
    <div style="display:flex; justify-content:space-between; align-items:baseline; gap:8px; margin-top:10px; font-size:13px;">
      <div><strong>${fmtM(monthsAlt)}</strong> <span style="color:var(--text-muted);">meses com Renda a 732,67 €</span></div>
      <div style="color:var(--text-muted);">${monthsAlt>=12?'Meta atingida':'Falta '+fmtMoney(Math.max(0,fAlt.target12 - f.totalSavings))}</div>
    </div>
    <div class="gauge-track" style="height:18px; margin:6px 0 4px 0;">
      <div class="gauge-fill" style="width:${Math.min(100,(monthsAlt/barMax)*100)}%; background:${monthsAlt>=12?'var(--income)':'var(--savings)'}; opacity:0.45;"></div>
      <div style="position:absolute; top:0; bottom:0; left:${m12Pct}%; width:2px; background:var(--text);"></div>
    </div>` : ''}
    <div style="position:relative; height:16px; font-size:11px; color:var(--text-muted);">
      <span style="position:absolute; left:0;">0</span>
      <span style="position:absolute; left:${m12Pct}%; transform:translateX(-50%);">12m</span>
      ${barMax>12 ? '<span style="position:absolute; right:0;">'+(barMax>18?fmtM(barMax):'18')+'m</span>' : ''}
    </div>
    <div class="grid grid-3" style="margin-top:12px;">
      <div class="stat"><div class="lbl">Poupado + investido</div><div class="val">${fmtMoney(f.totalSavings)}</div></div>
      <div class="stat"><div class="lbl">Meta (12 meses)</div><div class="val gold">${fmtMoney(f.target12)}</div></div>
      <div class="stat"><div class="lbl">${done12?'Meta atingida':'Falta p/ a meta'}</div><div class="val ${done12?'':'gold'}">${done12?'✓':fmtMoney(missing12)}</div></div>
    </div>
    <div class="micro" style="margin-top:10px;">${missing18>0 ? 'Para 18 meses ('+fmtMoney(f.target18)+') faltam '+fmtMoney(missing18)+'.' : '18 meses também atingidos.'}</div>
    ${fAlt ? `
    <hr style="border:none; border-top:1px solid var(--border); margin:16px 0;">
    <p style="margin:0 0 10px 0; color:var(--text-muted); font-size:13px;">Simulação — se a Renda fosse <strong style="color:var(--text)">732,67€</strong> em vez do valor atual da recorrência (${fmtMoney(rendaTpl.amount)}):</p>
    <div class="grid grid-3">
      <div class="stat"><div class="lbl">Média essencial/mês</div><div class="val">${fmtMoney(fAlt.avgEssential)}</div></div>
      <div class="stat"><div class="lbl">Necessário p/ 12 meses</div><div class="val gold">${fmtMoney(fAlt.target12)}</div></div>
      <div class="stat"><div class="lbl">Necessário p/ 18 meses</div><div class="val gold">${fmtMoney(fAlt.target18)}</div></div>
    </div>
    ` : ''}
  `;
}

// Quanto o casal poupa (Poupança + Produtos) no mês i a contar de hoje, com os meses de subsídio
// (junho e novembro) e os valores da caixa "Poupança mensal considerada" — igual às Projeções.
function futureMonthlySavingsAt(i, nowKey, fallbackRate){
  const key = addMonths(nowKey, i); let t = 0;
  OWNERS.forEach(o=>['poupanca','investimento'].forEach(type=>{
    const c = computeMonthlySavingsContribution(o, type, false, key);
    t += c;
  }));
  return t > 0 ? t : (fallbackRate || 0);
}
// Quanto a mais o casal poupa num mês de subsídio (junho/novembro) face a um mês normal.
function futureSubsidyUplift(key, owners){
  if(!isDoubleSalaryMonth(key)) return 0;
  return (owners || OWNERS).reduce((t,o)=> t + ['poupanca','investimento'].reduce((u,ty)=> u + computeMonthlySavingsContribution(o,ty,false,key) - computeMonthlySavingsContribution(o,ty,false), 0), 0);
}
function computeFutureFeasibilityTimeline(){
  const fund = computeHouseholdEmergencyFund();
  // Ritmo de poupança = o mesmo modelo que o gráfico principal de Projeções usa daqui para a frente
  // (Poupança + Produtos de cada um, já SEM a fatia da amortização do crédito). Antes usava-se a
  // média histórica dos últimos 6 meses menos a amortização, o que contava duas vezes a amortização
  // e deixava transferências antigas (ex.: poupança para conta à ordem) estragarem o ritmo.
  let monthlyRate = OWNERS.reduce((s,o)=> s + computeMonthlySavingsContribution(o,'poupanca',false) + computeMonthlySavingsContribution(o,'investimento',false), 0);
  if(!(monthlyRate > 0)){
    const avgDeltas = computeAverageMonthlyDeltas(6);
    monthlyRate = Math.max(0, ['afonso_poupanca','afonso_investimento','leonor_poupanca','leonor_investimento'].reduce((s,k)=> s + (avgDeltas[k]||0), 0));
  }

  const nowKey = monthKey(new Date());
  const futures = [...state.future].sort((a,b)=> a.month.localeCompare(b.month));

  // O excedente só começa a existir depois de o fundo de emergência de 12 meses estar completo
  // — exatamente como o aviso já mostrado acima ("Ainda não tens o fundo... atinges os X em Y").
  // Por isso simulamos primeiro os meses que faltam para preencher esse fundo, antes de deixar
  // o ritmo de poupança começar a contar para as despesas futuras; sem isto, a linha do tempo
  // contradizia o próprio aviso, mostrando datas anteriores a estarem o fundo completo.
  const MAXM = 480;
  const cum = [0];
  for(let m=1;m<=MAXM;m++) cum.push(cum[m-1] + futureMonthlySavingsAt(m, nowKey, monthlyRate));
  let consumed = 0;
  const timeline = futures.map(f=>{
    const amt = Number(f.amount)||0;
    let m = -1;
    for(let k=0;k<=MAXM;k++){ if(fund.totalSavings + cum[k] - fund.target12 - consumed >= amt){ m = k; break; } }
    if(m >= 0) consumed += amt;
    return { ...f, feasibleMonthKey: m<0 ? null : addMonths(nowKey, m), totalMonthsFromNow: m<0 ? Infinity : m };
  });
  return { timeline, monthlyRate, reserve: fund.target12 };
}

function renderProjFutureTimeline(){
  const container = document.getElementById('proj-future-timeline');
  const fund = computeHouseholdEmergencyFund();
  const { timeline, monthlyRate } = computeFutureFeasibilityTimeline();

  let fundNote;
  if(fund.totalSavings >= fund.target12){
    fundNote = `<div class="fund-note ok" style="margin-bottom:14px;">✓ Já tens o fundo de emergência completo (${fmtMoney(fund.target12)}) — as datas abaixo já contam só com o que sobra acima disso.</div>`;
  } else if(monthlyRate > 0){
    const monthsNeeded = Math.ceil((fund.target12 - fund.totalSavings)/monthlyRate);
    const reachKey = addMonths(monthKey(new Date()), monthsNeeded);
    fundNote = `<div class="fund-note warn" style="margin-bottom:14px;">Ainda não tens o fundo de emergência completo (faltam ${fmtMoney(fund.target12 - fund.totalSavings)}). Ao ritmo atual, atinges os ${fmtMoney(fund.target12)} em <strong>${monthLabel(reachKey)}</strong> — só depois disso é que sobra dinheiro para as despesas futuras abaixo.</div>`;
  } else {
    fundNote = `<div class="fund-note warn" style="margin-bottom:14px;">Ainda não tens o fundo de emergência completo (faltam ${fmtMoney(fund.target12 - fund.totalSavings)}), e ao ritmo atual nunca lá chegas.</div>`;
  }

  if(state.future.length === 0){
    container.innerHTML = fundNote + '<div class="empty">Ainda não há despesas futuras planeadas.</div>';
    return;
  }
  let html = fundNote + `<p class="helptext" style="margin-top:0;">Ritmo de poupança usado: ${fmtMoney(monthlyRate)}/mês, depois de reservar o fundo de emergência de 12 meses e de descontar a amortização extra do crédito (se aplicável).</p><div class="month-list">`;
  timeline.forEach(f=>{
    const plannedKey = f.month;
    let statusHtml;
    if(f.feasibleMonthKey === null){
      statusHtml = `<span class="mchip" style="background:var(--expense-dim); color:#F3D9CF;">Ao ritmo atual, nunca há dinheiro suficiente</span>`;
    } else if(f.feasibleMonthKey <= plannedKey){
      statusHtml = `<span class="mchip" style="background:var(--income-dim); color:#D5EFE2;">Já tens dinheiro a tempo (${monthLabel(plannedKey)})</span>`;
    } else {
      statusHtml = `<span class="mchip" style="background:var(--savings-dim); color:#F5E4B8;">Só vais ter dinheiro em ${monthLabel(f.feasibleMonthKey)}</span>`;
    }
    html += `<div class="mrow">
      <span class="mname" style="width:auto; flex:1;">${escapeHtml(f.name)} <span class="micro">(previsto ${monthLabel(plannedKey)})</span></span>
      ${statusHtml}
      <span class="mnet">${fmtMoney(f.amount)}</span>
    </div>`;
  });
  html += '</div>';
  container.innerHTML = html;
}

function renderProjAssumptions(){
  const container = document.getElementById('proj-assumptions');
  if(!featOn('credito')){ container.innerHTML=''; return; }
  const hasLoan = hasLoanCfg();
  if(!hasLoan){
    container.innerHTML = '<div class="empty">Sem crédito habitação configurado, não há nenhum desconto a assumir na projeção da poupança.</div>';
    return;
  }
  const monthlyExtra = computeMortgageMonthlyExtra();
  const annualBonus = computeMortgageMonthlyPoupanca()*12*((state.mortgage.pctAnnualBonus||0)/100);
  const startNote = state.mortgage.startMonth ? ` A começar em ${monthLabel(state.mortgage.startMonth)}.` : '';
  container.innerHTML = `
    <div class="barlist">
      <div class="brow"><span class="name">Amortização extra do crédito</span><div class="track"><div class="fill" style="width:60%; background:var(--invest);"></div></div><span class="amt">${fmtMoney(monthlyExtra)}/mês (dobra em Jun./Nov.)${annualBonus>0?` + ${fmtMoney(annualBonus)} em Dez.`:''}</span></div>
    </div>
    <p class="helptext" style="margin-top:10px;">Este valor é descontado diretamente da Poupança (em vez de lá entrar), porque é dinheiro redirecionado para o crédito.${startNote}</p>
  `;
}


function renderSavingsAutomations(){
  const container = document.getElementById('proj-savings-automations');
  const automations = state.recurring.filter(t => t.kind === 'transferencia');
  if(automations.length === 0){
    container.innerHTML = '<div class="empty">Ainda não tens nenhuma recorrência de poupança configurada.</div>';
    return;
  }
  let html = `<table><thead><tr><th>Nome</th><th>De quem</th><th>Destino</th><th style="text-align:right;">Valor mensal</th><th>Estado</th></tr></thead><tbody>`;
  automations.forEach(tpl=>{
    html += `<tr>
      <td>${escapeHtml(tpl.name)}</td>
      <td><span class="tag ${tpl.owner==='afonso'?'tag-afonso':'tag-leonor'}">${OWNER_LABEL[tpl.owner]}</span></td>
      <td>${ACCOUNT_TYPE_LABEL[tpl.paraTipo||'poupanca']}</td>
      <td class="num">${fmtMoney(tpl.amount)}</td>
      <td><span class="tag" style="color:${tpl.active?'var(--income)':'var(--text-dim)'}">${tpl.active?'Ativa':'Pausada'}</span></td>
    </tr>`;
  });
  html += '</tbody></table>';
  container.innerHTML = html;
}

function computeCompoundSavings(monthlyAmount, annualRatePct, years, initialBalance){
  initialBalance = initialBalance || 0;
  const months = years * 12;
  const monthlyRate = Math.pow(1 + annualRatePct/100, 1/12) - 1;
  let balance = initialBalance;
  const schedule = [];
  for(let m=1; m<=months; m++){
    balance += monthlyAmount;
    balance *= (1 + monthlyRate);
    if(m % 12 === 0) schedule.push({ year: m/12, balance });
  }
  const totalContributed = initialBalance + monthlyAmount * months;
  return { finalBalance: balance, totalContributed, totalInterest: balance - totalContributed, schedule };
}
const LIQUIDITY_INFO = {
  'PPR': { tier: 3, label: 'Capital comprometido', note: 'Pode ter penalização fiscal se levantares antes da reforma, salvo exceções legais (ex: desemprego de longa duração, doença grave, prestações do crédito habitação).', link: 'https://www.consumidor.asf.com.pt/pt/poupan%C3%A7a/planos-de-poupan%C3%A7a', linkLabel: 'ASF — regras oficiais de resgate de PPR' },
  'ETF': { tier: 3, label: 'Capital comprometido', note: 'Vendável em poucos dias úteis, mas o valor pode estar em baixa no momento em que precisares do dinheiro.', link: 'https://investidor.cmvm.pt/PInvestidor/', linkLabel: 'CMVM — Portal do Investidor' },
  'Ações': { tier: 3, label: 'Capital comprometido', note: 'Vendável em poucos dias úteis, mas o valor pode estar em baixa no momento em que precisares do dinheiro.', link: 'https://investidor.cmvm.pt/PInvestidor/', linkLabel: 'CMVM — Portal do Investidor' },
  'Certificados de Aforro': { tier: 2, label: 'Liquidez de curto prazo', note: 'Resgatável ao fim de 3 meses da subscrição, sem penalização, com capital garantido pelo Estado.', link: 'https://www.igcp.pt/pt/aforristas/produtos-de-aforro/certificados-de-aforro', linkLabel: 'IGCP — Certificados de Aforro' },
  'Criptomoedas': { tier: 3, label: 'Capital comprometido', note: 'Sem garantia de capital, sem rede de segurança regulatória equivalente a outros produtos, e com volatilidade muito elevada.', link: 'https://investidor.cmvm.pt/PInvestidor/', linkLabel: 'CMVM — Portal do Investidor' },
  'Depósito a prazo': { tier: 2, label: 'Liquidez de curto prazo', note: 'Confirma com o banco as condições de mobilização antecipada e a data de vencimento.', link: 'https://www.bportugal.pt/', linkLabel: 'Banco de Portugal' },
  'Outro': { tier: 3, label: 'Capital comprometido', note: 'Confirma as condições de liquidez concretas deste produto junto da entidade gestora antes de contares com ele a curto prazo.', link: 'https://investidor.cmvm.pt/PInvestidor/', linkLabel: 'CMVM — Portal do Investidor' },
};
function computeProductProjection(product, years){
  const months = years * 12;
  const monthlyRate = Math.pow(1 + (Number(product.annualRate)||0)/100, 1/12) - 1;
  let balance = Number(product.currentValue)||0;
  const monthlyContribution = Number(product.monthlyContribution)||0;
  for(let m=1; m<=months; m++){
    balance += monthlyContribution;
    balance *= (1 + monthlyRate);
  }
  return balance;
}
function computeProductProjectionSchedule(product, years){
  const months = years * 12;
  const monthlyRate = Math.pow(1 + (Number(product.annualRate)||0)/100, 1/12) - 1;
  let balance = Number(product.currentValue)||0;
  const monthlyContribution = Number(product.monthlyContribution)||0;
  const schedule = [{ year: 0, balance }];
  for(let m=1; m<=months; m++){
    balance += monthlyContribution;
    balance *= (1 + monthlyRate);
    if(m % 12 === 0) schedule.push({ year: m/12, balance });
  }
  return schedule;
}
function populateInvestQuemSelect(){
  const sel = document.getElementById('inv-quem');
  const opts = isSingleUser() ? ['afonso'] : OWNERS;
  sel.innerHTML = opts.map(o=>`<option value="${o}">${OWNER_LABEL[o]}</option>`).join('');
}
function renderInvestSummary(){
  const container = document.getElementById('invest-summary');
  const products = state.investmentProducts;
  const bal = currentBalances();
  const realInvestBalance = bal.afonso_investimento + bal.leonor_investimento;
  if(products.length === 0){
    container.innerHTML = `<div class="empty">Ainda não tens produtos de investimento registados.</div>
      <p class="helptext">Para referência: a conta "Investimentos" no Painel (alimentada por transferências reais) tem atualmente ${fmtMoney(realInvestBalance)}.</p>`;
    return;
  }
  const totalNow = products.reduce((s,p)=> s + (Number(p.currentValue)||0), 0);
  const total5 = products.reduce((s,p)=> s + computeProductProjection(p,5), 0);
  const total10 = products.reduce((s,p)=> s + computeProductProjection(p,10), 0);
  const diff = totalNow - realInvestBalance;
  const diffWarning = Math.abs(diff) > 1
    ? `<p class="helptext" style="color:var(--savings); margin-top:10px;">Isto é ${fmtMoney(Math.abs(diff))} ${diff>0?'a mais do que':'a menos do que'} o saldo real da conta "Investimentos" no Painel (${fmtMoney(realInvestBalance)}). Estes dois valores são independentes — a app não os liga automaticamente, para não contar dinheiro em duplicado. Confirma se isto está a refletir bem a realidade.</p>`
    : `<p class="helptext" style="margin-top:10px;">Bate certo com o saldo real da conta "Investimentos" no Painel (${fmtMoney(realInvestBalance)}).</p>`;
  container.innerHTML = `
    <div class="grid grid-3">
      <div class="stat"><div class="lbl">Valor atual (todos)</div><div class="val gold">${fmtMoney(totalNow)}</div></div>
      <div class="stat"><div class="lbl">Projetado a 5 anos</div><div class="val pos">${fmtMoney(total5)}</div></div>
      <div class="stat"><div class="lbl">Projetado a 10 anos</div><div class="val pos">${fmtMoney(total10)}</div></div>
    </div>
    ${diffWarning}
  `;
}

let __hcN = 0;
function drawHoverChart(el, cfg){
  const labels=cfg.labels, N=labels.length-1, series=cfg.series, id='hc'+(++__hcN);
  const mob=window.innerWidth<900, W=mob?Math.max(280,Math.round(el.clientWidth||(window.innerWidth-64))):1000,H=cfg.h?(mob?Math.round(cfg.h*0.8):cfg.h):(mob?Math.min(300,Math.round(W*0.72)):320),pL=mob?46:70,pR=mob?12:20,pT=mob?14:20,pB=mob?28:34,fs=mob?11.5:11,lw=1;
  const ser2=cfg.refLine?series.concat([{values:[cfg.refLine.v]}]):series;
  let raw=0, mn=0; ser2.forEach(sr=>sr.values.forEach(v=>{ if(v!=null){ if(v>raw) raw=v; if(v<mn) mn=v; } })); raw=(raw*1.04)||1; mn=mn*1.04;
  const span=raw-mn, mag=Math.pow(10,Math.floor(Math.log10(span/4))); const stp=[1,2,2.5,5,10].map(m=>m*mag).find(x=>x*4>=span)||mag*10;
  let yMin=mn<0?Math.floor(mn/stp)*stp:0, yMax=yMin+stp*4; while(yMax<raw){ yMax+=stp; }
  const zr=cfg.zero?null:zoomRange(ser2.flatMap(sr=>sr.values)); if(zr){ yMin=zr[0]; yMax=zr[1]; }
  const rng=yMax-yMin, nG=zr?4:Math.round(rng/stp);
  const X=i=> pL+(W-pL-pR)*(N?i/N:0.5), Y=v=> pT+(H-pT-pB)*(1-(v-yMin)/rng);
  const pth=vals=>{ let d='',on=false; vals.forEach((v,i)=>{ if(v==null){ if(!cfg.connectGaps) on=false; return; } d+=(on?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1)+' '; on=true; }); return d; };
  let grid='', xl='';
  for(let g=0;g<=nG;g++){ const v=yMin+rng*g/nG; grid+=`<line x1="${pL}" x2="${W-pR}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(128,128,128,.2)"/><text x="${pL-8}" y="${Y(v)+4}" text-anchor="end" font-size="${fs}" fill="#7c8696">${(v<0?'−':'')+(Math.abs(v)>=1e6?(Math.round(Math.abs(v)/1e5)/10).toString().replace('.',',')+'M':Math.abs(v)>=1000?(Math.round(Math.abs(v)/100)/10).toString().replace('.',',')+'k':Math.round(Math.abs(v)))}</text>`; }
  if(yMin<0) grid+=`<line x1="${pL}" x2="${W-pR}" y1="${Y(0)}" y2="${Y(0)}" stroke="#7c8696" stroke-opacity=".55" stroke-dasharray="3 3"/>`;
  const stepT=Math.max(1,Math.ceil(N/(mob?5:6))); const ticks=new Set(); for(let k=0;k<=N;k+=stepT) ticks.add(k); if(N-[...ticks].pop()<stepT*0.6) ticks.delete([...ticks].pop()); ticks.add(N);
  [...ticks].forEach((i,k,arr)=>{ xl+=`<text x="${X(i)}" y="${H-(mob?12:10)}" text-anchor="${i===0?'start':(i===N?'end':'middle')}" font-size="${fs}" fill="#7c8696">${mob?String(labels[i]).replace(/ 20(\d\d)$/,' $1'):labels[i]}</text>`; });
  const gid=id+'g', area=series.find(sr=>sr.area);
  const body = (area?(()=>{ const f=area.values.findIndex(v=>v!=null), l=area.values.length-1-[...area.values].reverse().findIndex(v=>v!=null); return `<path d="${pth(area.values)} L ${X(l)} ${Y(Math.max(yMin,Math.min(0,yMax)))} L ${X(f)} ${Y(Math.max(yMin,Math.min(0,yMax)))} Z" fill="url(#${gid})"/>`; })():'')
    + series.filter(sr=>!sr.area).map(sr=>`<path d="${pth(sr.values)}" fill="none" stroke="${sr.color}" stroke-width="${(sr.width||2)*lw}" ${sr.dash?'stroke-dasharray="6 4"':''}/>`).join('')
    + (area?`<path d="${pth(area.values)}" fill="none" stroke="${area.color}" stroke-width="${3*lw}"/>`:'')
    + (()=>{ const de=N<=36?1:12; return series.map(sr=>(cfg.dots!==false&&sr.dots!==false)?sr.values.map((v,i)=>(v==null||(sr.dots!==true&&i%de!==0&&i!==N))?'':`<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" fill="${sr.color}"/>`).join(''):'').join('') })();
  el.innerHTML=`<div style="position:relative;"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;touch-action:pan-y;cursor:crosshair;">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${area?area.color:'#1f8a5c'}" stop-opacity=".30"/><stop offset="1" stop-color="${area?area.color:'#1f8a5c'}" stop-opacity=".03"/></linearGradient></defs>
    ${grid}${xl}${body}${cfg.refLine?`<line x1="${pL}" x2="${W-pR}" y1="${Y(cfg.refLine.v)}" y2="${Y(cfg.refLine.v)}" stroke="${cfg.refLine.color||'#b04a3e'}" stroke-width="1.4" stroke-dasharray="6 4"/><text x="${W-pR}" y="${Y(cfg.refLine.v)-6}" text-anchor="end" font-size="${fs}" fill="${cfg.refLine.color||'#b04a3e'}">${cfg.refLine.label||''}</text>`:''}${(cfg.markers||[]).map((m,k)=>`<circle cx="${X(m.i)}" cy="${Y(m.v)}" r="7" fill="none" stroke="${m.color}" stroke-width="2"/><circle cx="${X(m.i)}" cy="${Y(m.v)}" r="3.5" fill="${m.color}"/><text x="${Math.min(W-pR-4,Math.max(pL+4,X(m.i)))}" y="${Y(m.v)-12-k*(fs+3)}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${m.color}">${m.label||''}</text>`).join('')}${cfg.cursorG?'<g id="tm-cursor"></g>':''}
    <line class="hc-l" y1="${pT}" y2="${H-pB}" stroke="#0f1b2d" stroke-opacity=".5" style="display:none"/>${series.map((sr,k)=>`<circle class="hc-d" data-k="${k}" r="5" fill="${sr.color}" stroke="#fff" stroke-width="2" style="display:none"/>`).join('')}
    </svg><div class="cr-tip hc-t"></div></div>
    <div class="chart-legend" style="margin-top:6px;">${(cfg.legend||series).map(sr=>`<div class="item"><span class="dot" style="background:${sr.color}"></span>${sr.name}</div>`).join('')}</div>${cfg.note||''}`;
  if(cfg.onGeom) cfg.onGeom({W,H,pL,pR,pT,pB,N,X});
  const svg=el.querySelector('svg'), ln=svg.querySelector('.hc-l'), dots=[...svg.querySelectorAll('.hc-d')], tip=el.querySelector('.hc-t');
  svg.addEventListener('pointermove', ev=>{ const r=svg.getBoundingClientRect(); let i=N?Math.round(((ev.clientX-r.left)/r.width*W-pL)/(W-pL-pR)*N):0; i=Math.max(0,Math.min(N,i));
    ln.setAttribute('x1',X(i)); ln.setAttribute('x2',X(i)); ln.style.display='';
    let top=null, t=`<b>${cfg.tipTitle?cfg.tipTitle(i):labels[i]}</b>`;
    series.forEach((sr,k)=>{ const v=sr.values[i], d=dots[k]; if(v==null || (sr.skipIf!=null && series[sr.skipIf].values[i]!=null)){ d.style.display='none'; return; } d.setAttribute('cx',X(i)); d.setAttribute('cy',Y(v)); d.style.display=''; if(top==null||Y(v)<top) top=Y(v); t+=`<br><span style="color:${sr.color}">●</span> ${sr.tipName||sr.name}: ${fmtMoney(v)}`; });
    if(cfg.tipExtra) t+=cfg.tipExtra(i);
    tip.innerHTML=t; tip.style.display='block'; tip.style.left=Math.max(80,Math.min(r.width-80,X(i)/W*r.width))+'px'; tip.style.top=((top==null?pT:top)/H*r.height)+'px'; });
  svg.addEventListener('pointerleave',()=>{ ln.style.display='none'; dots.forEach(d=>d.style.display='none'); tip.style.display='none'; });
}
function ivEnsure(p){
  if(p.initialValue==null){ p.initialValue=Number(p.currentValue)||0; p.startDate=p.startDate||todayISO(); }
  if(!p.startDate) p.startDate=todayISO();
  if(!Array.isArray(p.rates)||!p.rates.length) p.rates=[{from:p.startDate,rate:Number(p.annualRate)||0}];
  if(!Array.isArray(p.holdings)) p.holdings=[];
  if(p.type==='Certificados de Aforro' && !p.caInit2){ p.caInit = p.caInit2 = true;
   if(Number(p.initialValue)>0 && !p.holdings.some(h=>h.ca && h.date===(p.startDate||todayISO()))){
    const d0 = p.startDate || todayISO();
    p.holdings.push({id:uid(), name:'Depósito '+formatDatePT(d0), ca:true, qty:1, cost:Number(p.initialValue), date:d0, period:3, rates:[{from:d0, rate:Number((p.rates&&p.rates[0]&&p.rates[0].rate)||p.annualRate)||0}]});
   }
  }
  if(p.type==='Certificados de Aforro' && p.holdings.some(h=>h.ca)){ caRefresh(p); p.currentValue = ivHSum(p); }
  if(!Array.isArray(p.reforcos)) p.reforcos=[];
  if(!Array.isArray(p.contribs)) p.contribs=[];
  if(!Array.isArray(p.valueLog)) p.valueLog=[];
  return p;
}
function ivRateAt(p,d){ ivEnsure(p); let r=null; p.rates.slice().sort((a,b)=>a.from<b.from?-1:1).forEach(x=>{ if(x.from<=d) r=x.rate; }); return r==null?p.rates.slice().sort((a,b)=>a.from<b.from?-1:1)[0].rate:r; }
function ivProj(p,years){
  if(p.type==='Depósito a prazo' && Array.isArray(p.reforcos) && p.reforcos.length){
    const refs=p.reforcos, sum=refs.reduce((t,r)=>t+(Number(r.amount)||0),0), k0=todayISO().slice(0,7), D=d=>new Date(d+'T00:00:00').getTime(), td=todayISO();
    let b=Math.max(0,(Number(p.currentValue)||0)-sum); const mc=Number(p.monthlyContribution)||0;
    for(let m=1;m<=years*12;m++){ const r=Math.pow(1+(Number(ivRateAt(p,addMonths(k0,m)+'-01'))||0)/100,1/12)-1; b=(b+mc)*(1+r); }
    refs.forEach(r=>{ const days=Math.max(0,(D(td)-D(r.date))/86400000); b+=(Number(r.amount)||0)*Math.pow(1+(Number(r.rate)||0)/100,days/365+years); });
    return b;
  }
  let b=Number(p.currentValue)||0; const mc=Number(p.monthlyContribution)||0, k=todayISO().slice(0,7);
  for(let m=1;m<=years*12;m++){ const r=Math.pow(1+(Number(ivRateAt(p,addMonths(k,m)+'-01'))||0)/100,1/12)-1; b=(b+mc)*(1+r); } return b; }
function ivCycleKey(owner){ return computeCycleStart(owner) || computeCycleList().slice(-1)[0].start; }
function ivPending(){ if(!featOn('investimentos')) return []; return state.investmentProducts.filter(p=>{ ivEnsure(p); if(p.type==='Certificados de Aforro' && p.holdings.some(h=>h.ca)) return false; if(!(Number(p.monthlyContribution)>0)) return false; const k=ivCycleKey(p.owner); return !p.contribs.some(c=>c.viaT ? c.date>=k : c.cycle===k); }); }
function ivUpdateDot(){ const b=document.querySelector('.navlist button[data-view="investimentos"]'); if(!b) return; let d=b.querySelector('.nav-dot'); const n=ivPending().length; if(n&&!d){ d=document.createElement('span'); d.className='nav-dot'; b.appendChild(d); } if(d) d.style.display=n?'':'none'; }
function pprLockNote(p){
  const ds=(p.contribs||[]).map(c=>c.date).filter(Boolean).sort();
  const first = ds[0] || (p.valueLog&&p.valueLog[0]&&p.valueLog[0].date) || '';
  let when='';
  if(first){ const d=new Date(first+'T00:00:00'); d.setFullYear(d.getFullYear()+5); when=' A entrada mais antiga fica livre em '+formatDatePT(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))+'.'; }
  return `<div class="fu-acc" style="margin:6px 0;color:#8a5a00;">O dinheiro fica preso 5 anos. Antes disso, levantar pode ter penalização fiscal.${when}</div>`;
}
function ivSrcSelect(p){
  const dest = p.inSavings ? 'poupanca' : 'investimento';
  const opts=[['corrente','Conta à ordem'],['poupanca','Poupança'],['investimento','Investimentos']].filter(o=>o[0]!==dest).map(o=>`<option value="${o[0]}">${o[1]}</option>`).join('');
  return `<label class="sim-f"><span>De onde vem o dinheiro?</span><span class="set-pill"><select data-src>${opts}<option value="novo">Doação</option></select></span></label>`;
}
function ivSrcTransfer(p, src, amount, date, old){
  // cria, atualiza ou remove a transferência ligada a um reforço. Devolve o id (ou null).
  const dest = p.inSavings ? 'poupanca' : 'investimento';
  let t = old && state.transfers.find(x=>x.id===old);
  if(!(amount>0) || !src || src==='novo' || src===dest){ if(t) state.transfers = state.transfers.filter(x=>x!==t); return null; }
  if(!t){ t = { id: uid(), prodId: p.id }; state.transfers.push(t); }
  Object.assign(t,{ date: date||todayISO(), fromOwner:p.owner, fromType:src, toOwner:p.owner, toType:dest, amount, desc:'Reforço '+p.name });
  t.toSub='p:'+p.id;
  return t.id;
}
function ivSave(msg){ saveState(); renderAll(); if(msg) showToast(msg); }
function renderInvNotice(){
  const box=document.getElementById('inv-notice'); if(!box) return;
  const pend=ivPending();
  if(!pend.length){ box.innerHTML=''; return; }
  box.innerHTML=`<div class="card iv-notice"><div class="card-title">Novo ciclo · o que investiste?</div>
    <p class="helptext" style="margin-top:-6px;">Desde que confirmaste o salário. Regista o que investiste em cada produto (ou “Não investi”) — a estimativa e o gráfico passam a contar com isso.</p>
    ${pend.map(p=>`<div class="iv-nrow" data-nid="${p.id}"><div class="iv-nn"><b>${escapeHtml(p.name)}</b><span>${OWNER_LABEL[p.owner]} · estimado ${fmtMoney(p.monthlyContribution)}</span></div>
      <span class="set-pill"><input type="number" min="0" step="1" value="${p.monthlyContribution}"><b>€</b></span>
      <button type="button" class="btn" data-nok="${p.id}">✓ Registar</button><button type="button" class="btn secondary" data-nno="${p.id}">Não investi</button></div>`).join('')}</div>`;
  const reg=(id,zero)=>{ const p=state.investmentProducts.find(x=>x.id===id); const row=box.querySelector(`[data-nid="${id}"]`); const amt=zero?0:Math.max(0,parseFloat(row.querySelector('input').value)||0);
    p.contribs.push({cycle:ivCycleKey(p.owner),date:todayISO(),amount:amt}); p.currentValue=(Number(p.currentValue)||0)+amt; ivSave(zero?'Anotado: não investiste neste ciclo.':'Investimento registado.'); };
  box.querySelectorAll('[data-nok]').forEach(b=>b.addEventListener('click',()=>reg(b.dataset.nok,false)));
  box.querySelectorAll('[data-nno]').forEach(b=>b.addEventListener('click',()=>reg(b.dataset.nno,true)));
}
function ivEditReset(){ window.__ivEdit=null; const f=document.getElementById('form-invest-produto'); if(f) f.reset(); const t=document.getElementById('inv-form-title'); if(t) t.textContent='Novo produto'; const b=document.getElementById('inv-submit'); if(b) b.textContent='Adicionar produto'; }
function ivStartEdit(id){
  const p=state.investmentProducts.find(x=>x.id===id); if(!p) return; window.__ivEdit=id;
  document.getElementById('inv-nome').value=p.name; document.getElementById('inv-tipo').value=p.type; document.getElementById('inv-quem').value=p.owner;
  document.getElementById('inv-valor-atual').value=p.currentValue; document.getElementById('inv-contribuicao').value=p.monthlyContribution||0; document.getElementById('inv-taxa').value=ivRateAt(p,todayISO()); document.getElementById('inv-taxa-desde').value='';
  document.getElementById('inv-banco').value=p.bank||''; document.getElementById('inv-poup').checked=!!p.inSavings; document.getElementById('inv-taxa').dispatchEvent(new Event('input'));
  document.getElementById('inv-form-title').textContent='Editar produto'; document.getElementById('inv-submit').textContent='Guardar alterações';
  const c=document.getElementById('inv-form-card'); c.style.display=''; c.scrollIntoView({behavior:'smooth',block:'start'});
}
function ivTimeline(){
  const prods=state.investmentProducts.filter(p=>p.type!=='Depósito a prazo').map(ivEnsure);
  const today=todayISO(), s0=prods.length?prods.map(p=>p.startDate).sort()[0]:today;
  const dates=[s0]; computeCycleList().forEach(c=>{ if(c.start>s0 && c.start<=today) dates.push(c.start); });
  const C=dates.length, base=dates[C-1], bKey=base.slice(0,7), H=120;
  for(let k=1;k<=H;k++) dates.push(addMonths(bKey,k)+'-'+base.slice(8,10));
  const fmt=d=>parseInt(d.slice(8,10),10)+' '+monthLabel(d.slice(0,7)).toLowerCase();
  const labels=dates.map(fmt);
  const idxOf=d=>{ let r=0; for(let i=0;i<C;i++) if(dates[i]<=d) r=i; return r; };
  return {cyc:dates.slice(0,C),C,curIdx:C-1,dates,labels,idxOf,N:C+H};
}
function ivSeries(p,T){
  ivEnsure(p);
  const real=Array(T.N).fill(null), inv=Array(T.N).fill(null), est=Array(T.N).fill(null), estInv=Array(T.N).fill(null);
  const st=T.idxOf(p.startDate); let bal=Number(p.initialValue)||0;
  const ev=[]; p.contribs.forEach(c=>ev.push({i:T.idxOf(c.cycle),d:c.date,k:'c',v:Number(c.amount)||0})); p.valueLog.forEach(l=>ev.push({i:T.idxOf(l.date),d:l.date,k:'v',v:Number(l.value)||0}));
  ev.sort((a,b)=>a.d<b.d?-1:1);
  for(let i=st;i<=T.curIdx;i++){
    let paid=0; ev.filter(e=>Math.max(e.i,st)===i).forEach(e=>{ if(e.k==='c'){ bal+=e.v; paid+=e.v; } else bal=e.v; });
    real[i]=bal; inv[i]=(i===st && !p.contribs.length && false)?0:paid;
  }
  const mc=Number(p.monthlyContribution)||0;
  let b=real[T.curIdx]; est[T.curIdx]=b; estInv[T.curIdx]=null;
  for(let i=T.curIdx+1;i<T.N;i++){ const rm=Math.pow(1+(Number(ivRateAt(p,T.dates[i]))||0)/100,1/12)-1; b=(b+mc)*(1+rm); est[i]=b; estInv[i]=mc; }
  return {real,inv,est,estInv,st};
}
const IV_UNIT={'Ações':['ações','Quantas ações compraste?'],'ETF':['unidades','Quantas unidades compraste?'],'Criptomoedas':['moedas','Que quantidade compraste?']};
function ivHCfg(type){ return IV_UNIT[type]||null; }
const CA_TAX = 0.28;
document.addEventListener('click', ev=>{
  const t=ev.target; if(!t.closest) return;
  if(t.closest('#ca-modal-x')){ document.getElementById('ca-modal').classList.remove('show'); return; }
  const r=t.closest('[data-caopen]'); if(!r || t.closest('button')) return;
  caOpenPop(r.getAttribute('data-capid'), r.getAttribute('data-caopen'));
});
// Memorizado: é chamado centenas de milhares de vezes com os mesmos argumentos ao projetar os
// Certificados de Aforro (cada mês recalcula desde a compra). O resultado só depende de (iso, n).
const _caAddMMemo = new Map();
function caAddM(iso,n){ const key = iso+'|'+n; const hit = _caAddMMemo.get(key); if(hit !== undefined) return hit; const r = caAddMCalc(iso,n); _caAddMMemo.set(key, r); return r; }
function caAddMCalc(iso,n){ const [y,m,d]=iso.split('-').map(Number); const t=new Date(y,m-1+n,1); const last=new Date(t.getFullYear(),t.getMonth()+1,0).getDate(); t.setDate(Math.min(d,last)); return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0'); }
function caRateAt(h,d){ const rs=(h.rates||[]).slice().sort((a,b)=>a.from<b.from?-1:1); let r=rs.length?rs[0].rate:0; rs.forEach(x=>{ if(x.from<=d) r=x.rate; }); return Number(r)||0; }
function caSchedule(h, asOf){
  asOf = asOf || todayISO(); const per = Math.max(1, Number(h.period)||3), out = [];
  let v = Number(h.cost)||0, start = h.date, guard = 0;
  while(guard++ < 600){
    const end = caAddM(start, per); if(end > asOf) break;
    const rate = caRateAt(h,start), gi = v*rate/100*per/12;
    v += gi; out.push({date:end, rate, gross:gi, net:gi*(1-CA_TAX), value:v}); start = end;
  }
  return {periods:out, lastStart:start, value:v, per};
}
function caGross(h, asOf){
  asOf = asOf || todayISO(); const sc = caSchedule(h, asOf);
  const D = d=>new Date(d+'T00:00:00').getTime(), rate = caRateAt(h, sc.lastStart);
  return sc.value * (1 + rate/100 * Math.max(0,(D(asOf)-D(sc.lastStart)))/86400000/365);
}
function caNet(h, asOf){ const c = Number(h.cost)||0, g = caGross(h, asOf); return g > c ? c + (g-c)*(1-CA_TAX) : g; }
function caRefresh(p){
  (p.holdings||[]).forEach(h=>{
    if(!h.ca) return;
    h.value = caNet(h); const log = [];
    let m = h.date.slice(0,7)+'-01'; const today = todayISO();
    while(m < today){ const d = m < h.date ? h.date : m; log.push({date:d, qty:1, value:caNet(h,d), cost:h.cost}); m = addMonths(m.slice(0,7),1)+'-01'; }
    log.push({date:today, qty:1, value:h.value, cost:h.cost}); h.log = log;
  });
}
function ivHVal(h){ if(h.ca) return caNet(h); return h.value!=null?Number(h.value)||0:(Number(h.qty)||0)*(Number(h.price)||0); }
function ivHSum(p){ return p.holdings.reduce((t,h)=>t+ivHVal(h),0); }
function caForm(container,pid,hid){
  const p=state.investmentProducts.find(x=>x.id===pid); if(!p) return;
  const pop=(hid && container.querySelector(`[data-capop="${hid}"]`)) || container.querySelector(`[data-hpop="${pid}"]`); if(!pop) return;
  if(hid && pop.style.display!=='none' && pop.innerHTML){ pop.style.display='none'; pop.innerHTML=''; return; }
  const h=hid?p.holdings.find(x=>x.id===hid):null;
  const f=(lbl,inner)=>`<label class="sim-f"><span>${lbl}</span><span class="set-pill">${inner}</span></label>`;
  const inp=(k,type,val,unit,ph)=>`<input type="${type}" ${type==='number'?'min="0" step="any"':''} data-hf="${k}" value="${val==null?'':val}" ${ph?`placeholder="${ph}"`:''}>${unit?`<b>${unit}</b>`:''}`;
  const g=k=>{ const e=pop.querySelector(`[data-hf="${k}"]`); return e?e.value:''; };
  pop.style.display='';
  if(!h){
    pop.innerHTML=`<div class="sim-fields" style="margin:0;">${f('Nome (opcional)',inp('name','text','',null,'ex: Série F jan 2025'))}${f('Valor depositado',inp('amt','number','','€'))}${f('Data do depósito',inp('date','date',lastDateISO(todayISO())))}${f('Taxa anual bruta',inp('rate','number',ivRateAt(p,todayISO()),'%'))}${f('Juros a cada (meses)',inp('per','number',3,'meses'))}
      <button type="button" class="btn" data-hsave>Adicionar</button><button type="button" class="btn secondary" data-hcancel>Cancelar</button></div>`;
    pop.querySelector('[data-hcancel]').onclick=()=>{ pop.style.display='none'; };
    pop.querySelector('[data-hsave]').onclick=()=>{
      const amt=Math.max(0,parseFloat(g('amt'))||0), date=g('date')||todayISO(), rate=parseFloat(g('rate'));
      if(!amt||isNaN(rate)){ showToast('Preenche o valor e a taxa.'); return; }
      rememberDate(date); p.holdings.push({id:uid(),name:g('name').trim()||('Depósito '+formatDatePT(date)),ca:true,qty:1,cost:amt,date,period:Math.max(1,parseInt(g('per'))||3),rates:[{from:date,rate}]});
      caRefresh(p); p.currentValue=ivHSum(p); p.valueLog.push({date:todayISO(),value:p.currentValue}); ivSave('Subscrição adicionada.');
    };
    return;
  }
  const hist=(h.rates||[]).slice().sort((a,b)=>a.from<b.from?-1:1).map(r=>`${r.rate}% desde ${formatDatePT(r.from)}`).join(' · ');
  pop.innerHTML=`<div class="iv-upd"><b>${escapeHtml(caName(h))}</b><div class="micro" style="margin:4px 0 8px;">Taxas: ${hist}</div>
    <div class="sim-fields" style="margin:0;">${f('Nome',inp('nm','text',caName(h)))}${f('Valor depositado',inp('amt','number',h.cost,'€'))}${f('Data do depósito',inp('date','date',h.date))}${f('Nova taxa (opcional)',inp('nrate','number','','%'))}${f('Válida desde',inp('nfrom','date',todayISO()))}${f('Juros a cada (meses)',inp('per','number',h.period||3,'meses'))}
    <button type="button" class="btn" data-hsave>Guardar</button><button type="button" class="btn secondary" data-hcancel>Cancelar</button></div></div>`;
  pop.querySelector('[data-hcancel]').onclick=()=>{ pop.style.display='none'; };
  pop.querySelector('[data-hsave]').onclick=()=>{
    const amt=Math.max(0,parseFloat(g('amt'))||0), date=g('date')||h.date; if(!amt){ showToast('Indica o valor depositado.'); return; }
    if(date!==h.date){ h.date=date; if(h.rates&&h.rates.length){ const r0=h.rates.slice().sort((a,b)=>a.from<b.from?-1:1)[0]; r0.from=date; } }
    { const nm=g('nm').trim(); if(nm && nm!==caName(h)) h.name=nm; }
    h.period=Math.max(1,parseInt(g('per'))||h.period||3);
    h.cost=amt; const nr=parseFloat(g('nrate')); if(!isNaN(nr)){ h.rates.push({from:g('nfrom')||todayISO(),rate:nr}); }
    caRefresh(p); p.currentValue=ivHSum(p); p.valueLog.push({date:todayISO(),value:p.currentValue}); ivSave('Subscrição atualizada.');
  };
}
function ivHForm(container,pid,hid){
  const p=state.investmentProducts.find(x=>x.id===pid), pop=container.querySelector(`[data-hpop="${pid}"]`); if(!p||!pop) return;
  if(p.type==='Depósito a prazo') return dpForm(container,pid);
  if(p.type==='Certificados de Aforro') return caForm(container,pid,hid);
  const h=hid?p.holdings.find(x=>x.id===hid):null, cfg=ivHCfg(p.type), un=cfg?cfg[0]:'';
  const f=(lbl,inner)=>`<label class="sim-f"><span>${lbl}</span><span class="set-pill">${inner}</span></label>`;
  const inp=(k,type,val,unit,ph)=>`<input type="${type}" ${type==='number'?'min="0" step="any"':''} data-hf="${k}" value="${val==null?'':val}" ${ph?`placeholder="${ph}"`:''}>${unit?`<b>${unit}</b>`:''}`;
  const g=k=>{ const e=pop.querySelector(`[data-hf="${k}"]`); return e?e.value:''; };
  pop.style.display='';
  if(!h){
    pop.innerHTML=`<div class="sim-fields" style="margin:0;">${f('Nome'+(cfg?' / ticker':' (série, fundo...)'),inp('name','text','',null,p.type==='Ações'?'ex: NVIDIA':'nome'))}
      ${cfg?f(cfg[1],inp('qty','number','',un)):''}${f('Quanto investiste? (total)',inp('amt','number','','€'))}${f('Quando? (vazio = hoje)',inp('date','date',''))}
      <button type="button" class="btn" data-hsave>Adicionar</button><button type="button" class="btn secondary" data-hcancel>Cancelar</button></div>`;
    pop.querySelector('[data-hcancel]').onclick=()=>{ pop.style.display='none'; };
    pop.querySelector('[data-hsave]').onclick=()=>{
      const name=g('name').trim(), qty=cfg?Math.max(0,parseFloat(g('qty'))||0):1, amt=Math.max(0,parseFloat(g('amt'))||0), date=g('date')||todayISO();
      if(!name||!amt||(cfg&&!qty)){ showToast('Preenche o nome, a quantidade e quanto investiste.'); return; }
      rememberDate(date); p.holdings.push({id:uid(),name,qty,cost:amt,value:amt,log:[{date,qty,value:amt,cost:amt}]});
      p.currentValue=ivHSum(p); p.valueLog.push({date:todayISO(),value:p.currentValue}); ivSave('Subdivisão adicionada.');
    };
    return;
  }
  pop.innerHTML=`<div class="iv-upd"><b>${escapeHtml(h.name)}</b>
    <label class="iv-same"><input type="checkbox" data-hf="same" checked> Tudo na mesma (sem compras nem vendas)</label>
    <div class="iv-mov" style="display:none;"><div class="sim-tabs" style="max-width:260px;"><button type="button" data-mv="buy" class="on">Comprei</button><button type="button" data-mv="sell">Vendi</button></div>
      <div class="sim-fields" style="margin:8px 0 0;">${cfg?f('Quantas '+un+'?',inp('mq','number','',un)):''}${f('Por quanto? (total)',inp('ma','number','','€'))}${f('Quando? (vazio = hoje)',inp('md','date',''))}</div></div>
    <div class="sim-fields" style="margin:8px 0 0;">${f('Quanto vale hoje? (posição toda)',inp('now','number',ivHVal(h).toFixed(2),'€'))}
      <button type="button" class="btn" data-hsave>Guardar</button><button type="button" class="btn secondary" data-hcancel>Cancelar</button></div></div>`;
  let mv='buy'; const mov=pop.querySelector('.iv-mov'), same=pop.querySelector('[data-hf="same"]');
  same.onchange=()=>{ mov.style.display=same.checked?'none':''; };
  pop.querySelectorAll('[data-mv]').forEach(b=>b.onclick=()=>{ mv=b.dataset.mv; pop.querySelectorAll('[data-mv]').forEach(x=>x.classList.toggle('on',x===b)); });
  pop.querySelector('[data-hcancel]').onclick=()=>{ pop.style.display='none'; };
  pop.querySelector('[data-hsave]').onclick=()=>{
    const today=todayISO(); let date=today;
    if(!same.checked){
      const q=cfg?Math.max(0,parseFloat(g('mq'))||0):0, a=Math.max(0,parseFloat(g('ma'))||0); date=g('md')||today;
      if(!a||(cfg&&!q)){ showToast('Diz quantas e por quanto.'); return; }
      if(mv==='buy'){ h.qty=(Number(h.qty)||0)+(cfg?q:0); h.cost=(Number(h.cost)||0)+a; }
      else { const before=cfg?(Number(h.qty)||0):ivHVal(h), took=cfg?Math.min(q,before):Math.min(a,before), fr=before>0?took/before:0; h.cost=(Number(h.cost)||0)*(1-fr); if(cfg) h.qty=before-took; }
      h.value=ivHVal(h)+(mv==='buy'?a:-a); if(h.value<0) h.value=0;
      h.log=(h.log||[]); h.log.push({date,qty:h.qty,value:h.value,cost:h.cost});
    }
    const nv=parseFloat(g('now')); if(!isNaN(nv)){ h.value=Math.max(0,nv); h.log=(h.log||[]).filter(l=>l.date!==today||!same.checked&&false); h.log.push({date:today,qty:h.qty,value:h.value,cost:h.cost}); }
    p.currentValue=ivHSum(p); p.valueLog.push({date:today,value:p.currentValue}); ivSave('Evolução registada.');
  };
}
function caName(h){ return /^Depósito \d{2}\/\d{2}\/\d{4}$/.test(h.name||'') ? 'Depósito '+formatDatePT(h.date) : h.name; }
function caAvgRate(p){ const hs=(p.holdings||[]).filter(h=>h.ca), t=todayISO(); const c=hs.reduce((a,h)=>a+(Number(h.cost)||0),0); if(!c) return 0; return +(hs.reduce((a,h)=>a+(Number(h.cost)||0)*caRateAt(h,t),0)/c).toFixed(3); }
function caOpenPop(pid,hid){
  const p=state.investmentProducts.find(x=>x.id===pid); const h=p&&p.holdings.find(x=>x.id===hid); if(!h) return;
  const m=document.getElementById('ca-modal'); document.getElementById('ca-modal-t').textContent=caName(h);
  document.getElementById('ca-modal-b').innerHTML=caSchedHtml(h); m.classList.add('show');
}
function caSchedHtml(h){
  const sc = caSchedule(h), per = sc.per, nextDate = caAddM(sc.lastStart, per), nextInt = sc.value*caRateAt(h,sc.lastStart)/100*per/12;
  const rows = sc.periods.slice().reverse().map(x=>`<tr><td>${formatDatePT(x.date)}</td><td>${x.rate}%</td><td>+${fmtMoney(x.gross)}</td><td style="color:#1f8a5c">+${fmtMoney(x.net)}</td><td>${fmtMoney(x.value)}</td></tr>`).join('');
  return `<div class="ca-det"><div class="micro" style="margin-bottom:6px;">Depósito de ${fmtMoney(h.cost)} em ${formatDatePT(h.date)} · juros a cada ${per} meses<br>Próximo pagamento: <b>${formatDatePT(nextDate)}</b> (cerca de ${fmtMoney(nextInt)} bruto)</div>
    <table class="ca-tbl"><thead><tr><th>Data</th><th>Taxa</th><th>Bruto</th><th>Líquido</th><th>Valor</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="micro">Ainda não passou nenhum período.</td></tr>'}</tbody></table></div>`;
}
function caList(p){
  const hs=p.holdings.filter(h=>h.ca).sort((x,y)=>x.date<y.date?-1:(x.date>y.date?1:0));
  const tot=hs.reduce((a,h)=>({c:a.c+(Number(h.cost)||0),g:a.g+caGross(h),n:a.n+caNet(h)}),{c:0,g:0,n:0});
  const rows=hs.map(h=>{ const g=caGross(h), n=caNet(h), c=Number(h.cost)||0, rate=ivRateAt({rates:h.rates,startDate:h.date,type:p.type,holdings:[],contribs:[],valueLog:[],initialValue:c},todayISO());
    return `<div class="ca-row ca-click" data-caopen="${h.id}" data-capid="${p.id}"><div class="ca-top"><b>${escapeHtml(caName(h))}</b><span><button class="icon-btn" data-hedit="${h.id}" title="Editar / mudar taxa">Editar</button><button class="icon-btn" data-hdel="${h.id}" title="Remover">✕</button></span></div><div class="ca-sub">${formatDatePT(h.date)} · taxa ${rate}% · <span class="ca-more">Ver juros</span></div><div class="ca-nums"><div><small>Depositado</small><b>${fmtMoney(c)}</b></div><div><small>Bruto</small><b>${fmtMoney(g)}</b></div><div><small>Líquido</small><b style="color:#1f8a5c">${fmtMoney(n)}</b></div></div><div class="iv-hpop" data-capop="${h.id}" style="display:none;"></div></div>`; }).join('');
  const sum = hs.length ? `<div class="ca-row ca-tot"><div class="ca-top"><b>Total</b></div><div class="ca-sub">juros líquidos +${fmtMoney(tot.n-tot.c)} · brutos +${fmtMoney(tot.g-tot.c)}</div><div class="ca-nums"><div><small>Depositado</small><b>${fmtMoney(tot.c)}</b></div><div><small>Bruto</small><b>${fmtMoney(tot.g)}</b></div><div><small>Líquido</small><b style="color:#1f8a5c">${fmtMoney(tot.n)}</b></div></div></div>` : '';
  return `<div class="iv-hl ca-hl"><div class="iv-hh ca-hh"><span>Subscrições${hs.length?' · '+hs.length:''}</span><button type="button" class="btn secondary" data-hadd="${p.id}">+ Subscrição</button></div>${rows}</div><div class="iv-hpop" data-hpop="${p.id}" style="display:none;"></div>`;
}
function dpList(p){
  const hs=(p.reforcos||[]).slice().sort((a,b)=>a.date<b.date?1:-1), D=d=>new Date(d+'T00:00:00').getTime(), td=todayISO();
  const rows=hs.map(r=>{ const days=Math.max(0,(D(td)-D(r.date))/86400000), v=(Number(r.amount)||0)*Math.pow(1+(Number(r.rate)||0)/100,days/365);
    const oth=otherOwnerOf(p.owner), mine=r.por&&r.por!==p.owner;
    return `<div class="iv-hrow"><div class="iv-hn"><b>Reforço de ${formatDatePT(r.date)}</b><span>${fmtMoney(r.amount)} · taxa ${r.rate}%${mine?' · dinheiro '+(oth==='leonor'?'da ':'do ')+OWNER_LABEL[oth]:''}</span></div><div class="iv-hv"><b>${fmtMoney(v)}</b><span style="color:#1f8a5c">+${fmtMoney(v-(Number(r.amount)||0))}</span></div><button class="icon-btn" data-redit="${r.id}" title="Editar">✎</button><button class="icon-btn" data-rdel="${r.id}" title="Remover">✕</button></div>`; }).join('');
  return `<div class="iv-hl"><div class="iv-hh"><span>Reforços${hs.length?' · '+hs.length:''}</span><button type="button" class="btn secondary" data-hadd="${p.id}">Reforço</button></div>${rows}</div><div class="iv-hpop" data-hpop="${p.id}" style="display:none;"></div>`;
}
function dpForm(container,pid,rid){
  const p=state.investmentProducts.find(x=>x.id===pid), pop=container.querySelector(`[data-hpop="${pid}"]`); if(!p||!pop) return;
  const ed=rid?(p.reforcos||[]).find(x=>x.id===rid):null;
  if(!ed && pop.style.display!=='none' && pop.innerHTML){ pop.style.display='none'; pop.innerHTML=''; return; }
  const f=(lbl,inner)=>`<label class="sim-f"><span>${lbl}</span><span class="set-pill">${inner}</span></label>`;
  const g=k=>{ const e=pop.querySelector(`[data-hf="${k}"]`); return e?e.value:''; };
  pop.style.display='';
  pop.innerHTML=`<div class="sim-fields" style="margin:0;">${f('Quanto reforçaste?',`<input type="number" min="0" step="any" data-hf="amt" placeholder="0,00" value="${ed?ed.amount:''}"><b>€</b>`)}${f('Quando?',`<input type="date" data-hf="date" value="${ed?ed.date:lastDateISO(todayISO())}" max="${todayISO()}">`)}${f('Taxa anual',`<input type="number" min="0" step="any" data-hf="rate" value="${ed?ed.rate:ivRateAt(p,todayISO())}"><b>%</b>`)}${ed?'':ivSrcSelect(p)}${f('Dinheiro de',`<select data-hf="por"><option value="">${OWNER_LABEL[p.owner]}</option><option value="${otherOwnerOf(p.owner)}"${ed&&ed.por&&ed.por!==p.owner?' selected':''}>${OWNER_LABEL[otherOwnerOf(p.owner)]}</option></select>`)}
    <button type="button" class="btn" data-hsave>${ed?'Guardar':'Adicionar'}</button><button type="button" class="btn secondary" data-hcancel>Cancelar</button></div>`;
  pop.querySelector('[data-hcancel]').onclick=()=>{ pop.style.display='none'; pop.innerHTML=''; };
  pop.querySelector('[data-hsave]').onclick=()=>{
    const amt=Math.max(0,parseFloat(g('amt'))||0), date=g('date')||todayISO(), rate=parseFloat(g('rate'));
    if(!amt||isNaN(rate)){ showToast('Indica quanto e a taxa.'); return; }
    if(ed){ const old=Number(ed.amount)||0; ed.amount=amt; ed.date=date; ed.rate=rate; ed.por=g('por')||undefined;
      if(ed.trId){ const t=state.transfers.find(x=>x.id===ed.trId); if(t){ t.amount=amt; t.date=date; } }
      p.currentValue=Math.max(0,(Number(p.currentValue)||0)+amt-old); p.valueLog.push({date:todayISO(),value:p.currentValue}); ivSave('Reforço atualizado.'); return; }
    const sel=pop.querySelector('[data-src]'), trId=ivSrcTransfer(p,sel?sel.value:'novo',amt,date,null);
    rememberDate(date); p.reforcos.push({id:uid(),date,amount:amt,rate,trId:trId||undefined,por:g('por')||undefined}); p.currentValue=(Number(p.currentValue)||0)+amt; p.valueLog.push({date:todayISO(),value:p.currentValue}); ivSave('Reforço registado.');
  };
}
function ivEntries(p){
  ivEnsure(p);
  const cs=p.contribs.filter(c=>Number(c.amount)>0).slice().sort((a,b)=>a.date<b.date?1:-1);
  if(!cs.length) return '';
  const rows=cs.map(c=>`<div class="iv-hrow"><div class="iv-hn"><b>Entrada de ${formatDatePT(c.date)}</b><span>${c.trId?'ligada a uma transferência':'registada no cartão'}</span></div><div class="iv-hv"><b>${fmtMoney(c.amount)}</b></div></div>`).join('');
  return `<div class="iv-hl"><div class="iv-hh"><span>Entradas · ${cs.length}</span></div>${rows}</div>`;
}
function ivHList(p){
  if(p.type==='Depósito a prazo'){ ivEnsure(p); return dpList(p); }
  if(p.type==='Certificados de Aforro'){ ivEnsure(p); return caList(p); }
  const hs=p.holdings, cfg=ivHCfg(p.type);
  const rows=hs.map(h=>{ const v=ivHVal(h), g=v-(Number(h.cost)||0), gp=h.cost>0?g/h.cost*100:null;
    return `<div class="iv-hrow"><div class="iv-hn"><b>${escapeHtml(h.name)}</b><span>${cfg?(+(+h.qty).toFixed(4))+' '+cfg[0]+' · ':''}investido ${fmtMoney(h.cost)}</span></div><div class="iv-hv"><b>${fmtMoney(v)}</b><span style="color:${g>=0?'#1f8a5c':'#c0392b'}">${g>=0?'+':'−'}${fmtMoney(Math.abs(g))}${gp==null?'':' · '+(g>=0?'+':'−')+Math.abs(gp).toFixed(1)+'%'}</span></div><button class="icon-btn" data-hedit="${h.id}" title="Registar evolução">Atualizar</button><button class="icon-btn" data-hdel="${h.id}" title="Remover">✕</button></div>`; }).join('');
  return `<div class="iv-hl"><div class="iv-hh"><span>Subdivisões${hs.length?' · '+hs.length:''}</span><button type="button" class="btn secondary" data-hadd="${p.id}">Subdivisão</button></div>${rows}</div><div class="iv-hpop" data-hpop="${p.id}" style="display:none;"></div>`;
}
function ivHSeries(h,p,T){
  const logs=(h.log||[]).slice().sort((a,b)=>a.date<b.date?-1:1), real=Array(T.N).fill(null), est=Array(T.N).fill(null), cost=Array(T.N).fill(null);
  for(let i=0;i<=T.curIdx;i++){ let l=null; logs.forEach(x=>{ if(T.idxOf(x.date)<=i) l=x; }); if(l){ real[i]=l.value!=null?l.value:l.qty*l.price; cost[i]=l.cost; } }
  let b=real[T.curIdx]; if(b==null) return {real,est,cost};
  est[T.curIdx]=b; for(let i=T.curIdx+1;i<T.N;i++){ b*=Math.pow(1+(Number(ivRateAt(p,T.dates[i]))||0)/100,1/12); est[i]=b; }
  return {real,est,cost};
}
function ivDrillChart(container,type){
  const colors=['#3d6f8e','#b0627f','#C99A5B','#8E7CC3','#5B9BC9','#C95B8B','#7a8a99','#1f8a5c'];
  const T=ivTimeline(), items=[];
  state.investmentProducts.filter(p=>p.type===type).forEach(p=>{
    if(p.holdings.length) p.holdings.forEach(h=>{ const x=ivHSeries(h,p,T); items.push({name:(p.holdings.length>1||true)?h.name:p.name, sub:p.name, ...x}); });
    else { const x=ivSeries(p,T); const c=(Number(p.initialValue)||0)+p.contribs.reduce((a,c)=>a+(Number(c.amount)||0),0); items.push({name:p.name, sub:'', real:x.real, est:x.est, cost:x.real.map(v=>v==null?null:c)}); }
  });
  const series=[]; items.forEach((it,i)=>{ const c=colors[i%colors.length], k=series.length; series.push({name:escapeHtml(it.name),tipName:escapeHtml(it.name),color:c,values:it.real,dots:true,width:2.5}); series.push({name:escapeHtml(it.name)+' (estim.)',tipName:escapeHtml(it.name)+' (estim.)',color:c,values:it.est,dash:true,skipIf:k}); });
  const hasH=state.investmentProducts.some(p=>p.type===type&&p.holdings.length);
  drawHoverChart(container,{ labels:T.labels, tipTitle:i=> i===0?'Início · '+T.labels[i]:(i<=T.curIdx?'Ciclo de ':'')+T.labels[i]+(i>T.curIdx?' · estimativa':''),
    legend:[{name:'Real (registado)',color:'#1f8a5c'},{name:'Estimativa (tracejado)',color:'#7c8696'},...items.map((it,i)=>({name:escapeHtml(it.name),color:colors[i%colors.length]}))],
    series, connectGaps:false,
    tipExtra:i=>{ if(i>T.curIdx) return ''; return items.map(it=>{ const v=it.real[i], c=it.cost[i]; if(v==null||!(c>0)) return ''; const g=v-c; return `<br><span style="color:${g>=0?'#8fe0b9':'#ff9a8f'}">${escapeHtml(it.name)}: ${g>=0?'+':'−'}${fmtMoney(Math.abs(g))} (${g>=0?'+':'−'}${Math.abs(g/c*100).toFixed(1)}%)</span>`; }).join(''); },
    note:`<p class="helptext" style="margin-top:6px;">${escapeHtml(type)}: desempenho de cada ${hasH?'subdivisão':'produto'} ao longo do tempo (valor = quantidade × preço que registares). No hover vês também o ganho. Tracejado = estimativa com a taxa do produto.${hasH?'':' Adiciona subdivisões nos cartões acima para veres cada investimento separado.'}</p>` });
}
function renderInvestProdutosChart(){
  const container = document.getElementById('invest-produtos-chart');
  const products = state.investmentProducts.filter(p=>p.type!=='Depósito a prazo');
  if(products.length === 0){ container.innerHTML = '<div class="empty">Adiciona um produto acima para veres a evolução.</div>'; return; }
  const colors = ['#3d6f8e','#b0627f','#C99A5B','#8E7CC3','#5B9BC9','#C95B8B','#7a8a99'];
  const types=[...new Set(products.map(p=>p.type))]; if(window.__ivDrill && !types.includes(window.__ivDrill)) window.__ivDrill=null;
  const drill=window.__ivDrill||null;
  const chips=document.getElementById('ivc-chips'); chips.innerHTML=['Tudo',...types].map(t=>`<button type="button" class="sim-chip ${(t==='Tudo'?!drill:drill===t)?'on':''}" data-t="${t}">${t==='Tudo'?'Tudo':escapeHtml(t)}</button>`).join('');
  chips.querySelectorAll('button').forEach(b=>b.onclick=()=>{ window.__ivDrill=b.dataset.t==='Tudo'?null:b.dataset.t; renderInvestProdutosChart(); });
  document.getElementById('ivc-tabs').style.display=drill?'none':'';
  if(drill){ ivDrillChart(container,drill); return; }
  const view=window.__ivView||'acc';
  document.querySelectorAll('#ivc-tabs button').forEach(b=>{ b.classList.toggle('on',b.dataset.v===view); b.onclick=()=>{ window.__ivView=b.dataset.v; renderInvestProdutosChart(); }; });
  const T=ivTimeline(), S=products.map(p=>ivSeries(p,T)), multi=products.length>1;
  const L=view==='acc'?T.N:Math.min(T.N,T.curIdx+13), cut=a=>a.slice(0,L), sum=(arrs)=>Array.from({length:L},(_,i)=>{ let t=null; arrs.forEach(a=>{ if(a[i]!=null) t=(t||0)+a[i]; }); return t; });
  const series=[]; let tipExtra;
  if(view==='acc'){
    const totR=sum(S.map(x=>cut(x.real))), totE=sum(S.map(x=>cut(x.est)));
    series.push({name:'Total',tipName:'Total (real)',color:'#1f8a5c',values:totR,area:true,dots:true});
    series.push({name:'Total estimado',tipName:'Total (estimativa)',color:'#1f8a5c',values:totE,dash:true,skipIf:0});
    if(multi) products.forEach((p,i)=>{ const c=colors[i%colors.length], k=series.length; series.push({name:escapeHtml(p.name),tipName:escapeHtml(p.name),color:c,values:cut(S[i].real),dots:true,width:2}); series.push({name:escapeHtml(p.name)+' (estim.)',tipName:escapeHtml(p.name)+' (estim.)',color:c,values:cut(S[i].est),dash:true,skipIf:k}); });
    const put=products.reduce((s,p)=>s+(Number(p.initialValue)||0)+p.contribs.reduce((a,c)=>a+(Number(c.amount)||0),0),0);
    tipExtra=i=>{ if(i>T.curIdx) return ''; const tv=totR[i]; return tv!=null?'':''; };
  } else {
    const totR=sum(S.map(x=>cut(x.inv))), totE=sum(S.map(x=>cut(x.estInv)));
    series.push({name:'Total investido',tipName:'Total (real)',color:'#1f8a5c',values:totR.map((v,i)=>i<=T.curIdx?v:null),area:true,dots:true});
    series.push({name:'Total estimado',tipName:'Total (estimativa)',color:'#1f8a5c',values:totE.map((v,i)=>i>T.curIdx?v:null),dash:true});
    if(multi) products.forEach((p,i)=>{ const c=colors[i%colors.length]; series.push({name:escapeHtml(p.name),tipName:escapeHtml(p.name),color:c,values:cut(S[i].inv).map((v,j)=>j<=T.curIdx?v:null),dots:true,width:2}); series.push({name:escapeHtml(p.name)+' (estim.)',tipName:escapeHtml(p.name)+' (estim.)',color:c,values:cut(S[i].estInv).map((v,j)=>j>T.curIdx?v:null),dash:true}); });
  }
  drawHoverChart(container,{ labels:cut(T.labels), tipTitle:i=> i===0?'Início · '+T.labels[i]:(i<=T.curIdx?'Ciclo de ':'')+T.labels[i]+(i>T.curIdx?' · estimativa':''),
    legend:[{name:'Real (registado)',color:'#1f8a5c'},{name:'Estimativa (tracejado)',color:'#7c8696'},...(multi?products.map((p,i)=>({name:escapeHtml(p.name),color:colors[i%colors.length]})):[])],
    series, connectGaps:false,
    note:`<p class="helptext" style="margin-top:6px;">${view==='acc'?'Valor acumulado de cada produto: parte do valor inicial, soma o que registas em cada ciclo e continua com a estimativa (valor mensal + taxa).':'Quanto investiste em cada ciclo (real) e quanto está estimado investir nos próximos meses.'}</p>` });
}

function renderInvSim(){
  const body=document.getElementById('inv-sim-body'); if(!body) return;
  const products=state.investmentProducts.filter(p=>p.type!=='Depósito a prazo');
  if(!products.length){ body.innerHTML='<div class="empty">Adiciona um produto para poderes simular.</div>'; return; }
  const S = window.__invSim = window.__invSim || { years:10, items:{} };
  products.forEach(p=>{ if(!S.items[p.id]) S.items[p.id]={ contrib:Number(p.monthlyContribution)||0, rate:Number(p.annualRate)||0 }; });
  Object.keys(S.items).forEach(k=>{ if(!products.some(p=>p.id===k)) delete S.items[k]; });
  body.innerHTML=`<div class="sim-fields">${products.map(p=>`<div class="sim-f" style="min-width:230px;"><span><b style="color:#0f1b2d;">${escapeHtml(p.name)}</b> · ${fmtMoney(p.currentValue)}</span><div style="display:flex; gap:8px;"><span class="set-pill"><input type="number" min="0" step="10" data-sc="${p.id}" value="${S.items[p.id].contrib}"><b>€/mês</b></span><span class="set-pill"><input type="number" min="0" step="0.1" data-sr="${p.id}" value="${S.items[p.id].rate}"><b>%</b></span></div></div>`).join('')}
      <label class="sim-f"><span>Durante</span><span class="set-pill"><input type="number" min="1" max="50" step="1" id="inv-sim-years" value="${S.years}"><b>anos</b></span></label>
      <button type="button" class="btn secondary" id="inv-sim-reset" style="height:42px;">Repor</button>
      <div class="sim-mini" id="inv-sim-res"></div></div>
    <div id="inv-sim-chart" style="margin-top:12px;"></div>`;
  const upd=()=>{
    const Y=Math.max(1,Math.min(50,S.years|0||10));
    const sim=products.map(p=>({...p, monthlyContribution:S.items[p.id].contrib, annualRate:S.items[p.id].rate}));
    const sch=ps=>{ const arr=Array.from({length:Y+1},()=>0); ps.forEach(p=>computeProductProjectionSchedule(p,Y).forEach(r=>{ arr[r.year]+=r.balance; })); return arr; };
    const cur=sch(products), sm=sch(sim), d=sm[Y]-cur[Y];
    const inv=(ps,i)=>ps.reduce((s,p)=>s+(Number(p.currentValue)||0)+(Number(p.monthlyContribution)||0)*12*i,0);
    document.getElementById('inv-sim-res').innerHTML=`<span>Com a simulação</span><b>${fmtMoney(sm[Y])}</b><em>Plano atual ${fmtMoney(cur[Y])} · ${d>=0?'+':'−'}${fmtMoney(Math.abs(d))}</em>`;
    drawHoverChart(document.getElementById('inv-sim-chart'), { labels: sm.map((_,i)=>i===0?'Hoje':'Ano '+i), tipTitle:i=> i===0?'Hoje':'Daqui a '+i+(i===1?' ano':' anos'),
      series:[ {name:'Simulação', color:'#1f8a5c', values:sm, area:true}, {name:'Plano atual', color:'#7c8696', values:cur, dash:true} ],
      tipExtra:i=>`<br><span style="color:#8fe0b9">Diferença: ${sm[i]-cur[i]>=0?'+':''}${fmtMoney(sm[i]-cur[i])}</span>` });
  };
  body.querySelectorAll('[data-sc]').forEach(i=>i.addEventListener('input',()=>{ S.items[i.dataset.sc].contrib=Math.max(0,parseFloat(i.value)||0); upd(); }));
  body.querySelectorAll('[data-sr]').forEach(i=>i.addEventListener('input',()=>{ S.items[i.dataset.sr].rate=Math.max(0,parseFloat(i.value)||0); upd(); }));
  body.querySelector('#inv-sim-years').addEventListener('input',e=>{ S.years=Math.max(1,Math.min(50,parseInt(e.target.value,10)||10)); upd(); });
  body.querySelector('#inv-sim-reset').addEventListener('click',()=>{ window.__invSim=null; renderInvSim(); });
  upd();
}
function renderInvHero(){
  const hero=document.getElementById('inv-hero'); if(!hero) return;
  const products=state.investmentProducts.filter(p=>p.type!=='Depósito a prazo'), bal=currentBalances();
  const real=(bal.afonso_investimento||0)+(bal.leonor_investimento||0);
  const now=products.reduce((s,p)=>s+(Number(p.currentValue)||0),0);
  const t5=products.reduce((s,p)=>s+computeProductProjection(p,5),0), t10=products.reduce((s,p)=>s+computeProductProjection(p,10),0);
  const tier={}; products.forEach(p=>{ const l=LIQUIDITY_INFO[p.type]||LIQUIDITY_INFO['Outro']; tier[l.tier]=(tier[l.tier]||0)+(Number(p.currentValue)||0); });
  const des=state.settings.desiredMonthlySavings||{};
  const dtxt=o=> des[o]!=null ? fmtMoney(des[o])+'/mês' : 'recorrência';
  const nowInv=products.filter(p=>!p.inSavings).reduce((s,p)=>s+(Number(p.currentValue)||0),0);
  const diff=nowInv-real;
  hero.innerHTML=`<div class="fu-hero" style="background:linear-gradient(135deg,rgba(31,138,92,.10),rgba(61,111,142,.10));">
    <div class="cr-chips" style="margin:0 0 12px;"><span class="cr-chip">${OWNER_LABEL.afonso} investe <b>${dtxt('afonso')}</b></span><span class="cr-chip">${OWNER_LABEL.leonor} investe <b>${dtxt('leonor')}</b></span>${products.length?(Math.abs(diff)>1?`<span class="cr-chip" title="Os dois valores são independentes">${fmtMoney(Math.abs(diff))} ${diff>0?'a mais':'a menos'} que a conta Investimentos do Painel (${fmtMoney(real)})</span>`:'<span class="cr-chip">✓ Bate certo com a conta Investimentos do Painel</span>'):''}</div>
    <div class="fu-top"><div><div class="cr-lbl">Valor atual dos produtos</div><div class="cr-big">${fmtMoney(now)}</div><div class="fu-sub">${products.length} ${products.length===1?'produto':'produtos'}</div></div>
      ${products.length?`<div class="fu-next"><div class="cr-lbl">Se nada mudar</div><b>${fmtMoney(t5)}</b><span>daqui a 5 anos · ${fmtMoney(t10)} a 10 anos</span></div>`:''}
      <div style="display:flex; gap:8px; flex-wrap:wrap;"><button type="button" class="btn secondary" id="inv-desired-btn">Poupar por mês</button><button type="button" class="btn" id="inv-add">Novo produto</button></div></div>
    ${now>0?`<div class="cr-bar"><i style="width:${Math.min(100,(tier[2]||0)/now*100)}%"></i></div><div class="cr-barl"><span>Curto prazo ${fmtMoney(tier[2]||0)}</span><span>Capital comprometido ${fmtMoney(tier[3]||0)}</span></div>`:''}

  </div>`;
  const tog=(id,btnId,before)=>{ const b=document.getElementById(btnId); if(b) b.addEventListener('click',()=>{ const c=document.getElementById(id); const show=c.style.display==='none'; c.style.display=show?'':'none'; if(show) c.scrollIntoView({behavior:'smooth',block:'start'}); }); };
  document.getElementById('inv-add').addEventListener('click',ivEditReset); tog('inv-form-card','inv-add'); tog('inv-desired-card','inv-desired-btn');
}
function ivCardAct(p){
  ivEnsure(p); const k=ivCycleKey(p.owner), c=p.contribs.find(x=>x.cycle===k && !x.viaT);
  if(p.type==='Depósito a prazo') return `<button type="button" class="btn secondary" data-ivval="${p.id}">Valor atual</button>`;
  return `<button type="button" class="btn secondary" data-ivreg="${p.id}">${c?(c.amount>0?'✓ '+fmtMoney(c.amount)+' neste ciclo':'✓ Não investi'):'Registar investimento'}</button>${(p.type==='Certificados de Aforro' && p.holdings.some(h=>h.ca)) ? '' : `<button type="button" class="btn secondary" data-ivval="${p.id}">Valor atual</button>`}`;
}
function ivPop(container,id,mode){
  const p=state.investmentProducts.find(x=>x.id===id), pop=container.querySelector(`[data-pop="${id}"]`); if(!p||!pop) return;
  if(pop.dataset.m===mode && pop.style.display!=='none'){ pop.style.display='none'; return; }
  pop.dataset.m=mode; pop.style.display='';
  const k=ivCycleKey(p.owner), c=p.contribs.find(x=>x.cycle===k && !x.viaT);
  pop.innerHTML = mode==='reg'
    ? `<div class="sim-fields" style="margin:0;"><label class="sim-f"><span>Quanto?</span><span class="set-pill"><input type="number" min="0" step="0.01" value="${c?c.amount:(p.monthlyContribution||0)}"><b>€</b></span></label>${ivSrcSelect(p)}<button type="button" class="btn">${c?'Atualizar':'Registar'}</button></div>`
    : `<span class="set-pill"><input type="number" min="0" step="0.01" value="${p.currentValue}"><b>€ hoje</b></span><button type="button" class="btn">Guardar</button>`;
  pop.querySelector('button').addEventListener('click',()=>{
    const v=Math.max(0,parseFloat(pop.querySelector('input').value)||0);
    if(mode==='reg'){ const sel=pop.querySelector('[data-src]'), src=sel?sel.value:'novo';
      if(c){ p.currentValue=(Number(p.currentValue)||0)-(Number(c.amount)||0)+v; c.amount=v; c.date=todayISO(); c.trId=ivSrcTransfer(p,src,v,todayISO(),c.trId)||undefined; }
      else { const trId=ivSrcTransfer(p,src,v,todayISO(),null); p.contribs.push({cycle:k,date:todayISO(),amount:v,trId:trId||undefined}); p.currentValue=(Number(p.currentValue)||0)+v; }
      ivSave('Investimento registado.'); }
    else { p.valueLog.push({date:todayISO(),value:v}); p.currentValue=v; ivSave('Valor atual registado.'); }
  });
}
function renderInvestProdutos(){
  const all = state.investmentProducts, isDP = p=>p.type==='Depósito a prazo';
  renderInvGroup(document.getElementById('invest-produtos'), [...all.filter(isDP), ...all.filter(p=>!isDP(p))], false);
  const o=document.getElementById('inv-dp'); if(o) o.innerHTML='';
}
function renderInvGroup(container, products, isDPg){
  if(!container) return;
  if(products.length === 0){
    container.innerHTML = (isDPg || state.investmentProducts.length) ? '' : '<div class="empty">Ainda não tens produtos. Carrega em "Novo produto".</div>';
    return;
  }
  const emo = t => ({'PPR':'','ETF':'','Certificados de Aforro':'','Ações':'','Criptomoedas':'₿'})[t] || '';
  const total = products.filter(p=>p.type!=='Depósito a prazo').reduce((s,p)=>s+(Number(p.currentValue)||0),0) || 1;
  const card = p => {
    const liq = LIQUIDITY_INFO[p.type] || LIQUIDITY_INFO['Outro'];
    const isCA = p.type==='Certificados de Aforro' && p.holdings.some(h=>h.ca);
    const dpc = p.type==='Depósito a prazo';
    return `<div class="iv-card${dpc?' iv-dp':''}">
      <div class="iv-top"><div class="iv-name">${emo(p.type)} ${escapeHtml(p.name)}</div><span><button class="icon-btn" data-edit-invest="${p.id}" title="Editar">✎</button><button class="icon-btn" data-del-invest="${p.id}" title="Remover">✕</button></span></div>
      <div class="fu-meta"><span class="tag">${p.type}</span> <span class="tag ${p.owner==='afonso'?'tag-afonso':'tag-leonor'}">${OWNER_LABEL[p.owner]}</span>${p.bank?` <span class="tag">${escapeHtml(p.bank)}</span>`:''}${p.type==='PPR'?' <span class="tag" style="background:#fdf1d6;color:#8a5a00;">Preso 5 anos</span>':''}</div>${p.type==='PPR'?pprLockNote(p):''}
      <div class="iv-val">${fmtMoney(ivAvailable(p))}${isCA?` <span class="ca-avg">taxa média ${caAvgRate(p)}%</span>`:''}</div>
      ${ivAllocated(p.id)>0.005?`<div class="fu-acc" style="margin:2px 0;">Valor total ${fmtMoney(p.currentValue)} · ${fmtMoney(ivAllocated(p.id))} alocados a despesas futuras</div>`:''}
      ${dpc?'<div class="fu-acc" style="margin:6px 0;">Não conta para o total dos investimentos</div>':`<div class="fu-bar"><i style="width:${((Number(p.currentValue)||0)/total*100).toFixed(1)}%; background:#3d6f8e;"></i></div>
      <div class="fu-acc" style="margin-top:4px;">${((Number(p.currentValue)||0)/total*100).toFixed(0)}% da carteira</div>`}
      <div class="iv-kv"><div><span>${isCA?'Taxa média':('Taxa'+(p.rates&&p.rates.length>1?' (hoje)':''))}</span><b>${isCA?caAvgRate(p):ivRateAt(p,todayISO())}%</b></div><div><span>Por mês</span><b>${fmtMoney(p.monthlyContribution||0)}</b></div><div><span>Em 5 anos</span><b style="color:#1f8a5c;">${fmtMoney(ivProj(p,5))}</b></div><div><span>Em 10 anos</span><b style="color:#1f8a5c;">${fmtMoney(ivProj(p,10))}</b></div></div>
      ${ivHList(p)}${isCA||p.type==='Depósito a prazo'?'':ivEntries(p)}${isCA?'':`<div class="iv-act">${ivCardAct(p)}</div><div class="iv-pop" data-pop="${p.id}" style="display:none;"></div>
      <div class="fu-acc" style="margin-top:10px;"><a href="${liq.link}" target="_blank" rel="noopener" style="color:var(--savings);">${liq.linkLabel}</a></div>`}
    </div>`;
  };
  container.innerHTML = `<div class="iv-grid">${products.map(card).join('')}</div>`;
  container.querySelectorAll('[data-hadd]').forEach(b=>b.addEventListener('click',()=>ivHForm(container,b.dataset.hadd,null)));
  container.querySelectorAll('[data-hedit]').forEach(b=>b.addEventListener('click',()=>ivHForm(container,b.closest('.iv-card').querySelector('[data-hadd]').dataset.hadd,b.dataset.hedit)));
  container.querySelectorAll('[data-hdel]').forEach(b=>b.addEventListener('click',()=>{ const p=state.investmentProducts.find(x=>x.id===b.closest('.iv-card').querySelector('[data-hadd]').dataset.hadd); p.holdings=p.holdings.filter(h=>h.id!==b.dataset.hdel); if(p.holdings.length){ p.currentValue=ivHSum(p); p.valueLog.push({date:todayISO(),value:p.currentValue}); } ivSave('Subdivisão removida.'); }));
  container.querySelectorAll('[data-redit]').forEach(b=>b.addEventListener('click',()=>{ const pid=b.closest('.iv-card').querySelector('[data-hadd]').dataset.hadd; dpForm(container,pid,b.dataset.redit); }));
  container.querySelectorAll('[data-rdel]').forEach(b=>b.addEventListener('click',()=>{ const p=state.investmentProducts.find(x=>x.id===b.closest('.iv-card').querySelector('[data-hadd]').dataset.hadd); const r=p.reforcos.find(x=>x.id===b.dataset.rdel); if(r){ if(r.trId) state.transfers=state.transfers.filter(x=>x.id!==r.trId); p.currentValue=Math.max(0,(Number(p.currentValue)||0)-(Number(r.amount)||0)); p.reforcos=p.reforcos.filter(x=>x!==r); p.valueLog.push({date:todayISO(),value:p.currentValue}); } ivSave('Reforço removido.'); }));
  container.querySelectorAll('[data-edit-invest]').forEach(b=>b.addEventListener('click',()=>ivStartEdit(b.dataset.editInvest)));
  container.querySelectorAll('[data-ivreg]').forEach(b=>b.addEventListener('click',()=>ivPop(container,b.dataset.ivreg,'reg')));
  container.querySelectorAll('[data-ivval]').forEach(b=>b.addEventListener('click',()=>ivPop(container,b.dataset.ivval,'val')));
  container.querySelectorAll('[data-del-invest]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      state.investmentProducts = state.investmentProducts.filter(p=>p.id !== btn.getAttribute('data-del-invest'));
      saveState(); renderAll(); showToast('Produto removido.');
    });
  });
}
function renderInvestimentos(){
  populateInvestQuemSelect();
  renderInvestSummary();
  state.investmentProducts.forEach(ivEnsure);
  renderInvNotice(); ivUpdateDot();
  renderInvestProdutos();
  try{ renderInvHero(); renderInvSim(); }catch(e){ console.error(e); }
  renderInvestProdutosChart();
  renderSimulador();
  document.getElementById('desired-savings-afonso').value = state.settings.desiredMonthlySavings.afonso ?? '';
  document.getElementById('desired-savings-leonor').value = state.settings.desiredMonthlySavings.leonor ?? '';
  renderGainLossHistory();
  renderGainLossChart();
}

function renderSimulador(){
  const initialBalance = parseFloat(document.getElementById('sim-inicial').value) || 0;
  const monthlyAmount = parseFloat(document.getElementById('sim-valor').value) || 0;
  const rate = parseFloat(document.getElementById('sim-taxa').value) || 0;
  const years = parseInt(document.getElementById('sim-anos').value, 10) || 1;
  const r = computeCompoundSavings(monthlyAmount, rate, years, initialBalance);
  let html = `
    
  `;
  if(r.schedule.length > 1){
    html += `<details class="cr-det"><summary>Ver ano a ano</summary><table style="margin-top:14px;"><thead><tr><th>Ano</th><th style="text-align:right;">Saldo acumulado</th></tr></thead><tbody>`;
    r.schedule.forEach(row=>{
      html += `<tr><td>Ano ${row.year}</td><td class="num">${fmtMoney(row.balance)}</td></tr>`;
    });
    html += '</tbody></table></details>';
  }
  document.getElementById('sim-resultado').innerHTML = html;
  document.getElementById('sim-mini').innerHTML = `<span>Valor final</span><b>${fmtMoney(r.finalBalance)}</b><em>Investes ${fmtMoney(r.totalContributed)} · Juros ${fmtMoney(r.totalInterest)}</em>`;
  const chartPoints = r.schedule.map(row => ({ label: `Ano ${row.year}`, value: row.balance }));
  const simVals=[initialBalance, ...r.schedule.map(row=>row.balance)];
  drawHoverChart(document.getElementById('sim-chart'), { labels: simVals.map((_,i)=> i===0?'Hoje':'Ano '+i), tipTitle:i=> i===0?'Hoje':'Daqui a '+i+(i===1?' ano':' anos'),
    series:[ {name:'Valor', color:'#1f8a5c', values:simVals, area:true}, {name:'Só o que investes (sem juros)', tipName:'Investido', color:'#7c8696', values:simVals.map((_,i)=>initialBalance+monthlyAmount*12*i), dash:true} ],
    tipExtra:i=>{ const j=simVals[i]-(initialBalance+monthlyAmount*12*i); return j>0.5?`<br><span style="color:#8fe0b9">Juros: ${fmtMoney(j)}</span>`:''; } });
}

function ownerSavingsTotal(bal, owner){ return (Number(bal[accKey(owner,'poupanca')])||0) + (Number(bal[accKey(owner,'investimento')])||0); }
function householdSavingsTotal(bal){ return OWNERS.reduce((s,o)=>s+ownerSavingsTotal(bal,o),0); }
// Para a comparação "real vs. projetado": a Leonor guarda uma parte relevante do património na
// conta à ordem, não só poupança/investimento — por isso, só para ela, a conta "real" inclui
// também a conta à ordem. Para o Afonso mantém-se igual a ownerSavingsTotal (poupança+investimento).
function ownerRealTotal(bal, owner){
  if(owner === 'leonor'){
    return (Number(bal[accKey('leonor','corrente')])||0) + (Number(bal[accKey('leonor','poupanca')])||0);
  }
  return ownerSavingsTotal(bal, owner);
}
function householdRealTotal(bal){ return OWNERS.reduce((s,o)=>s+ownerRealTotal(bal,o),0); }
function summaryBlock(start, end){
  const startTotal = householdSavingsTotal(start);
  const endTotal = householdSavingsTotal(end);
  const diff = endTotal - startTotal;
  const sign = diff >= 0 ? '+' : '';
  return `
    <div class="grid grid-2" style="gap:12px;">
      <div class="stat"><div class="lbl">Poupança + Investimentos atual (casal)</div><div class="val">${fmtMoney(startTotal)}</div></div>
      <div class="stat"><div class="lbl">Projetado (casal)</div><div class="val gold">${fmtMoney(endTotal)}</div></div>
    </div>
    <div class="stat" style="margin-top:12px;">
      <div class="lbl">Variação estimada</div>
      <div class="val ${diff>=0?'pos':'neg'}">${sign}${fmtMoney(diff)}</div>
      <div class="sub">1º mês com base no que já transferiste de verdade este mês; os seguintes com base na tua recorrência (ou no valor desejado, se tiveres definido um em Investimentos)</div>
    </div>`;
}

/* ======================= CRÉDITO HABITAÇÃO ======================= */
function computeCurrentMortgageDebt(){
  const m = state.mortgage;
  const principalInicial = Number(m.principalInicial)||0;
  const rateMonth = (Number(m.rate)||0)/100/12;
  const installment = Number(m.installment)||0;
  if(principalInicial <= 0 || installment <= 0 || !m.dataInicio) return principalInicial;
  const nowKey = monthKey(new Date());
  if(m.dataInicio >= nowKey) return principalInicial; // ainda não começaste a pagar

  const monthlyExtraBase = computeMortgageMonthlyExtra();
  const monthlyPoupanca = computeMortgageMonthlyPoupanca();
  const annualBonus = monthlyPoupanca * 12 * ((Number(m.pctAnnualBonus)||0)/100);

  let balance = principalInicial;
  enumerateMonths(m.dataInicio, nowKey).forEach(mk=>{
    if(balance <= 0.005) return;
    // Mês confirmado (visto) fica "estanque": usa a prestação e a taxa de quando foi confirmado.
    const snap = (m.monthSnap||{})[mk];
    const interest = balance * (snap ? (Number(snap.rate)||0)/100/12 : rateMonth);
    let capital = (snap ? Number(snap.installment)||installment : installment) - interest;
    if(capital <= 0) return; // prestação não chega para cobrir juros — não reduz mais
    // Só conta o extra que confirmaste (visto) — sem visto, conta só a prestação normal.
    let extra = Math.max(0, Number((m.extraPaid||{})[mk]) || 0);
    if(capital + extra > balance) extra = Math.max(0, balance - capital);
    balance = Math.max(0, balance - capital - extra);
  });
  return balance;
}
function isMortgageActiveNow(){
  const hasLoan = hasLoanCfg();
  if(!hasLoan) return false;
  return monthKey(new Date()) >= (state.mortgage.startMonth || '0000-00');
}
// A base mensal por pessoa é agora um valor editável diretamente nesta tab — já não depende
// de nenhuma recorrência de transferência (evita que a automação por trás fique "invisível").
function psOverride(owner){ const ps = (state.settings.projSavings||{})[owner]; return (ps && ps.normal != null) ? ps : null; }
function computeOwnerSavingsBase(owner, key){
  const ps = psOverride(owner);
  if(ps){
    const nrm = Number(ps.normal)||0;
    if(key && isDoubleSalaryMonth(key)) return ps.sub != null ? (Number(ps.sub)||0) : (owner === 'afonso' ? nrm*1.75 : 600);
    return nrm;
  }
  return Number(state.mortgage[owner === 'afonso' ? 'baseAfonso' : 'baseLeonor']) || 0;
}
// Modelo direto (não em cascata): Poupança + Produtos + Amortização somam sempre 100% do total.
// Com o Crédito Habitação desligado, a fatia da amortização desaparece e Poupança + Produtos
// ficam com os 100% (na mesma proporção que tinham).
function effPcts(){
  const p = state.mortgage.pctPoupanca||0, r = state.mortgage.pctProdutos||0, a = state.mortgage.pctAmortizacao||0;
  if(featOn('credito')) return { p, r, a };
  const t = p + r;
  return t > 0 ? { p: p/t*100, r: r/t*100, a: 0 } : { p: 100, r: 0, a: 0 };
}
function computeOwnerAllocation(owner, key){
  const base = computeOwnerSavingsBase(owner, key);
  const eff = effPcts();
  const pctPoupanca = eff.p, pctProdutos = eff.r, pctAmortizacao = eff.a;
  const poupanca = base * (pctPoupanca/100);
  const produtos = base * (pctProdutos/100);
  const amortizacao = base * (pctAmortizacao/100);
  return { base, poupanca, produtos, amortizacao };
}
function computeMortgageMonthlyExtraForOwner(owner){
  return computeOwnerAllocation(owner).amortizacao;
}
function computeMortgageMonthlyExtra(){
  return OWNERS.reduce((s,owner)=> s + computeMortgageMonthlyExtraForOwner(owner), 0);
}
function computeMortgageMonthlyPoupanca(){
  // Só a fatia "Poupança" (depois de aplicar % Poupança e % Investido/Amortização) —
  // não inclui "Produtos", que é dinheiro que já vai para os investimentos, não para a poupança.
  return OWNERS.reduce((s,owner)=> s + computeOwnerAllocation(owner).poupanca, 0);
}
function simulateMortgage(withExtra){
  const m = state.mortgage;
  const principal = computeCurrentMortgageDebt();
  const rateMonth = (Number(m.rate)||0)/100/12;
  const installment = Number(m.installment)||0;
  const monthlyExtra = withExtra ? computeMortgageMonthlyExtra() : 0;
  const monthlyPoupanca = computeMortgageMonthlyPoupanca();
  const annualBonus = withExtra ? (monthlyPoupanca * 12) * ((Number(m.pctAnnualBonus)||0)/100) : 0;
  const nowKey = monthKey(new Date());
  const lumpMode = withExtra && !!m.lumpAtPenaltyEnd && /^\d{4}-\d{2}$/.test(m.dataInicio||'');
  const penaltyEnd = lumpMode ? addMonths(m.dataInicio, 24) : null;
  let lumpCash = 0;

  const schedule = [];
  let balance = principal;
  let cumInterest = 0, cumCapital = 0, cumExtra = 0;
  let months = 0;
  const maxMonths = 720; // 60-year safety cap

  if(principal <= 0 || installment <= 0){
    return { schedule, months:0, totalInterest:0, payoffPossible:false };
  }

  while(balance > 0.01 && months < maxMonths){
    const interest = balance * rateMonth;
    let capital = installment - interest;
    if(capital <= 0){
      return { schedule, months, totalInterest: cumInterest, payoffPossible:false };
    }
    months++;
    const simMonthKey = addMonths(nowKey, months);
    const startMonth = m.startMonth || '0000-00';
    const extraActive = withExtra && simMonthKey >= startMonth;
    const isDecember = simMonthKey.slice(5,7) === '12';
    const isDoubleMonth = extraActive && isDoubleSalaryMonth(simMonthKey);
    let extra = extraActive ? (OWNERS.some(psOverride) ? OWNERS.reduce((t,o)=> t + computeOwnerAllocation(o, simMonthKey).amortizacao, 0) : monthlyExtra * (isDoubleMonth ? 2 : 1)) : 0;
    if(extraActive && isDecember) extra += annualBonus;
    let isLump = false;
    if(lumpMode){
      if(simMonthKey < penaltyEnd){ lumpCash += extra; extra = 0; }
      else if(lumpCash > 0){ extra += lumpCash; lumpCash = 0; isLump = true; }
    }
    if(capital + extra > balance) extra = Math.max(0, balance - capital);
    balance = Math.max(0, balance - capital - extra);
    cumInterest += interest;
    cumCapital += capital;
    cumExtra += extra;
    schedule.push({ month:months, balance, interest, capital, extra, cumInterest, cumCapital, cumExtra, isDecember, isDoubleMonth, isLump, bonusApplied: (withExtra && isDecember) ? annualBonus : 0 });
  }
  return { schedule, months, totalInterest: cumInterest, payoffPossible: balance <= 0.01 };
}

function renderCreditoLoan(){
  document.getElementById('cred-divida-inicial').value = state.mortgage.principalInicial || '';
  {
    document.getElementById('cred-data-inicio').value = /^\d{4}-\d{2}$/.test(state.mortgage.dataInicio || '')
      ? state.mortgage.dataInicio
      : monthKey(new Date());
  }
  document.getElementById('cred-divida-atual-calc').textContent = fmtMoney(computeCurrentMortgageDebt());
  document.getElementById('cred-valor-casa').value = state.mortgage.houseValue || '';
  document.getElementById('cred-taxa').value = state.mortgage.rate || '';
  document.getElementById('cred-prestacao').value = state.mortgage.installment || '';
  document.getElementById('cred-idade-afonso').value = state.mortgage.idadeAfonso || '';
  document.getElementById('cred-idade-leonor').value = state.mortgage.idadeLeonor || '';
  document.getElementById('cred-payer').value = state.mortgage.payer || 'afonso';
  document.getElementById('cred-amortizacao-readonly').textContent = fmtMoney(computeMortgageMonthlyExtra()) + '/mês';
  try{ const m=state.mortgage, v=document.getElementById('cred-loan-view'); const kv=(l,x)=>`<div class="cr-kv"><span>${l}</span><b>${x}</b></div>`;
    v.innerHTML = `<div class="cr-kvs">${kv('Dívida inicial',fmtMoney(m.principalInicial||0))}${kv('Início do crédito',/^\d{4}-\d{2}$/.test(m.dataInicio||'')?monthLabel(m.dataInicio):'—')}${kv('Taxa de juro',m.rate?String(m.rate).replace('.',',')+'%':'—')}${kv('Prestação mensal',fmtMoney(m.installment||0))}${kv('Valor da casa',m.houseValue?fmtMoney(m.houseValue):'—')}${kv('Idades',(m.idadeAfonso||'—')+' · '+(m.idadeLeonor||'—'))}${kv('Quem paga o extra',m.payer==='leonor'?OWNER_LABEL.leonor:OWNER_LABEL.afonso)}${kv('Dívida atual',fmtMoney(computeCurrentMortgageDebt()))}</div>`; }catch(e){}
  document.getElementById('cred-base-afonso').value = state.mortgage.baseAfonso || '';
  document.getElementById('cred-base-leonor').value = state.mortgage.baseLeonor || '';
  updatePctSliderUI();
  document.getElementById('cred-reforco-pct').value = state.mortgage.pctAnnualBonus || '';
  document.getElementById('cred-inicio-extra').value = state.mortgage.startMonth || '';
  try{ syncStartSelects(); updateReforcoRes(); }catch(e){}
  renderCreditoAllocationBreakdown();
}
function renderCreditoAllocationBreakdown(){
  const container = document.getElementById('cred-allocation-breakdown');
  try{ renderProdSplit(); }catch(e){}
  if((state.mortgage.principalInicial||0) <= 0){ container.innerHTML = ''; return; }
  const totals = OWNERS.reduce((s,owner)=>{
    const a = computeOwnerAllocation(owner);
    s.base += a.base; s.poupanca += a.poupanca; s.produtos += a.produtos; s.amortizacao += a.amortizacao;
    return s;
  }, { base:0, poupanca:0, produtos:0, amortizacao:0 });
  const pc = (v)=> totals.base>0 ? (v/totals.base*100) : 0;
  const dot = (c)=>`<span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${c}; margin-right:6px;"></span>`;
  const active = isMortgageActiveNow();
  const pill = featOn('credito') ? `<span style="display:inline-block; padding:4px 12px; border-radius:999px; font-size:12px; background:${active?'rgba(58,167,109,.15)':'rgba(224,160,48,.18)'};">${active ? '✓ A ser aplicada desde ' + monthLabel(state.mortgage.startMonth || '0000-00') : 'Ainda não aplicada · começa em ' + monthLabel(state.mortgage.startMonth || '0000-00')}</span>` : '';
  let html = `
    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin:6px 0 10px;">
      <span style="font-size:28px; font-weight:700;" class="money-blur">${fmtMoney(totals.base)}</span><span class="micro">por mês, casal</span>${pill}</div>
      <div class="micro" style="margin:-4px 0 10px;">Vem da caixa "Poupança mensal considerada". Em junho e novembro (subsídio) são <b class="money-blur">${fmtMoney(OWNERS.reduce((t,o)=>t+computeOwnerAllocation(o,monthKey(new Date()).slice(0,4)+'-06').base,0))}</b>, divididos pelas mesmas percentagens.</div>
`;
  const ow = OWNERS.map(o=>({ o, a: computeOwnerAllocation(o) })).filter(x=>x.a.base>0);
  const card = (label, color, key, total) => {
    const parts = ow.map(x=>({ name: OWNER_LABEL[x.o], v: x.a[key], col: x.o==='afonso' ? 'var(--afonso)' : 'var(--leonor)' }));
    const sum = parts.reduce((t,x)=>t+x.v,0) || 1;
    return `<div style="flex:1 1 200px; padding:14px 16px; border:1px solid rgba(128,128,128,.25); border-top:4px solid ${color}; border-radius:12px; background:rgba(128,128,128,.05);">
      <div style="font-size:12px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--text-dim);">${label}</div>
      <div style="font-size:26px; font-weight:700; margin:4px 0 10px;" class="money-blur">${fmtMoney(total)}</div>
      <div style="display:flex; height:8px; border-radius:4px; overflow:hidden; gap:2px;">${parts.map(x=>`<div style="width:${(x.v/sum*100).toFixed(1)}%; background:${x.col};"></div>`).join('')}</div>
      <div style="display:flex; justify-content:space-between; gap:8px; font-size:12px; margin-top:6px; color:var(--text-muted);">${parts.map(x=>`<span>${x.name} <strong class="money-blur" style="color:var(--text);">${fmtMoney(x.v)}</strong></span>`).join('')}</div></div>`;
  };
  html += `<div style="display:flex; gap:12px; flex-wrap:wrap;">${card('Poupança','var(--income)','poupanca',totals.poupanca)}${card('Produtos','var(--invest)','produtos',totals.produtos)}${featOn('credito') ? card('Amortização do crédito','var(--expense)','amortizacao',totals.amortizacao) : ''}</div>`;
  container.innerHTML = html;
}



function renderCreditoDecemberBoost(){
  const container = document.getElementById('cred-december-boost');
  const monthlyPoupanca = computeMortgageMonthlyPoupanca();
  const accumulated = monthlyPoupanca * 12;
  const pct = state.mortgage.pctAnnualBonus || 0;
  const bonus = accumulated * (pct/100);
  const remaining = accumulated - bonus;

  if(accumulated <= 0){
    container.innerHTML = '<div class="empty">Ainda não há poupança prevista para calcular isto — confirma o Painel de cada pessoa.</div>';
    return;
  }

  container.innerHTML = `
    <div class="cr-flow">
      <div class="cr-fl"><div class="cr-lbl">Poupança no ano</div><div class="cr-fv">${fmtMoney(accumulated)}</div></div>
      <div class="cr-fa">para</div>
      <div class="cr-fl hl"><div class="cr-lbl">Vai para o crédito · ${pct}%</div><div class="cr-fv" style="color:#1f8a5c;">${fmtMoney(bonus)}</div></div>
      <div class="cr-fa">+</div>
      <div class="cr-fl"><div class="cr-lbl">Fica na poupança</div><div class="cr-fv">${fmtMoney(remaining)}</div></div>
    </div>
    <p class="helptext" style="margin-top:10px;">De onde vem: fatia "Poupança" mensal de cada um — ${OWNER_LABEL.afonso} ${fmtMoney(computeOwnerAllocation('afonso').poupanca)} + ${OWNER_LABEL.leonor} ${fmtMoney(computeOwnerAllocation('leonor').poupanca)} = ${fmtMoney(monthlyPoupanca)}/mês × 12 meses = ${fmtMoney(accumulated)}; ${pct}% disso vai para o crédito em Dezembro.</p>
    <p class="helptext" style="margin-top:10px;">Com base em ${fmtMoney(monthlyPoupanca)}/mês — só a fatia "Poupança" de cada um (${OWNER_LABEL.afonso} + ${OWNER_LABEL.leonor}), sem contar com "Produtos" — e ${pct}% aplicado uma vez por ano.</p>
  `;
}

function simulatePenaltyOptions(){
  const m = state.mortgage;
  const nowKey = monthKey(new Date());
  if(!/^\d{4}-\d{2}$/.test(m.dataInicio||'')) return { error:'Preenche o início do crédito (mês) nos dados do empréstimo.' };
  const endKey = addMonths(m.dataInicio, 24);
  const [ny, nm] = nowKey.split('-').map(Number), [ey, em] = endKey.split('-').map(Number);
  const N = (ey-ny)*12 + (em-nm);
  if(N <= 0) return { error:'Já passaram os 2 anos desde o início do crédito, por isso a multa é só a mais baixa e não há nada a esperar.' };
  if(N < 2) return { error:'Falta menos de 2 meses para acabar a multa mais alta — esperar é quase sempre o melhor.' };
  const startKey = m.dataInicio;
  const [sy, sm] = startKey.split('-').map(Number);
  const S = Math.max(1, (sy-ny)*12 + (sm-nm));
  if(S >= N) return { error:'O início da amortização é depois do fim da multa alta — não há nada a comparar.' };
  const feeHigh = (m.penaltyHigh ?? 2)/100, feeLow = (m.penaltyLow ?? 0.5)/100, waitRate = (m.penaltyWaitRate ?? 0)/100/12;
  const budget = Number(m.penaltyExtra) > 0 ? Number(m.penaltyExtra) : computeMortgageMonthlyExtra();
  const debt0 = computeCurrentMortgageDebt(), inst = Number(m.installment)||0, i = (Number(m.rate)||0)/100/12;
  if(debt0 <= 0 || inst <= 0) return { error:'Preenche os dados do empréstimo acima.' };
  if(budget <= 0) return { error:'Define um valor mensal a amortizar (aqui em baixo, ou na tab Projeções).' };
  const run = (wait)=>{
    let bal = debt0, cash = 0, fees = 0, interest = 0, amort = 0, lump = 0;
    for(let k=1; k<=N; k++){
      const it = bal*i; interest += it;
      bal = Math.max(0, bal - Math.max(0, inst - it));
      cash = cash*(1+waitRate);
      if(k < S) continue;
      if(wait){
        if(k < N) cash += budget;
        else { const tot = cash + budget; const a = tot/(1+feeLow); fees += tot - a; amort += a; bal = Math.max(0, bal - a); cash = 0; lump = tot; }
      } else {
        const f = k < N ? feeHigh : feeLow; const a = budget/(1+f);
        fees += budget - a; amort += a; bal = Math.max(0, bal - a);
      }
    }
    return { bal, fees, interest, amort, cash, lump };
  };
  return { N, S, startKey, endKey, budget, now: run(false), wait: run(true) };
}
function renderCreditoPenalty(){
  const box = document.getElementById('cred-penalty');
  if(!box) return;
  const m = state.mortgage;
  const r = simulatePenaltyOptions();
  const inp = (id, val, step, lbl) => `<div class="field"><label>${lbl}</label><input type="number" id="${id}" value="${val}" step="${step}" min="0"></div>`;
  let res;
  if(r.error){
    res = `<div class="empty">${r.error}</div>`;
  } else {
    const diff = r.wait.bal - r.now.bal; // >0 => pagar já deixa menos dívida
    const best = Math.abs(diff) < 1 ? 'igual' : (diff > 0 ? 'now' : 'wait');
    const verdict = best==='igual' ? 'Praticamente igual nas duas opções.' :
      best==='now' ? `Compensa <strong>pagar já todos os meses</strong>: ficas com menos ${fmtMoney(Math.abs(diff))} de dívida.` :
      `Compensa <strong>esperar</strong>: ficas com menos ${fmtMoney(Math.abs(diff))} de dívida.`;
    const extra0 = r.budget*(r.N-r.S+1), rend = r.wait.lump - extra0;
    res = `
      <div class="cr-ab">
        <div class="cr-abc ${best==='now'?'win':''}"><div class="cr-abt">A · Pagar já, todos os meses${best==='now'?' <span class="cr-badge">compensa</span>':''}</div><div class="cr-abv">${fmtMoney(r.now.bal)}</div><div class="cr-abs">dívida em ${monthLabel(r.endKey)}</div><div class="cr-abs">multas pagas ${fmtMoney(r.now.fees)} · juros ${fmtMoney(r.now.interest)}</div></div>
        <div class="cr-abvs">vs</div>
        <div class="cr-abc ${best==='wait'?'win':''}"><div class="cr-abt">B · Juntar e pagar de uma vez${best==='wait'?' <span class="cr-badge">compensa</span>':''}</div><div class="cr-abv">${fmtMoney(r.wait.bal)}</div><div class="cr-abs">dívida em ${monthLabel(r.endKey)}</div><div class="cr-abs">multa paga ${fmtMoney(r.wait.fees)} · juros ${fmtMoney(r.wait.interest)}</div><div class="cr-abl">Pagas de uma vez em ${monthLabel(r.endKey)}: <b>${fmtMoney(r.wait.lump)}</b><br><span>${fmtMoney(r.wait.lump/(1+((state.mortgage.penaltyLow??0.5)/100)))} abatem à dívida + ${fmtMoney(r.wait.lump - r.wait.lump/(1+((state.mortgage.penaltyLow??0.5)/100)))} de multa (${String(state.mortgage.penaltyLow??0.5).replace('.',',')}%)</span></div></div>
      </div>
      <div class="cr-verdict">${verdict}</div>
      <div class="cr-chips" style="margin-top:12px;"><span class="cr-chip">Em B juntas <b>${fmtMoney(r.wait.lump)}</b> (${fmtMoney(extra0)} + ${fmtMoney(rend)} de rendimento)</span><span class="cr-chip"><b>${r.N-r.S+1} meses</b> de ${fmtMoney(r.budget)}, de ${monthLabel(r.startKey)} a ${monthLabel(r.endKey)}</span></div>`;
  }
  box.innerHTML = `
    <p class="helptext" style="margin-top:-6px;">Nos primeiros 2 anos do crédito há multa sobre o valor amortizado extra. Compara pagar todos os meses (com multa alta) contra juntar o dinheiro e pagar tudo quando a multa baixar.</p>
    ${res}
    <details class="cr-det"${box.querySelector('details[open]')?' open':''}><summary>Ajustar valores</summary>
    <div class="form-row" style="margin-top:12px;">
      ${inp('cred-pen-high', m.penaltyHigh ?? 2, 0.01, 'Multa até aos 2 anos (%)')}
      ${inp('cred-pen-low', m.penaltyLow ?? 0.5, 0.01, 'Multa depois (%)')}
      ${inp('cred-pen-wait', m.penaltyWaitRate ?? 0, 0.01, 'Rendimento do dinheiro parado (% ao ano)')}
      ${inp('cred-pen-extra', m.penaltyExtra || '', 1, 'Valor mensal (€, vazio = plano)')}
    </div></details>`;
  [['cred-pen-high','penaltyHigh'],['cred-pen-low','penaltyLow'],['cred-pen-wait','penaltyWaitRate'],['cred-pen-extra','penaltyExtra']].forEach(([id,key])=>{
    box.querySelector('#'+id).addEventListener('change', e=>{
      state.mortgage[key] = e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)||0);
      saveState(); renderCreditoPenalty();
    });
  });
}


function crV2(semExtra, comExtra){
  const hero=document.getElementById('cred-hero'), cmp=document.getElementById('cred-compare'), ch=document.getElementById('cred-chart2');
  if(!hero) return;
  const m=state.mortgage;
  if(!(m.principalInicial>0 && m.installment>0)){ hero.innerHTML='<div class="cr-hero"><div class="cr-lbl">Crédito habitação</div><div style="margin-top:8px;">Preenche os <b>dados do empréstimo</b> (no fim da página) para veres aqui o resumo.</div></div>'; cmp.innerHTML=''; ch.innerHTML=''; return; }
  const nowK=monthKey(new Date()), debt=computeCurrentMortgageDebt();
  const paid=Math.max(0,m.principalInicial-debt), pct=Math.min(100,paid/m.principalInicial*100);
  const okC=comExtra.payoffPossible, okS=semExtra.payoffPossible;
  const endC=okC?monthLabel(addMonths(nowK,comExtra.months)):'—', endS=okS?monthLabel(addMonths(nowK,semExtra.months)):'—';
  const mExtra=computeMortgageMonthlyExtra(), bonus=computeMortgageMonthlyPoupanca()*12*((Number(m.pctAnnualBonus)||0)/100);
  const started=!m.startMonth||nowK>=m.startMonth;
  const f1=n=>fmtMoney(n);
  hero.innerHTML=`<div class="cr-hero">
    <div class="cr-top"><div><div class="cr-lbl">Dívida atual</div><div class="cr-big">${f1(debt)}</div></div>
    <div class="cr-end"><div class="cr-lbl">Acabas de pagar em</div><b>${endC}</b><span style="font-size:12px;color:var(--text-dim);">${okS?'sem plano: '+endS:''}</span></div></div>
    <div class="cr-bar"><i style="width:${pct}%"></i></div>
    <div class="cr-barl"><span>Já pago ${f1(paid)} (${pct.toFixed(1).replace('.',',')}%)</span><span>Crédito ${f1(m.principalInicial)}</span></div>
    <div class="cr-chips">
      <span class="cr-chip">Prestação <b>${f1(m.installment)}</b></span>
      ${m.rate?`<span class="cr-chip">Juro <b>${String(m.rate).replace('.',',')}%</b></span>`:''}
      ${mExtra>0?`<span class="cr-chip">Extra por mês <b>${f1(mExtra)}</b> · ${started?'em vigor':'começa '+monthLabel(m.startMonth)}</span><span class="cr-chip">Jun e Nov <b>${f1(mExtra*2)}</b></span>`:''}
      ${bonus>0?`<span class="cr-chip">Dezembro <b>+${f1(bonus)}</b></span>`:''}
    </div></div>`;
  if(!(okC&&okS)){ cmp.innerHTML=''; }
  else{
    const yr=n=>{const y=Math.floor(n/12),r=n%12;return y+' anos'+(r?' e '+r+' meses':'');};
    const dM=semExtra.months-comExtra.months, dI=semExtra.totalInterest-comExtra.totalInterest;
    const ages=(sim)=>(m.idadeAfonso>0?`<div class="cr-row"><span class="tag-afonso">Idade do Afonso</span><b>${Math.floor(m.idadeAfonso+sim.months/12)} anos</b></div>`:'')+(m.idadeLeonor>0?`<div class="cr-row"><span class="tag-leonor">Idade da Leonor</span><b>${Math.floor(m.idadeLeonor+sim.months/12)} anos</b></div>`:'');
    const col=(cls,t,sim,end)=>`<div class="cr-col ${cls}"><h4>${t}</h4><div class="cr-row"><span>Liquidado em</span><b>${end}</b></div><div class="cr-row"><span>Duração</span><b>${yr(sim.months)}</b></div><div class="cr-row"><span>Juros pagos</span><b>${f1(sim.totalInterest)}</b></div>${ages(sim)}</div>`;
    cmp.innerHTML=`<div class="cr-cmp">${col('sem','Sem amortização extra',semExtra,endS)}${col('com','Com o teu plano',comExtra,endC)}
      <div class="cr-win"><span>Poupas <b>${f1(dI)}</b> em juros</span><span>e ganhas <b>${yr(dM)}</b></span></div></div>`;
  }
  // gráfico
  if(!(okC||okS)){ ch.innerHTML='<div class="empty">Sem dados para o gráfico.</div>'; }
  else{
    const {W,H,pL,pR,pT,pB,fs:fsz}=hcDims(ch);
    const N=Math.max(okS?semExtra.months:0,okC?comExtra.months:0);
    const ser=sim=>{const a=[debt];for(let i=0;i<N;i++){a.push(i<sim.schedule.length?sim.schedule[i].balance:0);}return a;};
    const sS=okS?ser(semExtra):null, sC=okC?ser(comExtra):null;
    const maxV=debt*1.02, x=i=>pL+(W-pL-pR)*i/N, y=v=>pT+(H-pT-pB)*(1-v/maxV);
    const path=a=>a.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ');
    let grid='';
    for(let g=0;g<=4;g++){const v=maxV*g/4;grid+=`<line x1="${pL}" x2="${W-pR}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(128,128,128,.2)"/><text x="${pL-8}" y="${y(v)+4}" text-anchor="end" font-size="${fsz}" fill="#7c8696">${Math.round(v/1000)}k</text>`;}
    const step=N>240?60:N>120?36:24; let xl='';
    for(let i=0;i<=N;i+=step) xl+=`<text x="${x(i)}" y="${H-10}" text-anchor="middle" font-size="${fsz}" fill="#7c8696">${monthLabel(addMonths(nowK,i)).split(' ')[1]||''}</text>`;
    let plan='';
    if(m.startMonth&&m.startMonth>nowK){const mi=monthsBetweenKeys(nowK,m.startMonth);if(mi>0&&mi<N)plan=`<line x1="${x(mi)}" x2="${x(mi)}" y1="${pT}" y2="${H-pB}" stroke="#1f8a5c" stroke-dasharray="4 4"/><text x="${x(mi)+6}" y="${H-pB-8}" font-size="${fsz}" fill="#1f8a5c">plano começa · ${monthLabel(m.startMonth)}</text>`;}
    const dots=(sim,a,col,lab)=>sim.payoffPossible?`<circle cx="${x(sim.months)}" cy="${y(0)}" r="6" fill="${col}"/>`:'';
    ch.innerHTML=`<div style="position:relative;"><svg id="cr-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;touch-action:pan-y;">
      ${grid}${xl}${plan}
      ${sC?`<path d="${path(sC)} L ${x(N)} ${y(0)} L ${x(0)} ${y(0)} Z" fill="rgba(31,138,92,.14)"/>`:''}
      ${sS?`<path d="${path(sS)}" fill="none" stroke="#b04a3e" stroke-width="2.5"/>`:''}
      ${sC?`<path d="${path(sC)}" fill="none" stroke="#1f8a5c" stroke-width="3"/>`:''}
      ${okS?dots(semExtra,sS,'#b04a3e'):''}${okC?dots(comExtra,sC,'#1f8a5c'):''}
      <line id="cr-cur" y1="${pT}" y2="${H-pB}" stroke="#0f1b2d" stroke-opacity=".5" style="display:none"/>
      <circle id="cr-d1" r="5" fill="#b04a3e" style="display:none"/><circle id="cr-d2" r="5" fill="#1f8a5c" style="display:none"/>
    </svg><div class="cr-tip" id="cr-tip"></div></div>
    <div class="chart-legend"><div class="item"><span class="dot" style="background:#b04a3e"></span>Sem amortização extra</div><div class="item"><span class="dot" style="background:#1f8a5c"></span>Com o teu plano</div></div>`;
    const svg=ch.querySelector('#cr-svg'),cur=svg.querySelector('#cr-cur'),d1=svg.querySelector('#cr-d1'),d2=svg.querySelector('#cr-d2'),tip=ch.querySelector('#cr-tip');
    const mv=ev=>{const r=svg.getBoundingClientRect();let i=Math.round(((ev.clientX-r.left)/r.width*W-pL)/(W-pL-pR)*N);i=Math.max(0,Math.min(N,i));
      cur.setAttribute('x1',x(i));cur.setAttribute('x2',x(i));cur.style.display='';
      let t=`<b>${monthLabel(addMonths(nowK,i))}</b>`;
      if(sS){d1.setAttribute('cx',x(i));d1.setAttribute('cy',y(sS[i]));d1.style.display='';t+=`<br><span style="color:#f3a79e">Sem plano: ${fmtMoney(sS[i])}</span>`;}
      if(sC){d2.setAttribute('cx',x(i));d2.setAttribute('cy',y(sC[i]));d2.style.display='';t+=`<br><span style="color:#8fe0b9">Com plano: ${fmtMoney(sC[i])}</span>`;}
      tip.innerHTML=t;tip.style.display='block';
      const px=(x(i)/W)*r.width;tip.style.left=Math.max(70,Math.min(r.width-70,px))+'px';tip.style.top=(((sC?y(sC[i]):y(sS[i]))/H)*r.height)+'px';};
    svg.addEventListener('pointermove',mv);svg.addEventListener('pointerdown',mv);
    svg.addEventListener('pointerleave',()=>{cur.style.display=d1.style.display=d2.style.display='none';tip.style.display='none';});
  }
  // A/B: destacar vencedor
  try{const r=simulatePenaltyOptions();if(!r.error){const st=document.querySelectorAll('#cred-penalty .grid.grid-2')[0];if(st){const d=r.wait.bal-r.now.bal;const kids=st.querySelectorAll('.stat');if(Math.abs(d)>=1)kids[d>0?0:1].classList.add('cr-ab-win');}}}catch(e){}
}
function monthsBetweenKeys(a,b){const [ya,ma]=a.split('-').map(Number),[yb,mb]=b.split('-').map(Number);return (yb-ya)*12+(mb-ma);}

function renderExtraConfirm(){
  const box=document.getElementById('cred-extra-confirm'); if(!box) return;
  const m=state.mortgage; m.extraPaid = m.extraPaid || {};
  const nowK=monthKey(new Date());
  const st = m.startMonth && /^\d{4}-\d{2}$/.test(m.startMonth) ? m.startMonth : null;
  const from = st && m.dataInicio && st < m.dataInicio ? m.dataInicio : st;
  if(!(m.principalInicial>0) || !from){ box.innerHTML='<div class="empty">Define o início da amortização extra em Projeções ("Como dividir esse dinheiro").</div>'; return; }
  if(from > nowK){ box.innerHTML=`<div class="empty">A amortização extra só começa em ${monthLabel(from)} — a partir daí podes confirmar aqui cada mês.</div>`; return; }
  const base=computeMortgageMonthlyExtra(), bonus=computeMortgageMonthlyPoupanca()*12*((Number(m.pctAnnualBonus)||0)/100);
  const planned=mk=> base*(isDoubleSalaryMonth(mk)?2:1) + (mk.slice(5,7)==='12'?bonus:0);
  const keys=enumerateMonths(from, nowK);
  let paid=0, n=0; window.__unl = window.__unl || new Set();
  const rows=keys.map(mk=>{ const v=m.extraPaid[mk]; const on=v!=null; if(on){paid+=Number(v)||0;n++;}
    return `<div class="cr-xr ${on?'on':''}"><label class="cr-xc"><input type="checkbox" data-mk="${mk}" ${on?'checked':''}><span>${monthLabel(mk)}${isDoubleSalaryMonth(mk)?' <span class="tag">Subsídio</span>':''}${mk.slice(5,7)==='12'?' <span class="tag">Dezembro</span>':''}</span></label><span class="cr-xp">plano ${fmtMoney(planned(mk))}</span><span class="set-pill cr-xi" style="${on&&!window.__unl.has(mk)?'opacity:.75;':(on?'':'opacity:.4;')}"><input type="number" min="0" step="10" data-mv="${mk}" value="${on?Number(v):''}" placeholder="${Math.round(planned(mk))}" ${on&&!window.__unl.has(mk)?'disabled':(on?'':'disabled')}><b>€</b></span>${on&&!window.__unl.has(mk)?`<button type="button" class="cr-ul" data-ul="${mk}" title="Desbloquear para editar o valor">Desbloquear</button>`:''}</div>`; }).join('');
  box.innerHTML=`<div class="cr-chips" style="margin:0 0 10px;"><span class="cr-chip">Confirmado <b>${fmtMoney(paid)}</b> · ${n} de ${keys.length} meses</span></div>${rows}`;
  box.querySelectorAll('input[data-mk]').forEach(c=>c.addEventListener('change',()=>{ const mk=c.dataset.mk; m.monthSnap=m.monthSnap||{}; if(c.checked){ m.extraPaid[mk]=Math.round(planned(mk)*100)/100; m.monthSnap[mk]={installment:Number(m.installment)||0, rate:Number(m.rate)||0}; } else { delete m.extraPaid[mk]; delete m.monthSnap[mk]; window.__unl && window.__unl.delete(mk); } saveState(); renderAll(); }));
  box.querySelectorAll('button[data-ul]').forEach(b=>b.addEventListener('click',()=>{ window.__unl=window.__unl||new Set(); window.__unl.add(b.dataset.ul); renderExtraConfirm(); }));
  box.querySelectorAll('input[data-mv]').forEach(i=>i.addEventListener('change',()=>{ m.extraPaid[i.dataset.mv]=Math.max(0,parseFloat(i.value)||0); window.__unl && window.__unl.delete(i.dataset.mv); saveState(); renderAll(); }));
}

function enhanceSteppers(){
  return; // botões − / + removidos dos campos numéricos
  document.querySelectorAll('.set-pill').forEach(pill=>{
    if(pill.dataset.stp) return; const inp=pill.querySelector('input[type=number]'); if(!inp) return; pill.dataset.stp='1';
    const mk=(t,dir)=>{ const b=document.createElement('button'); b.type='button'; b.className='stp-b'; b.textContent=t; b.setAttribute('aria-label',dir>0?'Aumentar':'Diminuir');
      b.addEventListener('click',()=>{ if(inp.disabled) return; const st=parseFloat(inp.step)||1, mn=inp.min!==''?parseFloat(inp.min):-Infinity, mx=inp.max!==''?parseFloat(inp.max):Infinity; let v=(parseFloat(inp.value)||0)+dir*st; v=Math.round(v*100)/100; v=Math.max(mn,Math.min(mx,v)); inp.value=v; inp.dispatchEvent(new Event('input',{bubbles:true})); inp.dispatchEvent(new Event('change',{bubbles:true})); });
      return b; };
    pill.insertBefore(mk('−',-1), pill.firstChild); pill.appendChild(mk('+',1));
  });
}
new MutationObserver(()=>{ clearTimeout(window.__stpT); window.__stpT=setTimeout(enhanceSteppers,30); }).observe(document.body,{childList:true,subtree:true});
document.addEventListener('DOMContentLoaded',enhanceSteppers); enhanceSteppers();
function renderCredito(){
  renderCreditoLoan();
  renderCreditoPenalty();
  renderCreditoDecemberBoost();

  const semExtra = simulateMortgage(false);
  const comExtra = simulateMortgage(true);

  const summarize = (sim, container) => {
    if(state.mortgage.principalInicial <= 0 || state.mortgage.installment <= 0){
      document.getElementById(container).innerHTML = '<div class="empty">Preenche os dados do empréstimo acima.</div>';
      return;
    }
    if(!sim.payoffPossible){
      document.getElementById(container).innerHTML = '<div class="empty">Com estes valores, a prestação não chega para cobrir os juros — o empréstimo nunca seria liquidado.</div>';
      return;
    }
    const years = Math.floor(sim.months/12), monthsRem = sim.months%12;
    let ageLines = '';
    if(state.mortgage.idadeAfonso > 0) ageLines += `<div class="stat" style="margin-top:12px;"><div class="lbl tag-afonso">Idade do Afonso no fim</div><div class="val">${Math.floor(state.mortgage.idadeAfonso + sim.months/12)} anos</div></div>`;
    if(state.mortgage.idadeLeonor > 0) ageLines += `<div class="stat" style="margin-top:12px;"><div class="lbl tag-leonor">Idade da Leonor no fim</div><div class="val">${Math.floor(state.mortgage.idadeLeonor + sim.months/12)} anos</div></div>`;
    document.getElementById(container).innerHTML = `
      <div class="stat"><div class="lbl">Tempo até liquidar</div><div class="val">${years} anos${monthsRem>0?` e ${monthsRem} meses`:''}</div></div>
      <div class="stat" style="margin-top:12px;"><div class="lbl">Total de juros pagos</div><div class="val neg">${fmtMoney(sim.totalInterest)}</div></div>
      ${ageLines}
    `;
  };
  summarize(semExtra, 'cred-summary-sem');
  summarize(comExtra, 'cred-summary-com');

  (function(){
    const box = document.getElementById('cred-extra-kpis'); if(!box) return;
    const mExtra = computeMortgageMonthlyExtra();
    const bonus = computeMortgageMonthlyPoupanca() * 12 * ((Number(state.mortgage.pctAnnualBonus)||0)/100);
    if(!(mExtra > 0) && !(bonus > 0)){ box.innerHTML = '<div class="kpi" style="grid-column:1/-1;"><div class="k-lbl">Amortização extra</div><div class="k-sub">Ainda não há amortização extra definida (tab Projeções, "Como dividir esse dinheiro").</div></div>'; return; }
    const st = state.mortgage.startMonth;
    const started = !st || monthKey(new Date()) >= st;
    box.innerHTML = `
      <div class="kpi"><div class="k-lbl">Pagas a mais por mês</div><div class="k-val">${fmtMoney(mExtra)}</div><div class="k-sub">${started ? 'em vigor' : 'a começar em ' + monthLabel(st)}</div></div>
      <div class="kpi"><div class="k-lbl">Meses de subsídio (Jun e Nov)</div><div class="k-val">${fmtMoney(mExtra*2)}</div><div class="k-sub">o dobro do mês normal</div></div>
      <div class="kpi"><div class="k-lbl">A mais em Dezembro</div><div class="k-val">${fmtMoney(bonus)}</div><div class="k-sub">reforço anual (${Number(state.mortgage.pctAnnualBonus)||0}% da poupança do ano), além do mensal</div></div>`;
  })();

  (function(){
    const kb = document.getElementById('cred-kpis');
    if(!kb) return;
    const m = state.mortgage;
    if(!(m.principalInicial > 0 && m.installment > 0)){
      kb.innerHTML = '<div class="kpi" style="grid-column:1/-1;"><div class="k-sub">Preenche os <strong>dados do empréstimo</strong> (no fim da página) para veres aqui o resumo do teu crédito.</div></div>'; return;
    }
    const nowK = monthKey(new Date());
    const debt = computeCurrentMortgageDebt();
    const okC = comExtra.payoffPossible, okS = semExtra.payoffPossible;
    const endCom = okC ? monthLabel(addMonths(nowK, comExtra.months)) : '—';
    const endSem = okS ? monthLabel(addMonths(nowK, semExtra.months)) : '—';
    const dM = (okC && okS) ? semExtra.months - comExtra.months : 0;
    const dI = (okC && okS) ? semExtra.totalInterest - comExtra.totalInterest : 0;
    const dTxt = (Math.floor(dM/12) > 0 ? Math.floor(dM/12) + ' ano(s)' + (dM%12 ? ' e ' + (dM%12) + ' mes(es)' : '') : dM + ' mes(es)');
    kb.innerHTML = `
      <div class="kpi"><div class="k-lbl">Dívida atual</div><div class="k-val">${fmtMoney(debt)}</div><div class="k-sub">a pagar ao banco</div></div>
      <div class="kpi"><div class="k-lbl">Prestação mensal</div><div class="k-val">${fmtMoney(m.installment)}</div><div class="k-sub">${m.rate ? 'taxa de juro ' + String(m.rate).replace('.',',') + '%' : ''}</div></div>
      <div class="kpi"><div class="k-lbl">Acabas de pagar em</div><div class="k-val">${endCom}</div><div class="k-sub">${dM > 0 ? dTxt + ' mais cedo com o teu plano' : 'sem amortização extra: ' + endSem}</div></div>
      <div class="kpi"><div class="k-lbl">Juros que poupas</div><div class="k-val">${fmtMoney(dI)}</div><div class="k-sub">com o teu plano</div></div>`;
  })();

  const savingsCard = document.getElementById('cred-savings-card');
  if(comExtra.payoffPossible && semExtra.payoffPossible){
    const diffMonths = semExtra.months - comExtra.months;
    const diffInterest = semExtra.totalInterest - comExtra.totalInterest;
    const diffYears = Math.floor(diffMonths/12), diffMonthsRem = diffMonths%12;
    savingsCard.style.display = 'block';
    document.getElementById('cred-savings-content').innerHTML = `
      <div class="grid grid-2">
        <div class="stat"><div class="lbl">Juros que deixas de pagar</div><div class="val pos">${fmtMoney(diffInterest)}</div></div>
        <div class="stat"><div class="lbl">Tempo que ganhas</div><div class="val pos">${diffYears} anos${diffMonthsRem>0?` e ${diffMonthsRem} meses`:''} mais cedo</div></div>
      </div>
    `;
  } else {
    savingsCard.style.display = 'none';
  }

  const chartPoints = (sim, stepMonths) => sim.schedule.filter(s=> s.month % stepMonths === 0 || s.month===sim.schedule.length).map(s=>({ label: `Ano ${Math.round(s.month/12)}`, value: s.balance }));
  if(semExtra.payoffPossible || comExtra.payoffPossible){
    { const ps=chartPoints(semExtra,12), pc=chartPoints(comExtra,12), L=Math.max(ps.length,pc.length), lab=(ps.length>=pc.length?ps:pc).map(x=>x.label);
      drawHoverChart(document.getElementById('cred-chart'), { labels:lab, zero:true, series:[
        { name:'Sem amortização extra', color:'#b04a3e', values:Array.from({length:L},(_,i)=>ps[i]?ps[i].value:null), dots:true },
        { name:'Com o teu plano', color:'#1f8a5c', values:Array.from({length:L},(_,i)=>pc[i]?pc[i].value:null), area:true, dots:true } ] }); }
  } else {
    document.getElementById('cred-chart').innerHTML = '<div class="empty">Preenche os dados do empréstimo para veres o gráfico.</div>';
  }

  const monthlyContainer = document.getElementById('cred-monthly-table');
  if(comExtra.payoffPossible && comExtra.schedule.length > 0){
    const nowKey = monthKey(new Date());
    let html = `<table><thead><tr><th>Mês</th><th style="text-align:right;">Capital + Juros</th><th style="text-align:right;">Amortização extra</th><th style="text-align:right;">Dívida no fim do mês</th></tr></thead><tbody>`;
    const lumpIdx = comExtra.schedule.findIndex(r=>r.isLump);
    const peN = /^\d{4}-\d{2}$/.test(state.mortgage.dataInicio||'') ? monthsBetweenKeys(nowKey, addMonths(state.mortgage.dataInicio,24)) : 0;
    const rows = comExtra.schedule.slice(0, Math.max(24, lumpIdx+1, Math.min(peN, 60)));
    rows.forEach(row=>{
      const mLabel = monthLabel(addMonths(nowKey, row.month));
      html += `<tr>
        <td>${mLabel}${row.isDecember ? ' <span class="tag">Dezembro</span>' : ''}${row.isDoubleMonth ? ' <span class="tag">Subsídio (dobro)</span>' : ''}${row.isLump ? ' <span class="tag">Pagamento único</span>' : ''}</td>
        <td class="num">${fmtMoney(row.capital)}</td>
        <td class="num ${row.bonusApplied>0?'pos':''}">${fmtMoney(row.extra)}</td>
        <td class="num">${fmtMoney(row.balance)}</td>
      </tr>`;
    });
    html += '</tbody></table>';
    monthlyContainer.innerHTML = html;
  } else {
    monthlyContainer.innerHTML = '<div class="empty">Preenche os dados do empréstimo para veres o detalhe mensal.</div>';
  }

  const tableContainer = document.getElementById('cred-table');
  if(comExtra.payoffPossible){
    let html = `<table><thead><tr><th>Ano</th><th style="text-align:right;">Dívida restante</th><th style="text-align:right;">Juros pagos (acum.)</th><th style="text-align:right;">Amortização extra (acum.)</th></tr></thead><tbody>`;
    for(let y=1; y*12<=comExtra.schedule.length; y++){
      const row = comExtra.schedule[y*12-1];
      html += `<tr><td>Ano ${y}</td><td class="num">${fmtMoney(row.balance)}<div class="cr-mini"><i style="width:${Math.max(0,Math.min(100,row.balance/Math.max(1,state.mortgage.principalInicial)*100)).toFixed(1)}%"></i></div></td><td class="num">${fmtMoney(row.cumInterest)}</td><td class="num">${fmtMoney(row.cumExtra)}</td></tr>`;
    }
    const last = comExtra.schedule[comExtra.schedule.length-1];
    if(comExtra.schedule.length % 12 !== 0 && last){
      html += `<tr><td>Liquidado (mês ${last.month})</td><td class="num">${fmtMoney(last.balance)}</td><td class="num">${fmtMoney(last.cumInterest)}</td><td class="num">${fmtMoney(last.cumExtra)}</td></tr>`;
    }
    html += '</tbody></table>';
    tableContainer.innerHTML = html;
  } else {
    tableContainer.innerHTML = '<div class="empty">Sem dados suficientes para mostrar o detalhe anual.</div>';
  }
  try{ const cb=document.getElementById('cred-lump'); cb.checked=!!state.mortgage.lumpAtPenaltyEnd;
    const pe=/^\d{4}-\d{2}$/.test(state.mortgage.dataInicio||'')?addMonths(state.mortgage.dataInicio,24):null; const li=comExtra.schedule.find(r=>r.isLump);
    document.getElementById('cred-lump-note').textContent = !pe ? 'Preenche o início do crédito.' : 'Em vez de amortizar todos os meses, juntas o dinheiro e pagas tudo em '+monthLabel(pe)+', quando a multa baixa. Depois continuas a amortizar todos os meses.'; }catch(e){}
  try{ renderExtraConfirm(); }catch(e){ console.error(e); }
  try{ crV2(semExtra, comExtra); }catch(e){ console.error(e); }
}

/* ======================= MASTER RENDER ======================= */

function showInfoModal(title, html){
  document.getElementById('info-modal-title').textContent = title;
  document.getElementById('info-modal-body').innerHTML = html;
  document.getElementById('info-modal').classList.add('show');
}
const ACC_PT = { corrente:'Conta à ordem', poupanca:'Poupança', investimento:'Investimentos' };
function savingsMovementsList(owner){
  const start = computeCycleStart(owner), today = todayISO(), out = [];
  state.transfers.forEach(t=>{
    if(t.fromOwner !== owner || t.toOwner !== owner) return;
    if(t.date < start || t.date > today || t.considerarPoupanca === false) return;
    const toS = (t.toType==='poupanca'||t.toType==='investimento'), fromS = (t.fromType==='poupanca'||t.fromType==='investimento');
    if(!toS && !fromS) return;
    out.push({ date:t.date, amount:(toS?1:-1)*(Number(t.amount)||0), from:ACC_PT[t.fromType]||t.fromType, to:ACC_PT[t.toType]||t.toType, note:t.note||t.description||'' });
  });
  return { start, list: out.sort((a,b)=> a.date<b.date?1:-1) };
}
function openSavingsModal(owner){
  const a = computeSavingsAdvice(owner), r = savingsMovementsList(owner);
  const rows = r.list.map(m=>`<div class="mv-row"><span>${m.to==='Conta à ordem'?'Saiu da':'Foi para a'} ${m.to==='Conta à ordem'?m.from:m.to}<small>${formatDatePT(m.date)}${m.note?' · '+escapeHtml(m.note):''}</small></span><span class="num ${m.amount>=0?'pos':'neg'}">${m.amount>=0?'+':'−'}${fmtMoney(Math.abs(m.amount))}</span></div>`).join('');
  showInfoModal('Movimentos de poupança', `<p class="micro">Desde ${formatDatePT(r.start)} (início do ciclo).</p>${rows || '<p class="empty">Ainda não houve movimentos para ou das poupanças neste ciclo.</p>'}<div class="mv-tot"><span>Poupado</span><span class="num">${fmtMoney(a.actualSaved)} de ${fmtMoney(Math.max(0,a.recommended))}</span></div>`);
}
function leoSnap(){ const l=(state.leonorMensal||[]).slice().sort((a,b)=>a.month<b.month?-1:1); return l.length ? l[l.length-1] : null; }
function leoShareAt(month){ return (state.investmentProducts||[]).reduce((t,p)=>t+(p.reforcos||[]).filter(r=>r.por==='leonor' && p.owner!=='leonor' && r.date<=month+'-31').reduce((a,r)=>a+(Number(r.amount)||0),0),0); }
function renderLeoMensal(){
  const box=document.getElementById('leo-hist'); if(!box) return;
  const mes=document.getElementById('leo-mes'); if(mes && !mes.value) mes.value=todayISO().slice(0,7);
  const l=(state.leonorMensal||[]).slice().sort((a,b)=>a.month<b.month?1:-1), E=fmtMoney;
  const td='style="text-align:right;padding:6px 8px;"', tl='style="text-align:left;padding:6px 8px;"';
  box.innerHTML = l.length ? `<div class="lr-wrap"><div class="lr-colh"><span></span><span>Mês</span><span>Contas dela</span><span>Trade Republic</span><span>Total</span><span></span></div>${l.map(r=>{ const own=(Number(r.corrente)||0)+(Number(r.poupanca)||0), sh=leoShareAt(r.month);
    return `<div class="lr neu"><div class="lr-dot">${escapeHtml(monthLabel(r.month).charAt(0).toUpperCase())}</div>
      <div class="lr-main"><div class="lr-t">${monthLabel(r.month)}</div><div class="lr-s">Registo mensal<span class="lr-sub money-blur"> · contas ${E(own)}, Trade Republic ${E(sh)}</span></div></div>
      <div class="lr-c money-blur">${E(own)}</div><div class="lr-c money-blur">${E(sh)}</div>
      <div class="lr-amt"><b class="money-blur">${E(own+sh)}</b></div>
      <div class="lr-act"><button class="icon-btn" data-leodel="${r.month}" title="Remover">✕</button></div></div>`; }).join('')}</div>` : '<p class="empty">Ainda sem registos. Enquanto não houver, a app usa os saldos iniciais dela.</p>';
  box.querySelectorAll('[data-leodel]').forEach(b=>b.onclick=()=>{ state.leonorMensal=state.leonorMensal.filter(x=>x.month!==b.dataset.leodel); saveState(); renderAll(); });
}
(function(){ const bt=document.getElementById('leo-save'); if(!bt) return; bt.addEventListener('click',()=>{
  const m=document.getElementById('leo-mes').value, c=parseFloat(document.getElementById('leo-corrente').value), p=parseFloat(document.getElementById('leo-poupanca').value);
  if(!m || isNaN(c) || isNaN(p)){ showToast('Indica o mês e os dois valores.'); return; }
  state.leonorMensal = (state.leonorMensal||[]).filter(x=>x.month!==m).concat([{ month:m, corrente:c, poupanca:p }]);
  saveState(); renderAll(); showToast('Mês guardado.');
}); })();
function openHouseholdModal(){
  const bal = liveBalances(), E = fmtMoney, ow = ['afonso','leonor'];
  const k = (o,t)=>Number(bal[accKey(o,t)])||0;
  const th = 'style="text-align:right;padding:6px 8px;"', td = 'style="text-align:right;padding:6px 8px;"', tl = 'style="text-align:left;padding:6px 8px;"';
  const row = (lbl,t)=>`<tr><td ${tl}>${lbl}</td><td ${td} class="money-blur">${E(k('afonso',t))}</td><td ${td} class="money-blur">${E(k('leonor',t))}</td><td ${td} class="money-blur"><b>${E(k('afonso',t)+k('leonor',t))}</b></td></tr>`;
  const tot = o => ['corrente','poupanca','investimento'].reduce((a,t)=>a+k(o,t),0);
  let html = `<table style="width:100%;border-collapse:collapse;font-size:14px;"><thead><tr style="border-bottom:1px solid var(--border);"><th ${tl}></th><th ${th}>Afonso</th><th ${th}>Leonor</th><th ${th}>Total</th></tr></thead><tbody>${row('Conta à ordem','corrente')}${row('Poupança','poupanca')}${row('Investimentos','investimento')}<tr style="border-top:1px solid var(--border);"><td ${tl}><b>Total</b></td><td ${td} class="money-blur"><b>${E(tot('afonso'))}</b></td><td ${td} class="money-blur"><b>${E(tot('leonor'))}</b></td><td ${td} class="money-blur"><b>${E(tot('afonso')+tot('leonor'))}</b></td></tr></tbody></table>`;
  ow.forEach(o=>{
    const sb = savingsBreakdown(o).rows.filter(r=>r.amount>0.004);
    const ps = (state.investmentProducts||[]).filter(p=>p.owner===o && p.type!=='Depósito a prazo' && p.type!=='Certificados de Aforro');
    const ca = (state.investmentProducts||[]).filter(p=>p.owner===o && p.type==='Certificados de Aforro');
    const line = (n,sub,v)=>`<div class="mv-row"><span>${escapeHtml(n)}${sub?`<small>${escapeHtml(sub)}</small>`:''}</span><span class="num money-blur">${E(v)}</span></div>`;
    html += `<div style="margin-top:14px;font-weight:600;">Onde está o dinheiro de ${OWNER_LABEL[o]}</div>`
      + line('Conta à ordem','',k(o,'corrente'))
      + sb.map(r=>line(r.name.replace(' (dinheiro teu)',' (parte de '+OWNER_LABEL[o]+')'),'Poupança'+(r.bank?' · '+r.bank:''),r.amount)).join('')
      + ps.map(p=>line(p.name,p.type+(p.bank?' · '+p.bank:''),Number(p.currentValue)||0)).join('')
      + ((!ps.length && k(o,'investimento')>0.004)?line('Investimentos','',k(o,'investimento')):'')
      + ca.map(p=>line(p.name,'fora do total',Number(p.currentValue)||0)).join('');
  });
  showInfoModal('Quanto cada um tem', html);
}
window.openHouseholdModal = openHouseholdModal;
function openOwedModal(owner){
  const other = otherOwnerOf(owner), cur = state.receivableCycles[owner].current;
  const items = ((cur && !cur.paid) ? cur.items : []).concat(receivableLiveItems(owner));
  let total = 0, html = '';
  ['fixas','variaveis','seguros'].forEach(g=>{
    const its = items.filter(i=>i.group===g); if(!its.length) return;
    html += `<div style="margin-top:12px;font-weight:600;">${RECEIVABLE_GROUPS[g].label}</div>`;
    its.forEach(i=>{ total += i.amount; const when = i.month ? monthLabel(i.month) : (i.date ? formatDatePT(i.date) : '');
      html += `<div class="mv-row"><span>${escapeHtml(i.category)}<small>${when}</small></span><span class="num">${fmtMoney(i.amount)}</span></div>`; });
  });
  if(!html) html = '<p class="empty">De momento não tens nada por receber.</p>';
  showInfoModal(OWNER_LABEL[other]+' deve-te', html + `<div class="mv-tot"><span>Total</span><span class="num gold">${fmtMoney(total)}</span></div>`);
}
function renderQCards(owner){
  const box = document.getElementById(owner+'-qcards'), sum = document.getElementById(owner+'-summary'); if(!box) return;
  const mKey = monthKey(new Date()), a = computeSavingsAdvice(owner), other = otherOwnerOf(owner);
  const spent = computeActualPersonalSpend(owner, mKey), left = a.budget - spent;
  const rec = Math.max(0, a.recommended);
  const owed = receivableOwed(owner,'fixas') + receivableOwed(owner,'variaveis') + receivableOwed(owner,'seguros');
  const dual = !document.body.classList.contains('single-user');
  let html = '';
  const ph2Pending = owner==='afonso' && state.cgd.phased && !state.cgd.phase2 && state.cgd.salaryAmount > 0;
  if(owner==='afonso' && !ph2Pending && !(state.cgd.month === mKey && state.cgd.salaryAmount > 0)){
    html += `<div class="qbanner"><button type="button" class="btn" data-kpi-salario>Já recebi: Salário</button><span>Ainda não confirmaste o salário deste mês.</span></div>`;
  } else if(owner==='afonso' && state.cgd.phased && (state.cgd.month === mKey || ph2Pending)){
    const ck = '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-right:6px;vertical-align:-3px;"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const p2 = state.cgd.phase2;
    html += `<div class="qbanner"><button type="button" class="btn ph-btn done" data-kpi-cgd>${ck}Salário fase 1</button><button type="button" class="btn ph-btn ${p2 ? 'done' : ''}" data-ph2>${p2 ? ck : ''}Salário fase 2</button></div>`;
  }
  else if(owner==='afonso' && state.cgd.month === mKey && state.cgd.salaryAmount > 0){
    const ck2 = '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="margin-right:6px;vertical-align:-3px;"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    html += `<div class="qbanner"><button type="button" class="btn ph-btn done" data-kpi-cgd>${ck2}Salário recebido</button></div>`;
  }
  html += `<div class="qcard" role="button" style="cursor:default"><div class="q-q">Quanto posso gastar?</div><div class="q-v money-blur ${left<0?'neg':''}">${fmtMoney(Math.max(0,left))}</div><div class="q-s">${a.budget>0 ? 'de '+fmtMoney(a.budget)+' · já gastaste '+fmtMoney(spent) : 'define o teu orçamento mais abaixo'}</div></div>`;
  html += `<button type="button" class="qcard" data-qc="saved"><div class="q-q">Quanto já poupei?</div><div class="q-v money-blur">${fmtMoney(a.actualSaved)}</div><div class="q-s">de ${fmtMoney(rec)} recomendados · ver movimentos</div></button>`;
  if(dual) html += `<button type="button" class="qcard" data-qc="owed"><div class="q-q">Quanto me devem?</div><div class="q-v money-blur">${fmtMoney(owed)}</div><div class="q-s">${OWNER_LABEL[other]} · ver detalhe</div></button>`;
  box.innerHTML = html;
  box.querySelector('[data-qc=saved]').onclick = ()=>openSavingsModal(owner);
  const ob = box.querySelector('[data-qc=owed]'); if(ob) ob.onclick = ()=>openOwedModal(owner);
  if(sum){
    let t = left>=0 ? `Ainda podes gastar <b>${fmtMoney(left)}</b> este mês` : `Já passaste o orçamento em <b>${fmtMoney(-left)}</b>`;
    t += `, já poupaste <b>${fmtMoney(a.actualSaved)}</b>` + (rec>0 ? ` dos ${fmtMoney(rec)} recomendados` : '');
    if(dual && owed>0.005) t += ` e ${OWNER_LABEL[other]} deve-te <b>${fmtMoney(owed)}</b>`;
    sum.innerHTML = t + '.';
  }
}
(function(){
  const $ = id=>document.getElementById(id);
  window.closeEntryModal = ()=>{ $('entry-modal').classList.remove('show'); if(editingEntryId) cancelEditEntry(); };
  $('open-entry-modal').addEventListener('click', ()=>{ if(editingEntryId) cancelEditEntry(); else resetSplitDefaults(); $('entry-modal').classList.add('show'); });
  $('form-transacao').addEventListener('submit', ()=>{ setTimeout(()=>{ if(/^Registo/.test($('toast').textContent)) $('entry-modal').classList.remove('show'); },0); });
  let qkTipo = 'despesa';
  function fillQk(){
    $('t-tipo').value = qkTipo; $('t-tipo').dispatchEvent(new Event('change'));
    const keepQ = $('qk-quem').value;
    $('qk-quem').innerHTML = $('t-quem').innerHTML; if(keepQ && [...$('qk-quem').options].some(o=>o.value===keepQ)) $('qk-quem').value = keepQ;
    $('qk-cat').innerHTML = $('t-categoria').innerHTML;
    [...$('qk-cat').querySelectorAll('option')].forEach(o=>{ if(o.value==='__new__') o.remove(); });
    document.querySelectorAll('[data-qk-tipo]').forEach(b=>b.classList.toggle('on', b.getAttribute('data-qk-tipo')===qkTipo));
  }
  $('fab-add').addEventListener('click', ()=>{
    $('qk-valor').value=''; $('qk-desc').value=''; $('qk-data').value = lastDateISO(); $('qk-quem').value=''; resetSplitDefaults();
    fillQk(); $('quick-modal').classList.add('show'); setTimeout(()=>$('qk-valor').focus(), 60);
  });
  document.querySelectorAll('[data-qk-tipo]').forEach(b=>b.addEventListener('click', ()=>{ qkTipo = b.getAttribute('data-qk-tipo'); fillQk(); }));
  $('qk-add').addEventListener('click', ()=>{
    const v = parseFloat(String($('qk-valor').value).replace(/[^\d,.-]/g,'').replace(',','.'));
    if(isNaN(v) || v<=0){ showToast('Escreve o valor.'); return; }
    $('t-tipo').value = qkTipo; $('t-tipo').dispatchEvent(new Event('change'));
    $('t-quem').value = $('qk-quem').value; $('t-quem').dispatchEvent(new Event('change'));
    $('t-categoria').value = $('qk-cat').value; $('t-categoria').dispatchEvent(new Event('change'));
    $('t-data').value = $('qk-data').value || todayISO();
    $('t-valor').value = v; $('t-desc').value = $('qk-desc').value.trim();
    $('quick-modal').classList.remove('show');
    $('form-transacao').dispatchEvent(new Event('submit', {cancelable:true, bubbles:true}));
  });
  document.addEventListener('click', ev=>{
    const b = ev.target.closest && ev.target.closest('[data-adv-info]');
    if(b){ const o=b.getAttribute('data-adv-info'); showInfoModal('Como chegámos a estes valores', (window.__advHtml||{})[o]||''); return; }
    if(ev.target.closest && ev.target.closest('#info-modal [data-salario-recebido]')) document.getElementById('info-modal').classList.remove('show');
  });
  const ov = document.getElementById('info-modal');
  document.addEventListener('click', ev=>{
    const t = ev.target; if(!t.classList || !t.classList.contains('modal-overlay')) return;
    if(t.id==='entry-modal'){ closeEntryModal(); return; }
    if(t.id==='welcome-modal') return;
    if(t.id==='salphase-modal'||t.id==='ph2-modal'){ t.classList.remove('show'); return; }
    if(t.id==='info-modal'||t.id==='quick-modal'){ t.classList.remove('show'); return; }
    const c = t.querySelector('.modal-actions .btn.secondary'); if(c) c.click();
  });
  document.addEventListener('keydown', ev=>{ if(ev.key==='Escape'){ const o=document.querySelector('.modal-overlay.show'); if(o){ if(o.id==='entry-modal') closeEntryModal(); else if(o.id==='salphase-modal'||o.id==='ph2-modal') o.classList.remove('show'); else if(o.id==='info-modal'||o.id==='quick-modal') o.classList.remove('show'); else { const c=o.querySelector('.modal-actions .btn.secondary'); if(c) c.click(); } } } });
})();
function renderDashKpis(){
  let f = null; try{ f = computeHouseholdEmergencyFund(); }catch(e){}
  const bal = currentBalances() || {};
  const mKey = monthKey(new Date());
  OWNERS.forEach(owner=>{
    const box = document.getElementById(owner+'-kpis'); if(!box) return;
    let html = '';
    if(f && f.monthsUsed > 0 && f.avgEssential > 0){
      const months = f.totalSavings / f.avgEssential;
      const pct = Math.max(0, Math.min(100, f.totalSavings / f.target12 * 100));
      const falta = Math.max(0, f.target12 - f.totalSavings);
      html += `<div class="kpi"><div class="k-lbl">Fundo de emergência</div><div class="k-val">${months.toFixed(1).replace('.',',')} meses</div><div class="k-bar"><i style="width:${pct}%"></i></div><div class="k-sub">${falta > 0 ? 'faltam ' + fmtMoney(falta) + ' para 12 meses' : '✓ 12 meses completos'} (casal)</div></div>`;
    } else {
      html += `<div class="kpi"><div class="k-lbl">Fundo de emergência</div><div class="k-val">—</div><div class="k-sub">sem dados suficientes</div></div>`;
    }
    box.innerHTML = html;
    try{ renderQCards(owner); }catch(e){ console.error(e); }
  });
}
function setTbh(){ const t=document.querySelector('.topbar'); if(t) document.documentElement.style.setProperty('--tbh', t.offsetHeight+'px'); }
window.addEventListener('resize', setTbh); window.addEventListener('load', setTbh);
function updateTopbar(){
  setTbh();
  const sy = document.getElementById('tb-sync'); if(!sy) return;
  const local = (typeof usingLocalOnlyMode !== 'undefined') && usingLocalOnlyMode;
  sy.className = 'tb-sync ' + (local ? 'local' : 'ok');
  sy.lastElementChild.textContent = local ? 'só neste dispositivo' : 'sincronizado';
}
let donutRO = (typeof ResizeObserver!=='undefined') ? new ResizeObserver(()=>{ try{ fitDonutLabels(); }catch(e){} }) : null;
function fitDonutLabels(){
  document.querySelectorAll('.dn-desk svg').forEach(svg=>{
    if(donutRO) donutRO.observe(svg);
    const vb = (svg.getAttribute('viewBox')||'').split(' ').map(Number); const w = svg.getBoundingClientRect().width;
    if(vb.length<4 || !w || !vb[2]) return;
    const sc = w/vb[2], fs = Math.min(22, 13/sc);
    svg.querySelectorAll('text.dl').forEach(t=>{
      const ly = parseFloat(t.getAttribute('data-ly')), row = parseInt(t.getAttribute('data-row'),10);
      t.style.fontSize = fs.toFixed(1)+'px';
      t.setAttribute('y', (ly + (row-0.5)*fs*1.15 + fs*0.35).toFixed(1));
    });
  });
}
window.addEventListener('resize', ()=>{ try{ fitDonutLabels(); }catch(e){} });
function ensureMonthModeCycles(){
  if(cycleMode() !== 'month' || !state.receivableCycles) return false;
  let changed = false; const ms = monthStartISO();
  OWNERS.forEach(o=>{
    const rec = state.receivableCycles[o]; if(!rec) return;
    if(!rec.current || !rec.current.startDate || rec.current.startDate < ms){
      try{ startReceivableCycle(o, ms, null, 'merge'); changed = true; }catch(e){ console.error(e); }
    }
  });
  return changed;
}
function syncProdTransfers(){
  // Cada transferência para uma poupança a prazo vira um reforço no cartão dela (e vice-versa), sem duplicar.
  let ch=false;
  (state.investmentProducts||[]).filter(p=>p.type==='Depósito a prazo').forEach(p=>{
    ivEnsure(p); const sub='p:'+p.id;
    const linked=new Set(p.reforcos.filter(r=>r.trId).map(r=>r.trId));
    state.transfers.filter(t=>t.toSub===sub && !linked.has(t.id)).forEach(t=>{
      const amt=Number(t.amount)||0;
      const r=p.reforcos.find(r=>!r.trId && Math.abs((Number(r.amount)||0)-amt)<0.005 && r.date===t.date);
      if(r){ r.trId=t.id; ch=true; return; }
      p.reforcos.push({id:uid(),date:t.date,amount:amt,rate:Number(ivRateAt(p,t.date))||0,trId:t.id});
      p.currentValue=(Number(p.currentValue)||0)+amt; p.valueLog.push({date:todayISO(),value:p.currentValue}); ch=true;
    });
    p.reforcos.filter(r=>r.trId && !state.transfers.some(t=>t.id===r.trId)).forEach(r=>{
      p.currentValue=Math.max(0,(Number(p.currentValue)||0)-(Number(r.amount)||0)); p.reforcos=p.reforcos.filter(x=>x!==r); ch=true;
    });
  });
  (state.investmentProducts||[]).filter(p=>p.type!=='Depósito a prazo' && p.type!=='Certificados de Aforro').forEach(p=>{
    ivEnsure(p); const sub='p:'+p.id;
    p.contribs.forEach(c=>{ if(String(c.cycle).indexOf('t:')===0){ c.cycle=c.date; c.viaT=true; ch=true; } });
    const linked=new Set(p.contribs.filter(c=>c.trId).map(c=>c.trId));
    state.transfers.filter(t=>t.toSub===sub && !linked.has(t.id)).forEach(t=>{
      const amt=Number(t.amount)||0;
      p.contribs.push({cycle:t.date,date:t.date,amount:amt,trId:t.id,viaT:true});
      p.currentValue=(Number(p.currentValue)||0)+amt; p.valueLog.push({date:todayISO(),value:p.currentValue}); ch=true;
    });
    p.contribs.filter(c=>c.trId && !state.transfers.some(t=>t.id===c.trId)).forEach(c=>{
      p.currentValue=Math.max(0,(Number(p.currentValue)||0)-(Number(c.amount)||0)); p.contribs=p.contribs.filter(x=>x!==c); ch=true;
    });
  });
  state.transfers.forEach(t=>{ if(t.fromSub && String(t.fromSub).indexOf('p:')===0 && t.prodAdj===undefined){ t.prodAdj=true; ch=true; } });
  return ch;
}
function renderAll(){
  try{ if(syncProdTransfers() && !isApplyingRemoteSnapshot) saveState(); }catch(e){ console.error(e); }
  try{ if(ensureMonthModeCycles() && !isApplyingRemoteSnapshot) saveState(); }catch(e){ console.error(e); }
  try{ applyFeatures(); renderFeatUIs(); renderCycleUIs(); }catch(e){ console.error(e); }
  applyOwnerNames();
  try{ renderLeoMensal(); }catch(e){ console.error(e); }
  updateTopbar();
  if(typeof applyBlurState === 'function') applyBlurState();
  // As recorrências (Salário, Renda, Poupança...) servem SÓ para as projeções — nunca geram
  // lançamentos reais sozinhas. Cada movimento real (despesa, receita, transferência) tem de ser
  // criado explicitamente (manualmente, ou via "Já recebi" para o Salário). Por isso
  // ensureRecurringGenerated() deixou de ser chamada aqui.
  _cache = {}; // clear per-render memoization cache — safe to reuse within this render pass only
  // Desenha primeiro o ecrã que estás a ver; o resto fica para a seguir (em fatias), para a app responder já.
  const T = (v, fn) => ({ v, fn: ()=>{ try{ fn(); }catch(e){ console.error(e); } } });
  const steps = [
    T('dashboard', renderDashboard),
    T('transacoes', renderTransacoes),
    T('transacoes', ()=>{ renderTransCategoryDonut(); renderDailySpend(); renderTrips(); updateViagemField(); }),
    T('transferencias', renderRecorrentes),
    T('transferencias', populateOverrideTemplateSelect),
    T('transferencias', renderOverridesTable),
    T('transferencias', renderTransferSavingsAdvice),
    T('transferencias', renderTransferInitial),
    T('transferencias', renderTransferencias),
    T('futuras', renderFuturas),
    T('projecoes', renderProjecoes),
    T('orcamento', renderOrcamento),
    T('credito', renderCredito),
    T('investimentos', renderInvestimentos),
    T('solar', renderSolarAll),
    T('config', renderIrsJovemStatus),
    T('dashboard', renderDashKpis)
  ];
  const fin = T('*', ()=>{ applyResponsiveTableCards(); try{ if(window.__uiV2) window.__uiV2(); }catch(e){} try{ fitDonutLabels(); }catch(e){} });
  const actEl = document.querySelector('.view.active'), act = actEl ? actEl.id.replace('view-','') : 'dashboard';
  clearTimeout(window.__raTm);
  const now = steps.filter(x=>x.v === act), later = steps.filter(x=>x.v !== act);
  window.__raPending = later;
  now.forEach(x=>x.fn()); fin.fn();
  const next = ()=>{ const x = (window.__raPending||[]).shift(); if(!x){ fin.fn(); return; } x.fn(); window.__raTm = setTimeout(next, 0); };
  if(later.length) window.__raTm = setTimeout(next, 0);
}
function raFlushView(view){
  const pend = window.__raPending || []; const mine = pend.filter(x=>x.v === view);
  if(!mine.length) return;
  window.__raPending = pend.filter(x=>x.v !== view);
  mine.forEach(x=>x.fn());
  try{ applyResponsiveTableCards(); if(window.__uiV2) window.__uiV2(); fitDonutLabels(); }catch(e){}
}
// Nos ecrãs estreitos (telemóvel), transforma qualquer <table> em cartões empilhados por linha
// (label: valor), em vez de texto minúsculo com scroll horizontal — o mesmo espírito legível que
// já existia nos cartões de estatística (ex: ROI da tab Solar). Funciona com qualquer tabela,
// lendo os cabeçalhos reais em vez de precisar de marcação manual em cada função de render.
function applyResponsiveTableCards(){
  document.querySelectorAll('table').forEach(table=>{
    const headers = Array.from(table.querySelectorAll('thead th')).map(th => th.textContent.trim());
    if(!headers.length) return;
    table.querySelectorAll('tbody tr').forEach(tr=>{
      Array.from(tr.children).forEach((td, i)=>{
        if(headers[i] !== undefined) td.setAttribute('data-label', headers[i]);
      });
    });
  });
}

/* Redesenha os gráficos quando o ecrã muda de tamanho (rodar o telemóvel, redimensionar a janela) —
   senão ficam com o tamanho/estilo calculado no arranque. */
(function(){ let lastW=window.innerWidth, t=null;
  const go=()=>{ clearTimeout(t); t=setTimeout(()=>{ const w=window.innerWidth; if(Math.abs(w-lastW)>=30){ lastW=w; try{ renderAll(); }catch(e){ console.error(e); } } },250); };
  window.addEventListener('resize',go); window.addEventListener('orientationchange',go);
})();
/* ======================= NAVIGATION ======================= */
function switchView(view){
  if(!featViewOn(view)) view = 'dashboard';
  document.querySelectorAll('.navlist button[data-view]').forEach(b=>b.classList.toggle('active', b.getAttribute('data-view')===view));
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-'+view).classList.add('active');
  try{ raFlushView(view); }catch(e){ console.error(e); }
  document.getElementById('mobile-nav-select').value = view;
  document.querySelectorAll('#bottom-nav button').forEach(b=>b.classList.toggle('on', b.dataset.go===view || (b.dataset.go==='__more' && !['dashboard','transacoes','futuras','investimentos'].includes(view))));
  closeMobileMenu();
  window.scrollTo(0,0);
}
document.querySelectorAll('.navlist button[data-view]').forEach(btn=>{
  btn.addEventListener('click', ()=> switchView(btn.getAttribute('data-view')));
});
document.querySelectorAll('#bottom-nav button').forEach(b=>b.addEventListener('click',()=>{ if(b.dataset.go==='__more') openMoreSheet(); else switchView(b.dataset.go); }));
const MS_ICON={orcamento:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>`,dashboard:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,transacoes:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>`,transferencias:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>`,futuras:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h5"/><path d="M17.5 17.5 16 16.3V14"/><circle cx="16" cy="16" r="6"/></svg>`,projecoes:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`,credito:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>`,investimentos:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/></svg>`,solar:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,config:`<svg class="ic" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>`};
function openMoreSheet(){
  const g=document.getElementById('ms-grid'), cur=document.querySelector('.view.active').id.replace('view-','');
  g.innerHTML=[...document.querySelectorAll('.navlist button[data-view]')].filter(b=>!b.classList.contains('feat-off')).map(b=>{ const v=b.dataset.view; return `<button type="button" data-v="${v}" class="${v===cur?'on':''}"><i>${MS_ICON[v]||'•'}</i><span>${b.textContent.replace(/^\d+/,'')}</span></button>`; }).join('') + (featAllOn() ? '' : `<button type="button" data-feat-add="1" class="ms-feat"><i>＋</i><span>Extras</span></button>`);
  g.querySelectorAll('button').forEach(b=>b.onclick=()=>{ closeMoreSheet(); if(b.dataset.featAdd) openFeatModal(false); else switchView(b.dataset.v); });
  const sh=document.getElementById('more-sheet'); sh.classList.add('show'); sh.setAttribute('aria-hidden','false');
}
function closeMoreSheet(){ const sh=document.getElementById('more-sheet'); sh.classList.remove('show'); sh.setAttribute('aria-hidden','true'); }
document.querySelector('#more-sheet .ms-scrim').addEventListener('click',closeMoreSheet);
document.querySelectorAll('#more-sheet [data-ms]').forEach(b=>b.addEventListener('click',()=>{ closeMoreSheet(); document.getElementById(b.dataset.ms).click(); }));
document.getElementById('mobile-nav-select').addEventListener('change', (ev)=> switchView(ev.target.value));
function openMobileMenu(){
  document.querySelector('.sidebar').classList.add('mobile-open');
  document.getElementById('mobile-scrim').classList.add('show');
}
function closeMobileMenu(){
  document.querySelector('.sidebar').classList.remove('mobile-open');
  document.getElementById('mobile-scrim').classList.remove('show');
}
document.getElementById('mobile-menu-btn').addEventListener('click', openMobileMenu);
document.getElementById('mobile-scrim').addEventListener('click', closeMobileMenu);

document.querySelectorAll('.subtabs').forEach(group=>{
  group.querySelectorAll('button').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      group.querySelectorAll('button').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      const parent = group.closest('section.view') || group.parentElement;
      parent.querySelectorAll(':scope > .subview').forEach(sv=>sv.classList.remove('active'));
      document.getElementById(btn.getAttribute('data-target')).classList.add('active');
    });
  });
});

/* ======================= FORM HANDLERS: TRANSAÇÕES ======================= */
document.getElementById('t-tipo').addEventListener('change', ()=>{ updateQuemOptions(); populateCategorySelect(); });
window.__quemAuto = false;
document.getElementById('t-quem').addEventListener('change', ()=>{ window.__quemAuto = false; toggleTransSplitWrap(); });
document.getElementById('t-split-type').addEventListener('change', ()=>{
  document.getElementById('t-split-pct-wrap').style.display = document.getElementById('t-split-type').value === 'percentagem' ? 'flex' : 'none';
});
document.getElementById('t-split-pct').addEventListener('input', ()=>{
  const pa = Math.min(100, Math.max(0, Number(document.getElementById('t-split-pct').value)||0));
  document.getElementById('t-split-pct-hint').textContent = `${OWNER_LABEL.leonor} fica com ${100-pa}%`;
});
document.getElementById('t-categoria').addEventListener('change', ()=>{
  const sel = document.getElementById('t-categoria');
  if(sel.value === '__new__'){
    openNewCategoryModal(document.getElementById('t-tipo').value === 'receita' ? 'receita' : 'despesa', 't-categoria');
    return;
  }
  const tipo = document.getElementById('t-tipo').value;
  updateViagemField();
  if(tipo === 'despesa') document.getElementById('t-essencial').checked = ESSENTIAL_DEFAULT.has(sel.value) || state.customCategoryType[sel.value] === 'bill';
  if(tipo === 'despesa' && SPLIT_DEFAULT_CATEGORIES.has(sel.value)){
    document.getElementById('t-quem').value = 'conjunto';
    window.__quemAuto = true;
    toggleTransSplitWrap();
  } else if(window.__quemAuto){
    const q = document.getElementById('t-quem'); if(q.options.length) q.value = q.options[0].value;
    window.__quemAuto = false;
    resetSplitDefaults();
  }
});
document.getElementById('t-data').value = lastDateISO();
document.getElementById('t-data-btn').textContent = formatDatePT(lastDateISO());
updateQuemOptions();
populateCategorySelect();

/* ======================= DAY CALENDAR PICKER (Lançamentos) ======================= */
let tDataPickerYear, tDataPickerMonth;
function renderTDataCalendar(){
  document.getElementById('t-data-label').textContent = monthNamesShort[tDataPickerMonth-1] + ' ' + tDataPickerYear;
  const grid = document.getElementById('t-data-grid');
  grid.innerHTML = '';
  const firstDow = new Date(tDataPickerYear, tDataPickerMonth-1, 1).getDay();
  const daysInMonth = new Date(tDataPickerYear, tDataPickerMonth, 0).getDate();
  const selected = document.getElementById('t-data').value;
  const today = todayISO();
  for(let i=0;i<firstDow;i++){
    const empty = document.createElement('span');
    empty.className = 'mp-day-btn empty';
    grid.appendChild(empty);
  }
  for(let d=1; d<=daysInMonth; d++){
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mp-day-btn';
    btn.textContent = d;
    const dateStr = `${tDataPickerYear}-${String(tDataPickerMonth).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    if(dateStr === selected) btn.classList.add('selected');
    if(dateStr === today) btn.classList.add('today');
    btn.addEventListener('click', ()=>{
      document.getElementById('t-data').value = dateStr;
      document.getElementById('t-data-btn').textContent = formatDatePT(dateStr);
      document.getElementById('t-data-panel').style.display = 'none';
    });
    grid.appendChild(btn);
  }
}
document.getElementById('t-data-btn').addEventListener('click', (ev)=>{
  ev.stopPropagation();
  const panel = document.getElementById('t-data-panel');
  const willShow = panel.style.display === 'none';
  if(willShow){
    const current = document.getElementById('t-data').value || todayISO();
    const [y,m] = current.split('-').map(Number);
    tDataPickerYear = y; tDataPickerMonth = m;
    renderTDataCalendar();
  }
  panel.style.display = willShow ? 'block' : 'none';
});
document.getElementById('t-data-prev').addEventListener('click', (ev)=>{
  ev.stopPropagation();
  tDataPickerMonth--; if(tDataPickerMonth<1){ tDataPickerMonth=12; tDataPickerYear--; }
  renderTDataCalendar();
});
document.getElementById('t-data-next').addEventListener('click', (ev)=>{
  ev.stopPropagation();
  tDataPickerMonth++; if(tDataPickerMonth>12){ tDataPickerMonth=1; tDataPickerYear++; }
  renderTDataCalendar();
});
document.addEventListener('click', (ev)=>{
  const panel = document.getElementById('t-data-panel');
  const btn = document.getElementById('t-data-btn');
  if(panel && panel.style.display !== 'none' && !panel.contains(ev.target) && ev.target !== btn){
    panel.style.display = 'none';
  }
});

let editingEntryId = null;
function startEditEntry(id){
  const e = state.entries.find(x=>x.id===id);
  if(!e) return;
  editingEntryId = id;
  document.getElementById('t-tipo').value = e.type; document.getElementById('t-tipo').dispatchEvent(new Event('change'));
  document.getElementById('t-quem').value = e.owner; document.getElementById('t-quem').dispatchEvent(new Event('change'));
  document.getElementById('t-data').value = e.date;
  document.getElementById('t-data-btn').textContent = formatDatePT(e.date);
  document.getElementById('t-categoria').value = e.category;
  updateViagemField(e.tripId || '');
  document.getElementById('t-valor').value = e.amount;
  document.getElementById('t-desc').value = e.desc || '';
  document.getElementById('t-essencial').checked = !!e.essential;
  document.getElementById('t-banco').value = e.banco || '';
  if(e.owner === 'conjunto'){
    document.getElementById('t-split-type').value = e.splitType || 'igual';
    document.getElementById('t-split-pct').value = e.splitPercentAfonso || 50;
    document.getElementById('t-payer').value = e.payer || 'afonso';
    toggleTransSplitWrap();
  }
  document.getElementById('t-proximo-mes').checked = false;
  document.getElementById('t-excluir-budget').checked = !!e.excludeFromBudget;
  document.getElementById('t-bt').value = e.bt || ''; updateBtField();
  document.getElementById('form-transacao-title').textContent = 'A editar registo';
  document.getElementById('form-transacao-submit').textContent = 'Guardar alterações';
  document.getElementById('form-transacao-cancel').style.display = 'inline-block';
  document.getElementById('entry-modal').classList.add('show');
}
function cancelEditEntry(){
  editingEntryId = null;
  document.getElementById('form-transacao-title').textContent = 'Novo registo';
  document.getElementById('form-transacao-submit').textContent = 'Adicionar registo';
  document.getElementById('form-transacao-cancel').style.display = 'none';
  document.getElementById('form-transacao').reset();
  document.getElementById('t-data').value = lastDateISO();
  document.getElementById('t-data-btn').textContent = formatDatePT(lastDateISO());
  updateQuemOptions();
  populateCategorySelect();
}
document.getElementById('form-transacao-cancel').addEventListener('click', cancelEditEntry);

document.getElementById('form-transacao').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const tipo = document.getElementById('t-tipo').value;
  const quem = document.getElementById('t-quem').value;
  let data = document.getElementById('t-data').value;
  const categoria = document.getElementById('t-categoria').value;
  const valor = parseFloat(document.getElementById('t-valor').value);
  const desc = document.getElementById('t-desc').value.trim();
  const essencial = document.getElementById('t-essencial').checked;
  const banco = document.getElementById('t-banco').value;
  const splitType = document.getElementById('t-split-type').value;
  const splitPct = parseFloat(document.getElementById('t-split-pct').value) || 50;
  const payer = document.getElementById('t-payer').value;
  const proximoMes = document.getElementById('t-proximo-mes').checked;
  const excluirBudget = document.getElementById('t-excluir-budget').checked;
  const tripId = (tipo === 'despesa' && categoria === 'Viagens') ? (document.getElementById('t-viagem').value || undefined) : undefined;
  const isBt = tipo === 'despesa' && categoria === 'Business trip';
  const btName = isBt ? document.getElementById('t-bt').value.trim() : '';
  if(isBt && !btName){ showToast('Escreve o nome da business trip.'); return; }
  if(isBt && quem === 'conjunto'){ showToast('Business trip é só tua: escolhe quem pagou.'); return; }

  if(!data || isNaN(valor) || valor <= 0){ showToast('Verifica a data e o valor introduzidos.'); return; }

  if(!editingEntryId && proximoMes){
    const [y,m,d] = data.split('-').map(Number);
    const shiftedMonth = addMonths(`${y}-${String(m).padStart(2,'0')}`, 1);
    const [sy, sm] = shiftedMonth.split('-').map(Number);
    const daysInShiftedMonth = new Date(sy, sm, 0).getDate();
    const safeDay = Math.min(d, daysInShiftedMonth);
    data = `${shiftedMonth}-${String(safeDay).padStart(2,'0')}`;
  }

  if(editingEntryId){
    const e = state.entries.find(x=>x.id===editingEntryId);
    if(e){
      e.type = tipo; e.date = data; e.owner = quem; e.category = categoria; e.amount = valor; e.desc = desc;
      e.essential = tipo==='despesa' ? essencial : false;
      e.banco = banco || undefined;
      e.splitType = quem==='conjunto' ? splitType : undefined;
      e.splitPercentAfonso = quem==='conjunto' ? splitPct : undefined;
      e.payer = (tipo==='despesa' && quem==='conjunto') ? payer : undefined;
      e.immediate = tipo==='receita' ? true : undefined;
      e.excludeFromBudget = tipo==='despesa' ? (isBt ? true : excluirBudget) : undefined;
      e.bt = isBt ? btName : undefined;
      e.tripId = tripId;
      // Uma vez editado à mão, a sincronização automática do mês em curso deixa de mexer neste
      // registo (a tua edição vence) — mas a ligação à recorrência mantém-se, para a app não
      // gerar um duplicado a pensar que este mês ainda não tinha nenhum lançamento.
      e.manuallyEdited = true;
    }
    saveState();
    cancelEditEntry();
    renderAll();
    showToast('Registo atualizado.');
    return;
  }

  const entry = {
    id: uid(), type: tipo, date: data, owner: quem,
    category: categoria, amount: valor, desc, essential: tipo==='despesa' ? essencial : false,
    banco: banco || undefined,
    splitType: quem==='conjunto' ? splitType : undefined,
    splitPercentAfonso: quem==='conjunto' ? splitPct : undefined,
    payer: (tipo==='despesa' && quem==='conjunto') ? payer : undefined,
    immediate: tipo==='receita' ? true : undefined,
    excludeFromBudget: tipo==='despesa' ? (isBt ? true : excluirBudget) : undefined,
    bt: isBt ? btName : undefined,
    tripId
  };
  snapUndo();
  state.entries.push(entry); rememberDate(entry.date);
  saveState();
  document.getElementById('t-valor').value = '';
  document.getElementById('t-desc').value = '';
  document.getElementById('t-bt').value = '';
  document.getElementById('t-data').value = lastDateISO();
  document.getElementById('t-data-btn').textContent = formatDatePT(lastDateISO());
  document.getElementById('t-proximo-mes').checked = false;
  document.getElementById('t-excluir-budget').checked = false;
  resetSplitDefaults();
  renderAll();
  showToast('Registo adicionado.', true);
  checkOverspendForEntry(entry);
});

document.addEventListener('click', (ev)=>{
  const a = ev.target.closest && ev.target.closest('[data-kpi-salario],[data-kpi-cgd]'); if(!a) return;
  if(a.hasAttribute('data-kpi-salario')){ const b = document.querySelector('#afonso-cgd-panel [data-cgd-salario]'); if(b) b.click(); return; }
  const d = document.querySelector('#afonso-cgd-panel details.cgd-d'); if(!d) return;
  d.open = !d.open;
});
/* ======================= ACERTAR COM O BANCO ======================= */
function bankSyncAppBalance(owner){ return computeBalancesAtDate(todayISO())[accKey(owner,'corrente')] || 0; }
function renderBankSync(){
  const card = document.getElementById('bank-sync-card'); if(!card) return;
  const ownerSel = document.getElementById('bs-owner'); const owner = (ownerSel && !isSingleUser()) ? ownerSel.value : 'afonso';
  const real = parseFloat(document.getElementById('bs-real').value);
  const app = bankSyncAppBalance(owner);
  const info = document.getElementById('bs-info');
  let txt = `Saldo na app: <strong>${fmtMoney(app)}</strong>`;
  if(!isNaN(real)){
    const diff = real - app;
    txt += Math.abs(diff) < 0.005 ? ' · já está igual ao banco ✓' : ` · diferença: <strong style="color:${diff>0?'var(--income)':'var(--expense)'}">${diff>0?'+':'−'} ${fmtMoney(Math.abs(diff))}</strong> (${diff>0?'receita':'despesa'} "Acerto ao banco")`;
  }
  info.innerHTML = txt;
}
document.getElementById('bs-owner').addEventListener('change', renderBankSync);
document.getElementById('bs-real').addEventListener('input', renderBankSync);
document.getElementById('bs-apply').addEventListener('click', ()=>{
  const owner = isSingleUser() ? 'afonso' : document.getElementById('bs-owner').value;
  const real = parseFloat(document.getElementById('bs-real').value);
  if(isNaN(real)){ showToast('Escreve o saldo que tens no banco.'); return; }
  const diff = Math.round((real - bankSyncAppBalance(owner))*100)/100;
  if(Math.abs(diff) < 0.005){ showToast('A app já está igual ao banco.'); return; }
  const isIn = diff > 0;
  snapUndo();
  state.entries.push({ id: uid(), type: isIn ? 'receita' : 'despesa', date: todayISO(), owner, category: isIn ? 'Acerto' : 'acerto',
    amount: Math.abs(diff), desc: 'Acerto ao banco', essential: false, immediate: isIn ? true : undefined,
    excludeFromBudget: isIn ? undefined : true, bankAdjust: true });
  document.getElementById('bs-real').value = '';
  saveState(); renderAll(); showToast('Acertado com o banco: ' + (isIn ? '+' : '−') + ' ' + fmtMoney(Math.abs(diff)), true);
});

document.getElementById('filter-tipo').addEventListener('change', renderTransacoes);
document.getElementById('filter-quem').addEventListener('change', renderTransacoes);
document.getElementById('cat-trend-select').addEventListener('change', renderCategoryTrend);
document.getElementById('cat-trend-compare').addEventListener('change', renderCategoryTrend);

/* ======================= FORM HANDLERS: RECORRÊNCIAS ======================= */
document.getElementById('r-kind').addEventListener('change', updateRecQuemOptions);
document.getElementById('r-quem').addEventListener('change', updateRecFormVisibility);
document.getElementById('r-categoria').addEventListener('change', ()=>{
  const sel = document.getElementById('r-categoria');
  if(sel.value === '__new__'){
    openNewCategoryModal(document.getElementById('r-kind').value === 'receita' ? 'receita' : 'despesa', 'r-categoria');
    return;
  }
  if(document.getElementById('r-kind').value === 'despesa'){
    document.getElementById('r-essencial').checked = ESSENTIAL_DEFAULT.has(sel.value) || state.customCategoryType[sel.value] === 'bill';
    if(SPLIT_DEFAULT_CATEGORIES.has(sel.value)){
      document.getElementById('r-quem').value = 'conjunto';
      updateRecFormVisibility();
    }
  }
});
document.getElementById('r-split-type').addEventListener('change', ()=>{
  document.getElementById('r-split-pct-wrap').style.display = document.getElementById('r-split-type').value === 'percentagem' ? 'flex' : 'none';
});
document.getElementById('r-split-pct').addEventListener('input', ()=>{
  const pa = Math.min(100, Math.max(0, Number(document.getElementById('r-split-pct').value)||0));
  document.getElementById('r-split-pct-hint').textContent = `${OWNER_LABEL.leonor} fica com ${100-pa}%`;
});
document.getElementById('r-inicio').value = monthKey(new Date());
updateRecQuemOptions();

let editingRecurringId = null;
function startEditRecurring(id){
  const tpl = state.recurring.find(t=>t.id===id);
  if(!tpl) return;
  editingRecurringId = id;
  document.getElementById('r-nome').value = tpl.name;
  document.getElementById('r-kind').value = tpl.kind; document.getElementById('r-kind').dispatchEvent(new Event('change'));
  document.getElementById('r-quem').value = tpl.owner; document.getElementById('r-quem').dispatchEvent(new Event('change'));
  if(tpl.kind !== 'transferencia') document.getElementById('r-categoria').value = tpl.category || '';
  document.getElementById('r-essencial').checked = !!tpl.essential;
  document.getElementById('r-banco').value = tpl.banco || '';
  if(tpl.kind === 'despesa' && tpl.owner === 'conjunto'){
    document.getElementById('r-split-type').value = tpl.splitType || 'igual';
    document.getElementById('r-split-pct').value = tpl.splitPercentAfonso || 50;
    document.getElementById('r-payer').value = tpl.payer || 'afonso';
  }
  if(tpl.kind === 'transferencia') document.getElementById('r-para-tipo').value = tpl.paraTipo || 'poupanca';
  document.getElementById('r-valor').value = tpl.amount;
  document.getElementById('r-inicio').value = tpl.startMonth;
  document.getElementById('r-proximo-mes').checked = !!tpl.forNextMonth;
  updateRecFormVisibility(tpl.category);
  document.getElementById('form-recorrente-title').textContent = 'A editar recorrência';
  document.getElementById('form-recorrente-submit').textContent = 'Guardar alterações';
  document.getElementById('form-recorrente-cancel').style.display = 'inline-block';
  document.getElementById('form-recorrente').scrollIntoView({behavior:'smooth', block:'start'});
}
function cancelEditRecurring(){
  editingRecurringId = null;
  document.getElementById('form-recorrente-title').textContent = 'Nova recorrência mensal';
  document.getElementById('form-recorrente-submit').textContent = 'Criar recorrência';
  document.getElementById('form-recorrente-cancel').style.display = 'none';
  document.getElementById('form-recorrente').reset();
  updateRecQuemOptions();
  updateRecFormVisibility();
}
document.getElementById('form-recorrente-cancel').addEventListener('click', cancelEditRecurring);

document.getElementById('form-recorrente').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const nome = document.getElementById('r-nome').value.trim();
  const kind = document.getElementById('r-kind').value;
  const quem = document.getElementById('r-quem').value;
  const categoria = document.getElementById('r-categoria').value;
  const essencial = document.getElementById('r-essencial').checked;
  const banco = document.getElementById('r-banco').value;
  const splitType = document.getElementById('r-split-type').value;
  const splitPct = parseFloat(document.getElementById('r-split-pct').value) || 50;
  const paraTipo = document.getElementById('r-para-tipo').value;
  const payer = document.getElementById('r-payer').value;
  const valor = parseFloat(document.getElementById('r-valor').value);
  const inicio = document.getElementById('r-inicio').value;
  const proximoMes = document.getElementById('r-proximo-mes').checked;

  if(!nome || !inicio || isNaN(valor) || valor <= 0){ showToast('Preenche o nome, o mês de início e o valor.'); return; }

  if(editingRecurringId){
    const tpl = state.recurring.find(t=>t.id===editingRecurringId);
    if(tpl){
      tpl.name = nome; tpl.kind = kind; tpl.owner = quem;
      tpl.category = kind==='transferencia' ? undefined : categoria;
      tpl.essential = kind==='despesa' ? essencial : false;
      tpl.banco = banco || undefined;
      tpl.splitType = (kind==='despesa' && quem==='conjunto') ? splitType : undefined;
      tpl.splitPercentAfonso = (kind==='despesa' && quem==='conjunto') ? splitPct : undefined;
      tpl.payer = (kind==='despesa' && quem==='conjunto') ? payer : undefined;
      tpl.paraTipo = kind==='transferencia' ? paraTipo : undefined;
      tpl.forNextMonth = proximoMes;
      tpl.amount = valor;
      tpl.startMonth = inicio;
    }
    saveState();
    cancelEditRecurring();
    renderAll();
    showToast('Recorrência atualizada — o mês em curso ajusta-se sozinho; meses passados mantêm-se como estavam.');
    return;
  }

  state.recurring.push({
    id: uid(), name: nome, kind, owner: quem,
    category: kind==='transferencia' ? undefined : categoria,
    essential: kind==='despesa' ? essencial : false,
    banco: banco || undefined,
    splitType: (kind==='despesa' && quem==='conjunto') ? splitType : undefined,
    splitPercentAfonso: (kind==='despesa' && quem==='conjunto') ? splitPct : undefined,
    payer: (kind==='despesa' && quem==='conjunto') ? payer : undefined,
    paraTipo: kind==='transferencia' ? paraTipo : undefined,
    forNextMonth: proximoMes,
    amount: valor, startMonth: inicio, active: true, skippedMonths: [], overrides: {}
  });
  saveState();
  document.getElementById('r-nome').value = '';
  document.getElementById('r-valor').value = '';
  document.getElementById('r-proximo-mes').checked = false;
  renderAll();
  showToast('Recorrência criada — os meses em falta até hoje foram gerados automaticamente.');
});

document.getElementById('form-override').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const tplId = document.getElementById('ov-template').value;
  const mes = document.getElementById('ov-mes').value;
  const valor = parseFloat(document.getElementById('ov-valor').value);
  if(!tplId){ showToast('Cria primeiro uma recorrência.'); return; }
  if(!mes || isNaN(valor) || valor < 0){ showToast('Verifica o mês e o valor.'); return; }
  const tpl = state.recurring.find(t=>t.id===tplId);
  if(!tpl) return;
  tpl.overrides = tpl.overrides || {};
  tpl.overrides[mes] = valor;
  const entry = state.entries.find(e=>e.templateId===tplId && e.date.slice(0,7)===mes);
  if(entry) entry.amount = valor;
  const transfer = state.transfers.find(t=>t.templateId===tplId && t.date.slice(0,7)===mes);
  if(transfer) transfer.amount = valor;
  saveState();
  document.getElementById('ov-valor').value = '';
  renderAll();
  showToast('Exceção definida para esse mês.');
});

/* ======================= FORM HANDLERS: TRANSFERÊNCIAS ======================= */
document.getElementById('x-data').value = lastDateISO();
populateTransferSelects();
setTimeout(()=>{ try{ refreshXSubs(); }catch(e){} },0);

document.getElementById('btn-save-initial').addEventListener('click', ()=>{
  ALL_ACCOUNT_KEYS.forEach(k=>{
    const el = document.getElementById('init-' + k.replace('_','-'));
    state.initial[k] = parseFloat(el.value) || 0;
  });
  saveState(); renderAll(); showToast('Saldos iniciais guardados.');
});

function refreshXSubs(){
  [['x-de','x-de-sub'],['x-para','x-para-sub']].forEach(([a,b])=>{
    const sel=document.getElementById(a), sub=document.getElementById(b); if(!sel||!sub) return;
    const [o,t]=(sel.value||'').split('_');
    if(t==='investimento'){
      const ps=(state.investmentProducts||[]).filter(p=>p.owner===o && !p.inSavings && p.type!=='Depósito a prazo' && p.type!=='Certificados de Aforro');
      if(!ps.length){ sub.style.display='none'; sub.innerHTML=''; return; }
      const keep=sub.value;
      sub.innerHTML=ps.map(p=>`<option value="p:${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.type)}) - ${fmtMoney(Number(p.currentValue)||0)}</option>`).join('')+'<option value="">Sem produto (Investimentos em geral)</option>';
      if(keep!==undefined && [...sub.options].some(op=>op.value===keep)) sub.value=keep;
      sub.style.display=''; return;
    }
    if(t!=='poupanca'){ sub.style.display='none'; sub.innerHTML=''; return; }
    const rows=savingsBreakdown(o).rows;
    if(rows.length<2 && !(state.savingsSubs||[]).some(x=>x.owner===o) && !rows.some(r=>r.kind==='prod')){ sub.style.display='none'; sub.innerHTML=''; return; }
    const keep=sub.value;
    sub.innerHTML=rows.map(r=>`<option value="${r.id}">${escapeHtml(r.name)} - ${fmtMoney(r.amount)}</option>`).join('');
    if(rows.some(r=>r.id===keep)) sub.value=keep;
    sub.style.display='';
  });
}
['x-de','x-para'].forEach(id=>document.getElementById(id).addEventListener('change', refreshXSubs));
['x-de-sub','x-para-sub'].forEach(id=>document.getElementById(id).addEventListener('change', ()=>updateXPreview()));
function updateXPreview(){
  const el = document.getElementById('x-preview'); if(!el) return;
  const de = document.getElementById('x-de'), para = document.getElementById('x-para'), v = parseFloat(document.getElementById('x-valor').value);
  if(!de.value || !para.value) { el.textContent = ''; return; }
  { const a=document.getElementById('x-de-sub'), b=document.getElementById('x-para-sub'); if(de.value===para.value && a.style.display!=='none' && a.value!==b.value){ el.innerHTML='Mover <strong>'+(isNaN(v)?'':fmtMoney(v))+'</strong> entre contas de poupança.'; return; } }
  if(de.value === para.value){ el.textContent = 'Escolhe contas diferentes em "De" e "Para".'; return; }
  const dt = de.options[de.selectedIndex].text, pt = para.options[para.selectedIndex].text;
  el.innerHTML = isNaN(v) || v<=0 ? `De <strong>${dt}</strong> para <strong>${pt}</strong> — indica o valor.` : `Vais mover <strong>${fmtMoney(v)}</strong> de <strong>${dt}</strong> para <strong>${pt}</strong>.`;
}
['x-de','x-para','x-valor'].forEach(id=>{ const e = document.getElementById(id); e.addEventListener('input', updateXPreview); e.addEventListener('change', updateXPreview); });
document.getElementById('form-transferencia').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const data = document.getElementById('x-data').value;
  const de = document.getElementById('x-de').value;
  const para = document.getElementById('x-para').value;
  const valor = parseFloat(document.getElementById('x-valor').value);
  const desc = document.getElementById('x-desc').value.trim();
  const dsub = document.getElementById('x-de-sub'), psub = document.getElementById('x-para-sub');
  const fromSub = dsub.style.display!=='none' ? dsub.value : undefined, toSub = psub.style.display!=='none' ? psub.value : undefined;
  if(de === para && !(fromSub && toSub && fromSub!==toSub)){ showToast('A conta de origem e destino têm de ser diferentes.'); return; }
  if(!data || isNaN(valor) || valor <= 0){ showToast('Verifica a data e o valor introduzidos.'); return; }
  const [fromOwner, fromType] = de.split('_');
  const [toOwner, toType] = para.split('_');
  const transfer = { id: uid(), date:data, fromOwner, fromType, toOwner, toType, amount:valor, desc };
  if(fromSub) transfer.fromSub = fromSub; if(toSub) transfer.toSub = toSub;
  state.transfers.push(transfer); rememberDate(transfer.date);
  if(fromSub && String(fromSub).indexOf('p:')===0 && (fromType==='poupanca'||fromType==='investimento')){ const pr=state.investmentProducts.find(x=>'p:'+x.id===fromSub); if(pr){ pr.currentValue=Math.max(0,(Number(pr.currentValue)||0)-valor); transfer.prodAdj=true; } }
  saveState();
  document.getElementById('x-valor').value = '';
  document.getElementById('x-desc').value = '';
  document.getElementById('x-data').value = lastDateISO();
  renderAll(); refreshXSubs();
  showToast('Transferência adicionada.');
  checkSavingsCongrats(transfer);
});

function checkSavingsCongrats(transfer){
  if(transfer.fromOwner !== transfer.toOwner) return;
  if(transfer.fromType !== 'corrente') return;
  if(transfer.toType !== 'poupanca' && transfer.toType !== 'investimento') return;
  const owner = transfer.fromOwner;
  const mKey = transfer.date.slice(0,7);
  if(mKey !== monthKey(new Date())) return;
  const advice = computeSavingsAdvice(owner);
  const recommended = Math.max(0, advice.recommended);
  if(recommended <= 0) return;
  if(advice.actualSaved < recommended) return;
  state.savingsCongrats[owner] = state.savingsCongrats[owner] || {};
  if(state.savingsCongrats[owner][mKey]) return;
  state.savingsCongrats[owner][mKey] = true;
  saveState();
  document.getElementById('congrats-modal-text').innerHTML =
    `<strong>${OWNER_LABEL[owner]}</strong> já colocou <strong>${fmtMoney(advice.actualSaved)}</strong> nas poupanças/investimentos este mês — mais do que o recomendado (${fmtMoney(recommended)}). Excelente trabalho! `;
  document.getElementById('congrats-modal').classList.add('show');
}
document.getElementById('congrats-ok').addEventListener('click', ()=>{
  document.getElementById('congrats-modal').classList.remove('show');
});

/* ======================= FORM HANDLERS: DESPESAS FUTURAS ======================= */
updateFuturaQuemOptions();
populateFuturaCategorySelect();
document.getElementById('f-categoria').addEventListener('change', ()=>{
  if(document.getElementById('f-categoria').value === '__new__'){
    openNewCategoryModal('futuras', 'f-categoria');
  }
});
document.getElementById('f-quem').addEventListener('change', toggleFuturaSplitWrap);
document.getElementById('f-split-type').addEventListener('change', ()=>{
  document.getElementById('f-split-pct-wrap').style.display = document.getElementById('f-split-type').value === 'percentagem' ? 'flex' : 'none';
});
document.getElementById('f-split-pct').addEventListener('input', ()=>{
  const pa = Math.min(100, Math.max(0, Number(document.getElementById('f-split-pct').value)||0));
  document.getElementById('f-split-pct-hint').textContent = `${OWNER_LABEL.leonor} fica com ${100-pa}%`;
});
let editingFutureId = null;
function startEditFuture(id){
  const f = state.future.find(x=>x.id===id);
  if(!f) return;
  editingFutureId = id;
  document.getElementById('f-nome').value = f.name;
  document.getElementById('f-quem').value = f.owner; document.getElementById('f-quem').dispatchEvent(new Event('change'));
  document.getElementById('f-categoria').value = f.category;
  if(f.owner === 'conjunto'){
    document.getElementById('f-split-type').value = f.splitType || 'igual';
    document.getElementById('f-split-pct').value = f.splitPercentAfonso || 50;
  }
  document.getElementById('f-mes').value = f.month;
  document.getElementById('f-mes-btn').textContent = monthLabel(f.month);
  document.getElementById('f-valor').value = f.amount;
  document.getElementById('f-conta').value = f.account;
  allocRows = futAllocs(f).map(a=>({ pid:a.pid, mode:a.mode||'parte', amount:a.amount }));
  document.getElementById('f-monthly').value = f.monthly || '';
  document.getElementById('f-monthly-l').value = f.monthlyL || '';
  refreshAllocUI();
  document.getElementById('form-futura-title').textContent = 'A editar despesa futura';
  document.getElementById('form-futura-submit').textContent = 'Guardar alterações';
  document.getElementById('form-futura-cancel').style.display = 'inline-block';
  document.getElementById('futura-form-card').style.display = '';
  document.getElementById('form-futura').scrollIntoView({behavior:'smooth', block:'start'});
}
function cancelEditFuture(){
  editingFutureId = null;
  document.getElementById('form-futura-title').textContent = 'Novo plano';
  document.getElementById('form-futura-submit').textContent = 'Adicionar despesa futura';
  document.getElementById('form-futura-cancel').style.display = 'none';
  document.getElementById('form-futura').reset();
  allocRows = []; refreshAllocUI();
  document.getElementById('f-mes').value = '';
  document.getElementById('f-mes-btn').textContent = 'Escolher mês';
  document.getElementById('futura-form-card').style.display = 'none';
}
document.getElementById('form-futura-cancel').addEventListener('click', cancelEditFuture);
document.getElementById('f-alloc-add').addEventListener('click', allocAdd);
document.getElementById('f-alloc-list').addEventListener('click', ev=>{
  const b = ev.target.closest('[data-a]'); if(!b) return;
  const i = parseInt(b.closest('.alloc-row').dataset.i,10), r = allocRows[i]; if(!r) return;
  const a = b.dataset.a;
  if(a==='del'){ allocRows.splice(i,1); }
  else if(a==='all'){ r.mode='tudo'; }
  else if(a==='part'){ r.mode='parte'; const p=state.investmentProducts.find(x=>x.id===r.pid); if(p && !r.amount) r.amount = Math.min(ivAvailable(p, editingFutureId), parseFloat(document.getElementById('f-valor').value)||Infinity); }
  else return;
  refreshAllocUI();
});
document.getElementById('f-alloc-list').addEventListener('change', ev=>{
  const b = ev.target.closest('[data-a]'); if(!b) return;
  const i = parseInt(b.closest('.alloc-row').dataset.i,10), r = allocRows[i]; if(!r) return;
  if(b.dataset.a==='prod'){ r.pid = b.value; r.mode = null; r.amount = 0; refreshAllocUI(); }
  else if(b.dataset.a==='amt'){ r.amount = parseFloat(b.value)||0; }
});

document.getElementById('form-futura').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const nome = document.getElementById('f-nome').value.trim();
  const quem = document.getElementById('f-quem').value;
  const categoria = document.getElementById('f-categoria').value;
  const splitType = document.getElementById('f-split-type').value;
  const splitPct = parseFloat(document.getElementById('f-split-pct').value) || 50;
  const mes = document.getElementById('f-mes').value;
  const valor = parseFloat(document.getElementById('f-valor').value);
  const conta = document.getElementById('f-conta').value;
  if(!nome || !mes || isNaN(valor) || valor <= 0){ showToast('Preenche o nome, o mês e o valor.'); return; }

  if(editingFutureId){
    const f = state.future.find(x=>x.id===editingFutureId);
    if(f){
      f.name = nome; f.owner = quem; f.category = categoria; f.month = mes; f.amount = valor; f.account = conta;
      f.splitType = quem==='conjunto' ? splitType : undefined;
      f.splitPercentAfonso = quem==='conjunto' ? splitPct : undefined;
      { const al = futureAllocsFromForm(); f.allocs = al.length ? al : undefined; f.alloc = undefined; f.monthly = parseFloat(document.getElementById('f-monthly').value) || undefined; f.monthlyL = parseFloat(document.getElementById('f-monthly-l').value) || undefined; }
    }
    saveState();
    cancelEditFuture();
    renderAll();
    showToast('Despesa futura atualizada.');
    return;
  }

  state.future.push({
    id: uid(), name:nome, owner: quem, category:categoria, month:mes, amount:valor, account:conta,
    splitType: quem==='conjunto' ? splitType : undefined,
    splitPercentAfonso: quem==='conjunto' ? splitPct : undefined,
    allocs: (()=>{ const al = futureAllocsFromForm(); return al.length ? al : undefined; })(),
    monthly: parseFloat(document.getElementById('f-monthly').value) || undefined,
    monthlyL: parseFloat(document.getElementById('f-monthly-l').value) || undefined
  });
  saveState();
  allocRows = []; document.getElementById('f-monthly').value = ''; document.getElementById('f-monthly-l').value = ''; refreshAllocUI();
  document.getElementById('f-nome').value = '';
  document.getElementById('f-valor').value = '';
  document.getElementById('f-mes').value = '';
  document.getElementById('f-mes-btn').textContent = 'Escolher mês';
  renderAll();
  showToast('Despesa futura adicionada.');
});

/* ======================= MONTH PICKER (Despesas Futuras) ======================= */
let fMesPickerYear = new Date().getFullYear();
function renderFMesPickerGrid(){
  document.getElementById('f-mes-year-label').textContent = fMesPickerYear;
  const grid = document.getElementById('f-mes-grid');
  grid.innerHTML = '';
  monthNamesShort.forEach((label, idx)=>{
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.className = 'mp-month-btn';
    const mk = `${fMesPickerYear}-${String(idx+1).padStart(2,'0')}`;
    if(document.getElementById('f-mes').value === mk) btn.classList.add('selected');
    btn.addEventListener('click', ()=>{
      document.getElementById('f-mes').value = mk;
      document.getElementById('f-mes-btn').textContent = monthLabel(mk);
      document.getElementById('f-mes-panel').style.display = 'none';
    });
    grid.appendChild(btn);
  });
}
document.getElementById('f-mes-btn').addEventListener('click', (ev)=>{
  ev.stopPropagation();
  const panel = document.getElementById('f-mes-panel');
  const willShow = panel.style.display === 'none';
  if(willShow){
    const current = document.getElementById('f-mes').value;
    if(current) fMesPickerYear = parseInt(current.split('-')[0], 10);
    renderFMesPickerGrid();
  }
  panel.style.display = willShow ? 'block' : 'none';
});
document.getElementById('f-mes-prev').addEventListener('click', (ev)=>{ ev.stopPropagation(); fMesPickerYear--; renderFMesPickerGrid(); });
document.getElementById('f-mes-next').addEventListener('click', (ev)=>{ ev.stopPropagation(); fMesPickerYear++; renderFMesPickerGrid(); });
document.addEventListener('click', (ev)=>{
  const panel = document.getElementById('f-mes-panel');
  const btn = document.getElementById('f-mes-btn');
  if(panel && panel.style.display !== 'none' && !panel.contains(ev.target) && ev.target !== btn){
    panel.style.display = 'none';
  }
});

function initTopLevelFieldsFromState(){
  document.getElementById('proj-folga').value = state.settings.projectionFolgaPct;
  document.getElementById('proj-rate-poupanca').value = state.settings.returnRates.poupanca;
  document.getElementById('proj-rate-investimento').value = state.settings.returnRates.investimento;
  document.getElementById('config-nome-1').value = state.settings.ownerNames.afonso || '';
  document.getElementById('config-nome-2').value = state.settings.ownerNames.leonor || '';
}
initTopLevelFieldsFromState();
document.getElementById('proj-folga').addEventListener('change', (ev)=>{
  state.settings.projectionFolgaPct = Math.min(100, Math.max(0, parseFloat(ev.target.value) || 0));
  saveState();
  renderProjecoes();
});
document.getElementById('proj-rate-poupanca').addEventListener('change', (ev)=>{
  state.settings.returnRates.poupanca = Math.max(0, parseFloat(ev.target.value) || 0);
  saveState();
  renderProjecoes();
});
document.getElementById('proj-rate-investimento').addEventListener('change', (ev)=>{
  state.settings.returnRates.investimento = Math.max(0, parseFloat(ev.target.value) || 0);
  saveState();
  renderProjecoes();
});
['sim-inicial','sim-valor','sim-taxa','sim-anos'].forEach(id=>{
  document.getElementById(id).addEventListener('input', renderSimulador);
});
// Pré-preenche com dados reais como ponto de partida (só uma vez, ao abrir a app) — a pessoa
// pode mudar à vontade depois, sem que isso mexa em nada real.
(function prefillSimuladorComDadosReais(){
  const bal = currentBalances();
  const currentTotal = bal.afonso_poupanca + bal.leonor_poupanca + bal.afonso_investimento + bal.leonor_investimento;
  if(currentTotal > 0) document.getElementById('sim-inicial').value = Math.round(currentTotal);
  const mKeyNow = monthKey(new Date());
  const recurringInvestMonthly = state.recurring
    .filter(t => t.active && t.kind === 'transferencia' && t.paraTipo === 'investimento')
    .reduce((s,t) => s + templateAmountForMonth(t, mKeyNow), 0);
  if(recurringInvestMonthly > 0) document.getElementById('sim-valor').value = recurringInvestMonthly;
  const realRate = state.settings.returnRates && state.settings.returnRates.investimento;
  if(realRate != null && realRate > 0) document.getElementById('sim-taxa').value = realRate;
})();

/* ======================= FORM HANDLERS: INVESTIMENTOS ======================= */
document.getElementById('inv-form-cancel').addEventListener('click',()=>{ ivEditReset(); document.getElementById('inv-form-card').style.display='none'; });
document.getElementById('form-invest-produto').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const name = document.getElementById('inv-nome').value.trim();
  const type = document.getElementById('inv-tipo').value;
  const owner = document.getElementById('inv-quem').value;
  const currentValue = parseFloat(document.getElementById('inv-valor-atual').value) || 0;
  const monthlyContribution = parseFloat(document.getElementById('inv-contribuicao').value) || 0;
  const banco = document.getElementById('inv-banco').value.trim(), inSavings = document.getElementById('inv-poup').checked;
  const annualRate = parseFloat(document.getElementById('inv-taxa').value) || 0;
  if(!name || currentValue < 0){
    showToast('Escreve o nome do produto.');
    return;
  }
  if(window.__ivEdit){
    const p=state.investmentProducts.find(x=>x.id===window.__ivEdit);
    if(p){ ivEnsure(p); if(Math.abs(currentValue-(Number(p.currentValue)||0))>0.004) p.valueLog.push({date:todayISO(),value:currentValue}); const from=document.getElementById('inv-taxa-desde').value||todayISO();
      if(Math.abs(ivRateAt(p,from)-annualRate)>1e-9 || document.getElementById('inv-taxa-desde').value){ p.rates=p.rates.filter(x=>x.from!==from); p.rates.push({from,rate:annualRate}); }
      Object.assign(p,{name,type,owner,currentValue,monthlyContribution,bank:banco||undefined,inSavings}); p.annualRate=ivRateAt(p,todayISO()); }
    ivEditReset(); document.getElementById('inv-form-card').style.display='none'; ivSave('Produto atualizado.'); return;
  }
  const orig = (document.getElementById('inv-origem')||{}).value || 'existente';
  const destT = inSavings ? 'poupanca' : 'investimento';
  const willTr = currentValue>0 && ['corrente','poupanca','investimento'].indexOf(orig)>=0 && orig!==destT;
  const viaSync = willTr && type==='Depósito a prazo' && inSavings;
  const newP = { id: uid(), name, type, owner, currentValue: viaSync?0:currentValue, monthlyContribution, annualRate, rates:[{from:document.getElementById('inv-taxa-desde').value||todayISO(),rate:annualRate}], initialValue: viaSync?0:currentValue, startDate: todayISO(), contribs: [], valueLog: [], bank: banco||undefined, inSavings };
  state.investmentProducts.push(newP);
  if(willTr) ivSrcTransfer(newP, orig, currentValue, todayISO(), null);
  saveState();
  document.getElementById('inv-nome').value = '';
  document.getElementById('inv-valor-atual').value = ''; document.getElementById('inv-taxa-desde').value = '';
  document.getElementById('inv-contribuicao').value = '';
  document.getElementById('inv-form-card').style.display = 'none';
  renderAll();
  showToast('Produto adicionado.');
});

(function(){
  const A=document.getElementById('inv-taxa'), M=document.getElementById('inv-taxa-m'), T=document.getElementById('inv-tipo'), P=document.getElementById('inv-poup');
  const r4=v=>String(Math.round(v*10000)/10000);
  A.addEventListener('input',()=>{ const a=parseFloat(A.value); M.value = isNaN(a)?'':r4((Math.pow(1+a/100,1/12)-1)*100); });
  M.addEventListener('input',()=>{ const m=parseFloat(M.value); A.value = isNaN(m)?'':r4((Math.pow(1+m/100,12)-1)*100); });
  T.addEventListener('change',()=>{ if(T.value==='Depósito a prazo') P.checked=true; });
})();
document.getElementById('desired-savings-save').addEventListener('click', ()=>{
  const a = document.getElementById('desired-savings-afonso').value;
  const l = document.getElementById('desired-savings-leonor').value;
  state.settings.desiredMonthlySavings.afonso = a === '' ? null : Math.max(0, parseFloat(a)||0);
  state.settings.desiredMonthlySavings.leonor = l === '' ? null : Math.max(0, parseFloat(l)||0);
  saveState();
  document.getElementById('inv-desired-card').style.display = 'none';
  renderAll();
  showToast('Guardado.');
});

// Calculadora de ganhos/perdas — independente do resto da app (não conta para o património
// nem para os produtos de investimento), mas cada cálculo fica guardado no seu próprio
// histórico, para poderes ver a evolução ao longo do tempo, por categoria.
document.getElementById('calc-ganhos-data-atual').value = todayISO();
function renderGainLossChart(){
  const container = document.getElementById('calc-ganhos-chart');
  const mode = document.getElementById('calc-ganhos-chart-mode').value;
  if(state.gainLossHistory.length === 0){
    container.innerHTML = '<div class="empty">Ainda não guardaste nenhum cálculo.</div>';
    return;
  }
  const groupKey = mode === 'categoria' ? 'categoria' : 'nome';
  const groups = {};
  state.gainLossHistory.forEach(r => {
    const g = (groups[r[groupKey]] ||= { points: [], earliestInicial: null });
    g.points.push({ date: r.dataAtual, value: r.valorAtual });
    if(r.dataInicial && (!g.earliestInicial || r.dataInicial < g.earliestInicial.date)){
      g.earliestInicial = { date: r.dataInicial, value: r.valorInicial };
    }
  });
  const colors = ['var(--afonso)','var(--leonor)','var(--savings)','var(--invest)','#C99A5B','#8E7CC3','#5B9BC9','#C95B8B'];
  const series = Object.keys(groups).sort().map((key, i) => {
    const g = groups[key];
    // O gráfico começa sempre no valor inicial investido (o ponto de partida mais antigo
    // registado), e só depois soma os pontos de "valor atual" ao longo do tempo.
    let points = g.points.slice();
    if(g.earliestInicial && !points.some(p => p.date === g.earliestInicial.date)){
      points = [g.earliestInicial, ...points];
    }
    return { color: colors[i % colors.length], key, points };
  });
  const singlePointKeys = series.filter(s => new Set(s.points.map(p=>p.date)).size < 2).map(s => s.key);
  const dates = [...new Set(series.flatMap(s=>s.points.map(p=>p.date)))].sort();
  const fmtD = d => { const [y,m,dd]=d.split('-'); return dd+'/'+m+'/'+y; };
  const gColors = ['#3d6f8e','#b0627f','#1f8a5c','#C99A5B','#8E7CC3','#5B9BC9','#C95B8B','#7a8a99'];
  const hs = series.map((s,i)=>({ name: escapeHtml(s.key)+(new Set(s.points.map(p=>p.date)).size<2?' (só 1 data)':''), tipName: escapeHtml(s.key), color: gColors[i%gColors.length],
    values: dates.map(d=>{ const hits=s.points.filter(p=>p.date===d); return hits.length ? Number(hits[hits.length-1].value) : null; }) }));
  let note = '';
  if(singlePointKeys.length > 0){
    note = `<p class="helptext" style="margin-top:10px;">${escapeHtml(singlePointKeys.join(', '))} só ${singlePointKeys.length===1?'tem':'têm'} valores numa única data até agora — para aparecer como linha, guarda outro cálculo noutra data.</p>`;
  }
  drawHoverChart(container, { labels: dates.map(fmtD), series: hs, connectGaps:true, dots:true, note });
}
document.getElementById('calc-ganhos-chart-mode').addEventListener('change', renderGainLossChart);

/* ======================= FORM HANDLERS: PAINÉIS SOLARES ======================= */
function solarDiasEntre(ini, fim){
  if(!ini || !fim) return null;
  const d = Math.round((new Date(fim+'T00:00:00') - new Date(ini+'T00:00:00'))/86400000) + 1;
  return d > 0 ? d : null;
}
function updateSolarDiasHint(){
  const d = solarDiasEntre(document.getElementById('solar-inicio').value, document.getElementById('solar-fim').value);
  document.getElementById('solar-dias-hint').textContent = d ? d+' dias de produção' : '';
}
['solar-inicio','solar-fim'].forEach(id => document.getElementById(id).addEventListener('change', updateSolarDiasHint));
document.getElementById('solar-custo-save').addEventListener('click', ()=>{
  state.solar.custoInstalacao = Math.max(0, parseFloat(document.getElementById('solar-custo').value) || 0);
  state.solar.dataInstalacao = document.getElementById('solar-data-install').value || '';
  document.getElementById('solar-cost-card').style.display = 'none';
  saveState();
  renderSolarAll();
  showToast('Instalação guardada.');
});
document.getElementById('solar-form-cancel').addEventListener('click', cancelEditSolar);
document.getElementById('form-solar').addEventListener('submit', (ev)=>{
  ev.preventDefault();
  const inicio = document.getElementById('solar-inicio').value;
  const fim = document.getElementById('solar-fim').value;
  const mes = fim ? fim.slice(0,7) : '';
  const dias = solarDiasEntre(inicio, fim);
  const kwhProduzidos = parseFloat(document.getElementById('solar-kwh-produzidos').value);
  const kwhVendidos = parseFloat(document.getElementById('solar-kwh-vendidos').value);
  const precoVenda = parseFloat(document.getElementById('solar-preco-venda').value);
  const precoCompra = parseFloat(document.getElementById('solar-preco-compra').value);
  const kwhComprados = parseFloat(document.getElementById('solar-kwh-comprados').value);
  const autoRaw = document.getElementById('solar-kwh-autoconsumo').value;
  const kwhAutoconsumo = autoRaw === '' ? null : parseFloat(autoRaw);
  const kwhUsadosRaw = document.getElementById('solar-kwh-usados').value;
  const kwhUsados = kwhUsadosRaw === '' ? null : parseFloat(kwhUsadosRaw);
  if(!inicio || !fim || !dias){
    showToast('Escolhe o início e o fim do período (o fim não pode ser antes do início).'); return;
  }
  if(!mes || isNaN(kwhProduzidos) || isNaN(kwhVendidos) || isNaN(precoVenda) || isNaN(precoCompra) || isNaN(kwhComprados)){
    showToast('Preenche todos os campos.'); return;
  }
  if(kwhAutoconsumo != null && (isNaN(kwhAutoconsumo) || kwhAutoconsumo > kwhProduzidos)){
    showToast('Os kWh consumidos da produção não podem ser mais do que os produzidos.'); return;
  }
  if(kwhVendidos > kwhProduzidos){
    showToast('Os kWh vendidos não podem ser mais do que os produzidos.'); return;
  }
  if(editingSolarId){
    const r = state.solar.registos.find(x=>x.id===editingSolarId);
    if(r){ r.mes=mes; r.inicio=inicio; r.fim=fim; r.dias=dias; r.kwhProduzidos=kwhProduzidos; r.kwhVendidos=kwhVendidos; r.precoVenda=precoVenda; r.precoCompra=precoCompra; r.kwhComprados=kwhComprados; r.kwhUsados=kwhUsados; r.kwhAutoconsumo=kwhAutoconsumo;  solarAttach(r); }
    saveState();
    cancelEditSolar();
    renderSolarAll();
    showToast('Registo atualizado.');
    return;
  }
  const recNew = { id: uid(), mes, inicio, fim, dias, kwhProduzidos, kwhVendidos, precoVenda, precoCompra, kwhComprados, kwhUsados, kwhAutoconsumo }; solarAttach(recNew); state.solar.registos.push(recNew);
  saveState();
  document.getElementById('form-solar').reset();
  document.getElementById('solar-dias-hint').textContent = '';
  document.getElementById('solar-form-card').style.display = 'none';
  renderSolarAll();
  showToast('Registo adicionado.');
});
function renderGainLossHistory(){
  const container = document.getElementById('calc-ganhos-historico');
  if(state.gainLossHistory.length === 0){
    container.innerHTML = '<div class="empty">Ainda não guardaste nenhum cálculo.</div>';
    return;
  }
  const byCategory = {};
  state.gainLossHistory.forEach(r => { (byCategory[r.categoria] ||= []).push(r); });
  let html = '';
  Object.keys(byCategory).sort().forEach(cat=>{
    const items = byCategory[cat].slice().sort((a,b)=> b.dataAtual.localeCompare(a.dataAtual));
    html += `<div style="margin-bottom:18px;"><div class="card-title" style="margin-bottom:8px;">${escapeHtml(cat)}</div>`;
    html += `<table><thead><tr><th>Nome</th><th>Data</th><th style="text-align:right;">Inicial</th><th style="text-align:right;">Atual</th><th style="text-align:right;">Ganho/Perda</th><th></th></tr></thead><tbody>`;
    items.forEach(r=>{
      const sign = r.ganhoAbs >= 0 ? '+' : '';
      html += `<tr>
        <td>${escapeHtml(r.nome)}</td>
        <td>${formatDatePT(r.dataAtual)}</td>
        <td class="num">${fmtMoney(r.valorInicial)}</td>
        <td class="num">${fmtMoney(r.valorAtual)}</td>
        <td class="num ${r.ganhoAbs>=0?'pos':'neg'}">${sign}${fmtMoney(r.ganhoAbs)} (${sign}${r.ganhoPct.toFixed(2).replace('.', ',')}%)</td>
        <td><div class="row-actions"><button class="icon-btn" data-del-gainloss="${r.id}">✕</button></div></td>
      </tr>`;
    });
    html += '</tbody></table></div>';
  });
  container.innerHTML = html;
  container.querySelectorAll('[data-del-gainloss]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      state.gainLossHistory = state.gainLossHistory.filter(r=>r.id !== btn.getAttribute('data-del-gainloss'));
      saveState();
      renderGainLossHistory();
      renderGainLossChart();
      showToast('Removido do histórico.');
    });
  });
}
document.getElementById('calc-ganhos-btn').addEventListener('click', ()=>{
  const nome = document.getElementById('calc-ganhos-nome').value.trim() || 'Este investimento';
  const categoria = document.getElementById('calc-ganhos-tipo').value;
  const dataInicial = document.getElementById('calc-ganhos-data-inicial').value;
  const dataAtual = document.getElementById('calc-ganhos-data-atual').value || todayISO();
  const inicial = parseFloat(document.getElementById('calc-ganhos-valor-inicial').value);
  const atual = parseFloat(document.getElementById('calc-ganhos-valor-atual').value);
  const container = document.getElementById('calc-ganhos-result');
  if(isNaN(inicial) || inicial <= 0 || isNaN(atual)){
    container.innerHTML = '<div class="empty">Preenche o valor inicial e o valor atual.</div>';
    return;
  }
  const ganhoAbs = atual - inicial;
  const ganhoPct = (ganhoAbs/inicial)*100;
  const sign = ganhoAbs >= 0 ? '+' : '';
  container.innerHTML = `
    <div class="grid grid-2">
      <div class="stat"><div class="lbl">${escapeHtml(nome)} — ganho/perda</div><div class="val ${ganhoAbs>=0?'pos':'neg'}">${sign}${fmtMoney(ganhoAbs)}</div></div>
      <div class="stat"><div class="lbl">Em percentagem</div><div class="val ${ganhoAbs>=0?'pos':'neg'}">${sign}${ganhoPct.toFixed(2).replace('.', ',')}%</div></div>
    </div>
  `;
  state.gainLossHistory.push({
    id: uid(), nome, categoria, dataInicial, dataAtual, valorInicial: inicial, valorAtual: atual, ganhoAbs, ganhoPct
  });
  saveState();
  renderGainLossHistory();
  renderGainLossChart();
});

/* ======================= FORM HANDLERS: CRÉDITO HABITAÇÃO ======================= */
document.getElementById('cred-save-loan').addEventListener('click', ()=>{
  state.mortgage.principalInicial = parseFloat(document.getElementById('cred-divida-inicial').value) || 0;
  const dataInicioRaw = document.getElementById('cred-data-inicio').value;
  state.mortgage.dataInicio = /^\d{4}-\d{2}$/.test(dataInicioRaw) ? dataInicioRaw : monthKey(new Date());
  state.mortgage.houseValue = parseFloat(document.getElementById('cred-valor-casa').value) || 0;
  state.mortgage.rate = parseFloat(document.getElementById('cred-taxa').value) || 0;
  state.mortgage.installment = parseFloat(document.getElementById('cred-prestacao').value) || 0;
  state.mortgage.idadeAfonso = parseFloat(document.getElementById('cred-idade-afonso').value) || 0;
  state.mortgage.idadeLeonor = parseFloat(document.getElementById('cred-idade-leonor').value) || 0;
  state.mortgage.payer = document.getElementById('cred-payer').value || 'afonso';
  saveState();
  renderCredito();
  showToast('Dados do empréstimo guardados.');
});
document.getElementById('cred-save-base').addEventListener('click', ()=>{
  state.mortgage.baseAfonso = Math.max(0, parseFloat(document.getElementById('cred-base-afonso').value) || 0);
  state.mortgage.baseLeonor = Math.max(0, parseFloat(document.getElementById('cred-base-leonor').value) || 0);
  saveState();
  renderCredito();
  showToast('Base mensal guardada.');
});

// --- 3 sliders (Poupança / Produtos / Amortização) que somam sempre 100% ---
// Regra: arrastar a Poupança redistribui Produtos+Amortização entre si, na mesma proporção que já
// tinham. Arrastar Produtos ou Amortização troca só entre os dois — a Poupança nunca é tocada por
// esse arrasto, só quando é ela própria a ser arrastada.
function updatePctSliderUI(){
  const _e = effPcts(); const p = _e.p, r = _e.r, a = _e.a;
  const set = (id, val) => {
    const el = document.getElementById(id);
    el.value = Math.round(val);
    el.style.setProperty('--pct', Math.round(val) + '%');
  };
  set('cred-pct-poupanca', p);
  set('cred-pct-produtos', r);
  set('cred-pct-amortizacao', a);
  document.getElementById('cred-pct-poupanca-label').textContent = Math.round(p) + '%';
  document.getElementById('cred-pct-produtos-label').textContent = Math.round(r) + '%';
  document.getElementById('cred-pct-amortizacao-label').textContent = Math.round(a) + '%';
  try{ updateSplitBar(); }catch(e){}
}
function updateSplitBar(){
  const bar = document.getElementById('split-bar'); if(!bar) return;
  const _e = effPcts(); const p = Math.round(_e.p), r = Math.round(_e.r), a = Math.max(0, 100 - p - r);
  const _cr = featOn('credito');
  { const h2 = document.getElementById('split-h2'); if(h2) h2.style.display = _cr ? '' : 'none'; const sa = bar.querySelector('[data-seg="a"]'); if(sa) sa.style.display = _cr ? 'flex' : 'none'; const sr = bar.querySelector('[data-seg="r"]'); if(sr) sr.style.borderRadius = _cr ? '0' : '0 14px 14px 0'; }
  const segs = { p, r, a }, names = { p:'Poupança', r:'Produtos', a:'Crédito' };
  Object.keys(segs).forEach(k=>{ const el = bar.querySelector('[data-seg="'+k+'"]'); el.style.width = segs[k] + '%'; el.textContent = segs[k] >= 9 ? segs[k] + '%' : ''; el.title = names[k] + ' ' + segs[k] + '%'; });
  document.getElementById('split-h1').style.left = p + '%';
  document.getElementById('split-h2').style.left = (p + r) + '%';
}
(function initSplitBar(){
  const bar = document.getElementById('split-bar'); if(!bar) return;
  const pctAt = ev => { const rc = bar.getBoundingClientRect(); return Math.round(Math.min(100, Math.max(0, (ev.clientX - rc.left)/rc.width*100))); };
  const drag = (id, fn) => {
    const h = document.getElementById(id);
    let off = 0;
    h.addEventListener('pointerdown', ev=>{ ev.preventDefault(); h.setPointerCapture(ev.pointerId);
      const rc = bar.getBoundingClientRect(), hr = h.getBoundingClientRect();
      off = (ev.clientX - (hr.left + hr.width/2)) / rc.width * 100; });
    let lastX = -1;
    h.addEventListener('pointerdown', ()=>{ lastX = -1; window.__splitDragging = true; });
    h.addEventListener('pointermove', ev=>{ if(!h.hasPointerCapture(ev.pointerId)) return; const rc = bar.getBoundingClientRect(); const x = Math.round(Math.min(100, Math.max(0, (ev.clientX - rc.left)/rc.width*100 - off))); if(x === lastX) return; lastX = x; fn(x); });
    const fin = ()=>{ if(!window.__splitDragging) return; window.__splitDragging = false; clearTimeout(window.__splitTm); try{ renderCredito(); }catch(e){} try{ renderProjecoes(); }catch(e){} };
    h.addEventListener('pointerup', fin); h.addEventListener('pointercancel', fin);
  };
  let rafId = 0;
  const light = ()=>{ if(rafId) return; rafId = requestAnimationFrame(()=>{ rafId = 0; try{ updatePctSliderUI(); renderCreditoAllocationBreakdown(); }catch(e){} }); clearTimeout(window.__splitTm); window.__splitTm = setTimeout(()=>{ try{ renderProjecoes(); }catch(e){} }, 250); };
  drag('split-h1', x=>{
    if(!featOn('credito')){ state.mortgage.pctPoupanca = x; state.mortgage.pctProdutos = 100 - x; state.mortgage.pctAmortizacao = 0; light(); return; }
    const old = (state.mortgage.pctProdutos||0) + (state.mortgage.pctAmortizacao||0), rem = 100 - x;
    if(old > 0){ state.mortgage.pctProdutos = (state.mortgage.pctProdutos/old)*rem; state.mortgage.pctAmortizacao = (state.mortgage.pctAmortizacao/old)*rem; }
    else { state.mortgage.pctProdutos = rem/2; state.mortgage.pctAmortizacao = rem/2; }
    state.mortgage.pctPoupanca = x; light();
  });
  drag('split-h2', x=>{
    const maxAllowed = 100 - (state.mortgage.pctPoupanca||0);
    const newA = Math.min(maxAllowed, Math.max(0, 100 - x));
    state.mortgage.pctAmortizacao = newA; state.mortgage.pctProdutos = maxAllowed - newA; light();
  });
})();
document.getElementById('cred-pct-poupanca').addEventListener('input', (ev)=>{
  const newP = Math.min(100, Math.max(0, parseFloat(ev.target.value)||0));
  const remaining = 100 - newP;
  const oldRemaining = (state.mortgage.pctProdutos||0) + (state.mortgage.pctAmortizacao||0);
  if(oldRemaining > 0){
    state.mortgage.pctProdutos = (state.mortgage.pctProdutos/oldRemaining) * remaining;
    state.mortgage.pctAmortizacao = (state.mortgage.pctAmortizacao/oldRemaining) * remaining;
  } else {
    state.mortgage.pctProdutos = remaining/2;
    state.mortgage.pctAmortizacao = remaining/2;
  }
  state.mortgage.pctPoupanca = newP;
  renderCredito();
});
document.getElementById('cred-pct-produtos').addEventListener('input', (ev)=>{
  const maxAllowed = 100 - (state.mortgage.pctPoupanca||0);
  const newR = Math.min(maxAllowed, Math.max(0, parseFloat(ev.target.value)||0));
  state.mortgage.pctProdutos = newR;
  state.mortgage.pctAmortizacao = maxAllowed - newR;
  renderCredito();
});
document.getElementById('cred-pct-amortizacao').addEventListener('input', (ev)=>{
  const maxAllowed = 100 - (state.mortgage.pctPoupanca||0);
  const newA = Math.min(maxAllowed, Math.max(0, parseFloat(ev.target.value)||0));
  state.mortgage.pctAmortizacao = newA;
  state.mortgage.pctProdutos = maxAllowed - newA;
  renderCredito();
});
function syncStartSelects(){
  const ms = document.getElementById('cred-inicio-mes'), as = document.getElementById('cred-inicio-ano'), hid = document.getElementById('cred-inicio-extra');
  if(!ms || !as) return;
  const names = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const y0 = new Date().getFullYear();
  if(!ms.options.length){
    ms.innerHTML = names.map((n,i)=>`<option value="${String(i+1).padStart(2,'0')}">${n}</option>`).join('');
    as.innerHTML = Array.from({length:12}, (_,i)=>`<option value="${y0-1+i}">${y0-1+i}</option>`).join('');
    const fromSel = ()=>{ hid.value = as.value + '-' + ms.value; };
    ms.addEventListener('change', fromSel); as.addEventListener('change', fromSel);
  }
  const v = hid.value || (y0 + '-01'); const [yy, mm] = v.split('-');
  if(![...as.options].some(o=>o.value===yy)){ as.insertAdjacentHTML('beforeend', `<option value="${yy}">${yy}</option>`); }
  ms.value = mm; as.value = yy;
}
function updateReforcoRes(){
  const el = document.getElementById('cred-reforco-res'); if(!el) return;
  const pct = parseFloat(document.getElementById('cred-reforco-pct').value) || 0;
  const v = computeMortgageMonthlyPoupanca()*12*(pct/100);
  el.textContent = v > 0 ? '≈ ' + fmtMoney(v) + ' em Dezembro' : '';
}
document.getElementById('cred-reforco-pct').addEventListener('input', updateReforcoRes);
document.getElementById('cred-save-alloc').addEventListener('click', ()=>{
  // As 3 percentagens já vão sincronizadas em state.mortgage a cada arrasto — só falta persistir
  // os outros dois campos deste cartão.
  state.mortgage.pctAnnualBonus = Math.min(100, Math.max(0, parseFloat(document.getElementById('cred-reforco-pct').value) || 0));
  state.mortgage.startMonth = document.getElementById('cred-inicio-extra').value || null;
  saveState();
  renderCredito();
  showToast('Divisão guardada.');
});

/* ======================= ON-DEMAND CALCULATORS ======================= */
document.getElementById('calc-months-btn').addEventListener('click', ()=>{
  const months = Math.max(1, Math.min(600, parseInt(document.getElementById('calc-months-input').value, 10) || 12));
  const { results } = computeProjection(months);
  const snap = results[results.length-1];
  const total = householdSavingsTotal(snap);
  const targetDate = monthLabel(snap.month);
  document.getElementById('calc-months-result').innerHTML = `
    <div class="stat">
      <div class="lbl">Daqui a ${months} meses (${targetDate}) vais ter</div>
      <div class="val gold">${fmtMoney(total)}</div>
      <div class="sub">Afonso: ${fmtMoney(ownerSavingsTotal(snap,'afonso'))} · Leonor: ${fmtMoney(ownerSavingsTotal(snap,'leonor'))}</div>
    </div>`;
});

document.getElementById('calc-target-btn').addEventListener('click', ()=>{
  const target = parseFloat(document.getElementById('calc-target-input').value) || 0;
  const currentTotal = householdSavingsTotal(currentBalances());
  const container = document.getElementById('calc-target-result');
  if(target <= currentTotal){
    container.innerHTML = `<div class="warn-ok">Já tens ${fmtMoney(currentTotal)} — este objetivo já foi alcançado.</div>`;
    return;
  }
  const maxMonths = 600;
  const { results } = computeProjection(maxMonths);
  const hit = results.find(r => householdSavingsTotal(r) >= target);
  if(!hit){
    container.innerHTML = `<div class="empty">Ao ritmo atual, não é alcançável nos próximos 50 anos. Considera aumentar a poupança mensal ou rever o objetivo.</div>`;
    return;
  }
  const idx = results.indexOf(hit) + 1;
  const years = Math.floor(idx/12);
  const remMonths = idx % 12;
  const durationLabel = years > 0 ? `${years} ano(s)${remMonths ? ' e ' + remMonths + ' mes(es)' : ''}` : `${remMonths} mes(es)`;
  container.innerHTML = `
    <div class="stat">
      <div class="lbl">Vais chegar lá em</div>
      <div class="val gold">${durationLabel}</div>
      <div class="sub">por volta de ${monthLabel(hit.month)}</div>
    </div>`;
});

document.getElementById('calc-required-btn').addEventListener('click', ()=>{
  const target = parseFloat(document.getElementById('calc-required-target').value) || 0;
  const months = Math.max(1, parseInt(document.getElementById('calc-required-months').value, 10) || 12);
  const container = document.getElementById('calc-required-result');
  const bal = currentBalances();
  const currentTotal = bal.afonso_poupanca + bal.leonor_poupanca; // só Poupança, sem Investimentos
  if(target <= currentTotal){
    container.innerHTML = `<div class="warn-ok">Já tens ${fmtMoney(currentTotal)} — este objetivo já foi alcançado.</div>`;
    return;
  }
  const rates = state.settings.returnRates || { poupanca:0, investimento:0 };
  const r = Math.pow(1 + (rates.poupanca||0)/100, 1/12) - 1;
  const x = 1 + r;
  let requiredMonthly;
  if(r === 0){
    requiredMonthly = (target - currentTotal) / months;
  } else {
    const growthFactor = Math.pow(x, months);
    requiredMonthly = (target - currentTotal*growthFactor) / (x*(growthFactor - 1)/r);
  }
  requiredMonthly = Math.max(0, requiredMonthly);
  container.innerHTML = `
    <div class="stat">
      <div class="lbl">Para chegar lá, deves poupar por mês</div>
      <div class="val gold">${fmtMoney(requiredMonthly)}</div>
    </div>`;
});

(function(){
  const run = ()=>{
    const m = document.getElementById('sim-mode').value;
    document.querySelectorAll('.sim-pane').forEach(p=>{ p.style.display = p.getAttribute('data-mode')===m ? '' : 'none'; });
    document.getElementById(m==='months'?'calc-months-btn':m==='target'?'calc-target-btn':'calc-required-btn').click();
  };
  document.getElementById('sim-mode').addEventListener('change', run);
  (function(){ const f=document.getElementById('cred-loan-form'), vw=document.getElementById('cred-loan-view'), bt=document.getElementById('cred-loan-edit');
    const set=o=>{ f.style.display=o?'':'none'; vw.style.display=o?'none':''; bt.textContent=o?'✕ Fechar':'Editar'; };
    bt.addEventListener('click',()=>set(f.style.display==='none')); document.getElementById('cred-save-loan').addEventListener('click',()=>setTimeout(()=>set(false),50)); })();
  document.getElementById('cred-lump').addEventListener('change',e=>{ state.mortgage.lumpAtPenaltyEnd = e.target.checked; saveState(); renderCredito(); });
  document.querySelectorAll('#cr-dtabs button').forEach(b=>b.addEventListener('click',()=>{ document.querySelectorAll('#cr-dtabs button').forEach(x=>x.classList.toggle('on',x===b)); document.getElementById('cr-dm').style.display=b.dataset.d==='m'?'':'none'; document.getElementById('cr-da').style.display=b.dataset.d==='a'?'':'none'; }));
  document.querySelectorAll('#sim-tabs button').forEach(b=>b.addEventListener('click',()=>{ const sel=document.getElementById('sim-mode'); sel.value=b.dataset.m; document.querySelectorAll('#sim-tabs button').forEach(x=>x.classList.toggle('on',x===b)); run(); }));
  document.querySelectorAll('.sim-chips button').forEach(b=>b.addEventListener('click',()=>{ const i=document.getElementById(b.parentNode.dataset.for); i.value=b.dataset.v; run(); }));
  ['calc-months-input','calc-target-input','calc-required-target','calc-required-months'].forEach(id=>document.getElementById(id).addEventListener('input', run));
  run();
})();

/* ======================= DIVISAO DOS INVESTIMENTOS PELOS PRODUTOS ======================= */
const PS_COLORS = ['#8a5cc2','#d09a22','#2a9d9d','#b0508a','#2a78d6','#c05a3a','#2f8f5f'];
function psProducts(){ return (state.investmentProducts||[]).filter(p=>p.type !== 'Depósito a prazo' && OWNERS.includes(p.owner)); }
function psShares(){
  const prods = psProducts(), n = prods.length; if(!n) return [];
  if(!state.settings.prodShare) state.settings.prodShare = {};
  const sh = state.settings.prodShare; let arr = prods.map(p=>Number(sh[p.id])||0);
  if(Math.abs(arr.reduce((a,b)=>a+b,0) - 100) > 0.01){ const b = Math.floor(100/n); arr = prods.map((_,i)=> i===n-1 ? 100-b*(n-1) : b); }
  return arr;
}
function psSave(vals){ const sh = state.settings.prodShare = state.settings.prodShare || {}; psProducts().forEach((p,i)=>{ sh[p.id] = vals[i]; }); }
function psTotal(){ return OWNERS.reduce((t,o)=> t + (computeOwnerAllocation(o).produtos||0), 0); }
function psRateInput(kind, id, cur){ const v = kind==='poup' ? state.settings.poupRate : (state.settings.prodRate||{})[id]; return `<span class="set-pill ps-rate"><input type="number" step="any" min="0" data-psr="${kind}|${escapeHtml(String(id))}" value="${v==null||v===''?'':v}" placeholder="${(Math.round(cur*100)/100).toString().replace('.',',')}"><b>%</b></span>`; }
function psCurRate(p){ let r = 0; try{ r = Number(ivRateAt(p, todayISO()))||0; }catch(e){ r = Number(p.annualRate)||0; } return r; }
function psLegendVals(){
  const box = document.getElementById('prod-split-leg'); if(!box) return;
  const prods = psProducts(), sh = psShares(), tot = psTotal();
  const poupM = OWNERS.reduce((t,o)=> t + (computeOwnerAllocation(o).poupanca||0), 0);
  const els = box.querySelectorAll('.ps-v');
  prods.forEach((p,i)=>{ if(els[i]) els[i].innerHTML = '<b>' + sh[i] + '%</b> <span class="micro">' + fmtMoney(tot*sh[i]/100) + ' por mês</span>'; });
  if(els[prods.length]) els[prods.length].innerHTML = '<span class="micro">' + fmtMoney(poupM) + ' por mês</span>';
}
function psLegend(){
  const box = document.getElementById('prod-split-leg'); if(!box) return;
  const prods = psProducts(), sh = psShares(), tot = psTotal();
  const poupM = OWNERS.reduce((t,o)=> t + (computeOwnerAllocation(o).poupanca||0), 0);
  const poupR = (()=>{ try{ return OWNERS.reduce((t,o)=>t+poupRate(o),0)/OWNERS.length; }catch(e){ return Number((state.settings.returnRates||{}).poupanca)||0; } })();
  const row = (col, name, pct, val, rate)=>`<div class="ps-row"><span class="dot" style="background:${col};"></span><b class="ps-n">${escapeHtml(name)}</b><span class="ps-v">${pct===null?'':`<b>${pct}%</b> `}<span class="micro">${fmtMoney(val)} por mês</span></span>${rate}</div>`;
  box.innerHTML = prods.map((p,i)=>row(PS_COLORS[i%PS_COLORS.length], p.name+' ('+OWNER_LABEL[p.owner]+')', sh[i], tot*sh[i]/100, psRateInput('prod', p.id, psCurRate(p)))).join('') +
    row('var(--income)', 'Poupança', null, poupM, psRateInput('poup','poup',poupR));
}
function psBarApply(vals){
  const bar = document.getElementById('prod-split-bar'); if(!bar) return;
  vals.forEach((v,k)=>{ const sg = bar.querySelector('[data-pseg="'+k+'"]'); if(sg){ sg.style.width = v+'%'; sg.textContent = v>=9 ? v+'%' : ''; } });
  let c = 0; vals.slice(0,-1).forEach((v,k)=>{ c += v; const h = bar.querySelector('[data-ph="'+k+'"]'); if(h) h.style.left = c+'%'; });
}
function psGoal(){ if(!state.settings.saveGoal) state.settings.saveGoal = { amount:'', years:'' }; return state.settings.saveGoal; }
let psGoalTm = null;
function psGoalLater(){ clearTimeout(psGoalTm); psGoalTm = setTimeout(psGoalRender, 350); }
function psNetRate(){
  const prods = psProducts(), sh = psShares();
  const poupR = (()=>{ try{ return OWNERS.reduce((t,o)=>t+poupRate(o),0)/OWNERS.length; }catch(e){ return 0; } })();
  if(!prods.length) return poupR;
  let r = 0;
  prods.forEach((p,i)=>{ const ov = (state.settings.prodRate||{})[p.id]; let ri = (ov !== '' && ov != null && !isNaN(Number(ov))) ? Number(ov) : psCurRate(p); if(p.type === 'Certificados de Aforro') ri *= (1 - CA_TAX); r += (sh[i]||0)/100 * ri; });
  return r;
}
function psCmpCtx(){
  const m = state.mortgage, nk = monthKey(new Date()), ex = [0], bonus = computeMortgageMonthlyPoupanca()*12*((Number(m.pctAnnualBonus)||0)/100);
  for(let k=1;k<=240;k++){ const key = addMonths(nk, k); let e = 0; if(key >= (m.startMonth || '0000-00')){ e = OWNERS.reduce((t,o)=> t + computeOwnerAllocation(o, key).amortizacao, 0); if(key.slice(5,7) === '12') e += bonus; } ex.push(e); }
  return { debt: computeCurrentMortgageDebt(), pay: Number(m.installment)||0, r: (Number(m.rate)||0)/100/12, ex };
}
// Patrimonio liquido (investimentos menos divida) de "abater" menos o de "investir", ao fim de N meses, com o mesmo dinheiro mensal nos dois.
function psCompareDiff(rnPct, N, c){
  const mr = Math.pow(1 + rnPct/100, 1/12) - 1; let dA = c.debt, dB = c.debt, iA = 0, iB = 0;
  for(let k=1;k<=N;k++){
    const budget = c.pay + (c.ex[k]||0);
    dA += dA*c.r; const pA = Math.min(dA, budget); dA -= pA; iA = iA*(1+mr) + (budget - pA);
    dB += dB*c.r; const pB = Math.min(dB, c.pay); dB -= pB; iB = iB*(1+mr) + (budget - pB);
  }
  return (iA - dA) - (iB - dB);
}
function psBreakEven(N, c){
  if(psCompareDiff(0, N, c) < 0) return 0;
  if(psCompareDiff(30, N, c) > 0) return null;
  let lo = 0, hi = 30; for(let i=0;i<40;i++){ const mid = (lo+hi)/2; if(psCompareDiff(mid, N, c) > 0) lo = mid; else hi = mid; }
  return (lo+hi)/2;
}
function psGoalRender(){
  const out = document.getElementById('sg-res'); if(!out) return;
  const openIdx = [...out.querySelectorAll('details')].map(d=>d.open);
  const g = psGoal(), amt = Number(g.amount)||0, yrs = Number(g.years)||0;
  if(!(amt > 0)){ out.innerHTML = ''; return; }
  const res = computeProjection(600).results;
  const tot = r => OWNERS.reduce((t,o)=> t + (Number(r[accKey(o,'poupanca')])||0) + (Number(r[accKey(o,'investimento')])||0), 0);
  let idx = -1; for(let i=0;i<res.length;i++){ if(tot(res[i]) >= amt){ idx = i+1; break; } }
  const dur = n => (Math.floor(n/12) ? Math.floor(n/12) + (Math.floor(n/12)===1?' ano':' anos') : '') + (Math.floor(n/12) && n%12 ? ' e ' : '') + (n%12 ? (n%12) + (n%12===1?' mês':' meses') : '');
  const row = (l, v, c) => `<div class="sg-r${c ? ' ' + c : ''}"><span>${l}</span><b>${v}</b></div>`;
  let h = '', tiles = '', vd = '', dets = '';
  const tile = (l, v, sub, c) => `<div class="sg-tile${c ? ' ' + c : ''}"><span class="sg-tl">${l}</span><b class="sg-tv">${v}</b>${sub ? `<span class="sg-ts">${sub}</span>` : ''}</div>`;
  if(yrs > 0){ const m = Math.min(600, Math.round(yrs*12)), at = tot(res[m-1]), gap = amt - at;
    tiles += tile('Daqui a ' + yrs + (yrs===1?' ano':' anos') + ' terás', fmtMoney(at), gap<=0 ? '<span class="goal-ok">Objetivo atingido</span>' : '<span class="goal-no">Faltam ' + fmtMoney(gap) + '</span> · ' + fmtMoney(gap/m) + ' por mês'); }
  tiles += tile('Chegas ao objetivo em', idx > 0 ? dur(idx) : 'mais de 50 anos', idx > 0 ? monthLabel(res[idx-1].month) : '');
  if(featOn('credito') && hasLoanCfg() && computeMortgageMonthlyExtra() > 0){
    try{
      const sem = simulateMortgage(false), com = simulateMortgage(true);
      if(sem.payoffPossible && com.payoffPossible){
        const dm = sem.months - com.months, saved = sem.totalInterest - com.totalInterest;
        tiles += tile('Abater o crédito mais cedo', dur(dm) + ' antes', fmtMoney(saved) + ' de juros poupados');
        const Y = yrs > 0 ? yrs : 5, N = Math.max(1, Math.round(Y*12));
        const ctx = psCmpCtx(), rn = psNetRate(), dif = psCompareDiff(rn, N, ctx), abWins = dif >= 0;
        vd = `<div class="sg-v"><b>${abWins ? 'Abater o crédito' : 'Investir'} rende mais, ${fmtMoney(Math.abs(dif)/N)} por mês de diferença.</b> <span class="micro">Ao fim de ${Y} ${Y===1?'ano':'anos'}, com a tua taxa de ${(Math.round(rn*100)/100).toString().replace('.',',')}% líquida.</span></div>`;
        const be = n => { const lo = psBreakEven(n, ctx); return lo === null ? 'mais de 30%' : (Math.round(lo*100)/100).toString().replace('.',',') + '% líquido'; };
        const hz = [5,10,20].map(y=>{ const d = psCompareDiff(rn, y*12, ctx); return row(y + ' anos', (d >= 0 ? 'abater ganha ' : 'investir ganha ') + fmtMoney(Math.abs(d)) + ' <span class="micro">equilíbrio ' + be(y*12) + '</span>'); }).join('');
        dets += `<details class="sg-det"><summary>Abater ou investir, por prazo</summary><div class="sg-sec" style="margin-top:6px;">${row('A tua taxa de investimento', (Math.round(rn*100)/100).toString().replace('.',',') + '% líquido')}${hz}<div class="micro" style="margin-top:8px;">Património líquido (investimentos menos dívida). Equilíbrio é a taxa líquida a que os dois dão o mesmo. Usa as taxas que escreveste nas caixas.</div></div></details>`;
      }
    }catch(e){}
  }
  const maxY = yrs > 0 ? Math.min(50, Math.ceil(yrs)) : Math.min(50, Math.max(1, Math.ceil((idx > 0 ? idx : 120)/12)));
  let rows = ''; for(let y=1;y<=maxY;y++){ const mm = Math.min(600, y*12), v = tot(res[mm-1]), ok = v>=amt, pc = Math.min(100, Math.round(v/amt*100)); rows += `<div class="sg-yr"><b>${y} ${y===1?'ano':'anos'}</b><span class="sg-yv">${fmtMoney(v)}</span><span class="sg-bar"><i style="width:${pc}%;background:${ok?'var(--income)':'var(--invest)'};"></i></span><span class="sg-ys ${ok?'goal-ok':'goal-no'}">${ok?'Atingido':'Faltam ' + fmtMoney(amt-v)}</span></div>`; }
  dets += `<details class="sg-det"><summary>Ver ano a ano</summary><div class="sg-yrs">${rows}</div></details>`;
  out.innerHTML = `<div class="sg-tiles">${tiles}</div>${vd}<div class="sg-dets">${dets}</div>`;
  out.querySelectorAll('details').forEach((d,i)=>{ if(openIdx[i]) d.open = true; });
}
function renderProdSplit(){
  const box = document.getElementById('prod-split-box'); if(!box) return;
  { const ae = document.activeElement; if(ae && box.contains(ae) && ae.tagName === 'INPUT'){ psLegendVals(); if(window.__splitDragging) psGoalLater(); else psGoalRender(); return; } }
  const prods = psProducts(), vals = psShares(), n = vals.length; let cum = 0, bar = '';
  if(n >= 2){
    const segs = vals.map((v,k)=>`<div data-pseg="${k}" style="background:${PS_COLORS[k%PS_COLORS.length]};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;overflow:hidden;white-space:nowrap;border-radius:${k===0?'14px 0 0 14px':(k===n-1?'0 14px 14px 0':'0')};width:${v}%;">${v>=9?v+'%':''}</div>`).join('');
    const hs = vals.slice(0,-1).map((v,k)=>{ cum += v; return `<div data-ph="${k}" style="position:absolute;top:0;bottom:0;left:${cum}%;width:20px;margin-left:-10px;cursor:ew-resize;touch-action:none;display:flex;align-items:center;justify-content:center;z-index:2;"><div class="split-knob"></div></div>`; }).join('');
    bar = `<div class="goal-h">Dividir os investimentos pelos produtos</div>
    <div id="prod-split-bar" style="position:relative;display:flex;height:48px;border-radius:14px;overflow:visible;touch-action:none;user-select:none;margin:6px 0 14px;">${segs}${hs}</div>`;
  } else bar = `<div class="goal-h">Crescimento anual</div>`;
  bar += `<div id="prod-split-leg"></div>`;
  const g = psGoal();
  const goal = `<div class="sg-panel"><div class="sg-top"><div class="sg-t">Quanto quero juntar</div>
    <div class="sim-fields sg-fields"><label class="sim-f"><span>Quero juntar</span><span class="set-pill"><input type="number" step="any" min="0" id="sg-amount" value="${g.amount===''||g.amount==null?'':g.amount}"><b>€</b></span></label>
    <label class="sim-f"><span>Daqui a</span><span class="set-pill"><input type="number" step="any" min="0" id="sg-years" value="${g.years===''||g.years==null?'':g.years}"><b>anos</b></span></label></div></div>
    <div id="sg-res"></div></div>`;
  box.innerHTML = bar + goal;
  psLegend(); if(window.__splitDragging) psGoalLater(); else psGoalRender();
}
(function(){
  const box = document.getElementById('prod-split-box'); if(!box) return;
  box.addEventListener('input', ev=>{
    const el = ev.target;
    if(el.id === 'sg-amount' || el.id === 'sg-years'){ psGoal()[el.id === 'sg-amount' ? 'amount' : 'years'] = el.value; saveState(); psGoalLater(); return; }
    if(el.dataset.psr){ const [k, id] = el.dataset.psr.split('|'); if(k === 'poup') state.settings.poupRate = el.value; else { state.settings.prodRate = state.settings.prodRate || {}; state.settings.prodRate[id] = el.value; } saveState(); psGoalLater(); clearTimeout(window.__psrTm); window.__psrTm = setTimeout(()=>{ try{ renderProjecoes(); }catch(e){} }, 400); }
  });
  let tm = null; const later = ()=>{ clearTimeout(tm); tm = setTimeout(function f(){ const ae = document.activeElement; if(ae && box.contains(ae) && ae.tagName === 'INPUT'){ tm = setTimeout(f, 1500); return; } try{ renderAll(); }catch(e){} }, 1200); };
  box.addEventListener('change', ev=>{ if(ev.target.dataset && ev.target.dataset.psr) later(); });
  box.addEventListener('pointerdown', ev=>{
    const h = ev.target.closest && ev.target.closest('[data-ph]'); if(!h) return;
    ev.preventDefault();
    let j = parseInt(h.dataset.ph, 10);
    const bar = document.getElementById('prod-split-bar');
    const bnd = ()=>{ const b = []; let c = 0; psShares().slice(0,-1).forEach(x=>{ c += x; b.push(c); }); return b; };
    const b0 = bnd(), group = b0.map((x,i)=>i).filter(i=>Math.abs(b0[i]-b0[j]) < 0.01);
    const startX = ev.clientX; let decided = group.length < 2;
    h.setPointerCapture(ev.pointerId);
    const rc = bar.getBoundingClientRect(), off = (ev.clientX - (h.getBoundingClientRect().left + 10)) / rc.width * 100;
    const move = e=>{
      if(!decided){ if(Math.abs(e.clientX - startX) < 3) return; decided = true; j = e.clientX < startX ? group[0] : group[group.length-1]; }
      const b = bnd(), x = Math.round(Math.min(100, Math.max(0, (e.clientX - rc.left)/rc.width*100 - off)));
      const lo = j > 0 ? b[j-1] : 0, hi = j < b.length-1 ? b[j+1] : 100;
      b[j] = Math.min(hi, Math.max(lo, x));
      const nv = []; let prev = 0; b.forEach(c=>{ nv.push(c - prev); prev = c; }); nv.push(100 - prev);
      psSave(nv); psBarApply(nv); psLegend(); psGoalLater();
    };
    const up = ()=>{ h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); saveState(); try{ renderAll(); }catch(e){} };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
})();
function renderMaxPossibleSavings(){
  const container = document.getElementById('calc-max-possible-result'); if(!container) return;
  const mKey = monthKey(new Date());
  let total = 0;
  OWNERS.forEach(owner=>{
    const fixed = computeFixedMonthlyForOwner(owner, mKey);
    total += Math.max(0, fixed.income - fixed.bills);
  });
  container.innerHTML = `
    <div class="stat">
      <div class="lbl">Se não gastasses nada em ti este mês</div>
      <div class="val gold">${fmtMoney(total)}</div>
      <div class="sub">Receita mensal de ambos menos contas fixas — assume que não gastas nada em ti este mês.</div>
    </div>`;
  // A divisão Poupança/Produtos/Amortização definida acima só entra em vigor a partir do mês de
  // início configurado — antes disso, os valores mostrados nesse cartão ainda não refletem a
  // realidade deste mês, por isso avisamos aqui, mesmo antes deste "teto teórico".
  const noteEl = document.getElementById('calc-max-possible-mortgage-note');
  const hasLoan = hasLoanCfg();
  noteEl.innerHTML = (hasLoan && !isMortgageActiveNow())
    ? `<p class="helptext" style="margin-top:-2px; color:var(--savings);">Esta divisão ainda não está a ser aplicada — só começa em ${monthLabel(state.mortgage.startMonth || '0000-00')}. Os valores acima são o que vai acontecer a partir dessa data.</p>`
    : '';
}

/* ======================= PERSONAL BUDGET INPUTS ======================= */
OWNERS.forEach(owner=>{
  document.getElementById(`${owner}-budget`).addEventListener('change', (ev)=>{
    const v = Math.max(0, parseFloat(ev.target.value) || 0);
    state.settings.personalBudget[owner] = v;
    saveState();
    renderSavingsAdvice(owner);
  });
});

/* ======================= BACKUP / RESET ======================= */
document.getElementById('btn-export').addEventListener('click', ()=>{
  const blob = new Blob([JSON.stringify(state, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `livro-razao-backup-${todayISO()}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Cópia de segurança exportada.');
});
document.getElementById('btn-import').addEventListener('click', ()=>{ document.getElementById('file-import').click(); });
document.getElementById('file-import').addEventListener('change', (ev)=>{
  const file = ev.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try{ state = loadFromParsed(JSON.parse(reader.result)); saveState(); renderAll(); showToast('Dados importados com sucesso.'); }
    catch(e){ showToast('Ficheiro inválido. Não foi possível importar.'); }
  };
  reader.readAsText(file);
  ev.target.value = '';
});
/* ======================= CONFIG: NAMES ======================= */
document.getElementById('config-save').addEventListener('click', ()=>{
  state.settings.ownerNames.afonso = document.getElementById('config-nome-1').value.trim();
  state.settings.ownerNames.leonor = document.getElementById('config-nome-2').value.trim();
  saveState();
  updateQuemOptions();
  updateRecQuemOptions();
  updateFuturaQuemOptions();
  populateTransferSelects();
  renderAll();
  showToast('Nomes atualizados.');
});
document.getElementById('reconcile-file').addEventListener('change', async (ev)=>{
  const file = ev.target.files[0];
  if(!file) return;
  const textarea = document.getElementById('reconcile-csv');
  if(file.name.toLowerCase().endsWith('.pdf')){
    textarea.value = 'A ler o PDF...';
    // O leitor de PDF carrega como módulo, à parte deste script — pode ainda não estar pronto
    // no primeiro carregamento da página, por isso esperamos um pouco antes de desistir.
    let waited = 0;
    while(!window.pdfjsBridge && waited < 4000){ await new Promise(r=>setTimeout(r, 200)); waited += 200; }
    if(!window.pdfjsBridge){
      textarea.value = '';
      showToast('Não foi possível carregar o leitor de PDF (sem ligação à internet?). Copia o texto manualmente.');
      return;
    }
    try{
      const buf = await file.arrayBuffer();
      const fullText = await window.pdfjsBridge.extractText(buf);
      textarea.value = fullText;
      showToast('PDF lido — confirma que o texto ficou correto antes de comparares.');
    }catch(err){
      textarea.value = '';
      showToast('Não consegui ler este PDF. Tenta copiar o texto manualmente e colar aqui.');
      console.error(err);
    }
    return;
  }
  const reader = new FileReader();
  reader.onload = (e)=>{ textarea.value = e.target.result; };
  reader.readAsText(file, 'UTF-8');
});
document.getElementById('reconcile-format').addEventListener('change', (ev)=>{
  const isActivoBank = ev.target.value === 'activobank';
  document.getElementById('reconcile-activobank-fields').style.display = isActivoBank ? 'flex' : 'none';
  document.getElementById('reconcile-csv').placeholder = isActivoBank
    ? 'Cola aqui o texto do extrato, tal como aparece no PDF (as linhas de movimentos: duas datas, descrição, valor, saldo).'
    : 'Exemplo:\n2026-08-05,COMPRA CONTINENTE,-45.20\n2026-08-06,TRANSF RECEBIDA,120.00';
});
function parseActivoBankStatement(text, statementYear){
  let lines = text.split('\n').map(l=>l.trim()).filter(l=>l);
  // Por vezes duas linhas do extrato ficam fundidas numa só, se estiverem muito próximas
  // verticalmente no PDF original. Deteta-se isso por haver uma segunda "data data descrição"
  // escondida a meio da linha (não só no início) — e separa-se aí.
  const midLineDateRe = /(\d{1,2}\.\d{2}\s+\d{1,2}\.\d{2}\s+(?=[A-ZÀ-Ú]))/g;
  const splitLines = [];
  lines.forEach(line=>{
    const matches = [...line.matchAll(midLineDateRe)];
    if(matches.length <= 1){ splitLines.push(line); return; }
    let lastIdx = 0;
    matches.forEach((m,i)=>{
      if(i === 0) return; // o primeiro início de transação fica ligado ao resto anterior
      splitLines.push(line.slice(lastIdx, m.index).trim());
      lastIdx = m.index;
    });
    splitLines.push(line.slice(lastIdx).trim());
  });
  lines = splitLines;
  const rows = [];
  let prevSaldo = null;
  const numTok = '(?:\\d{1,3}(?:\\s\\d{3})*|\\d+)\\.\\d{2}';
  const lineRe = new RegExp('^(\\d{1,2})\\.(\\d{2})\\s+(\\d{1,2})\\.(\\d{2})\\s+(.+?)\\s+(' + numTok + ')\\s+(' + numTok + ')$');
  const saldoInicialRe = new RegExp('^SALDO INICIAL\\s+(' + numTok + ')');
  const parseNum = (s) => parseFloat(s.replace(/\s/g,'').replace(',','.'));
  lines.forEach(line=>{
    const si = line.match(saldoInicialRe);
    if(si){ prevSaldo = parseNum(si[1]); return; }
    if(/^SALDO FINAL|^SALDO DISPON[IÍ]VEL|^TRANSPORTE|^A TRANSPORTAR|^DATA$|^LANC|^VALOR/i.test(line)) return;
    const m = line.match(lineRe);
    if(!m) return;
    const [, , , mVal, dVal, desc, amountTok, saldoTok] = m;
    const saldo = parseNum(saldoTok);
    const amt = parseNum(amountTok);
    let signedAmount = amt;
    if(prevSaldo !== null){
      const diff = saldo - prevSaldo;
      signedAmount = diff < 0 ? -amt : amt;
    }
    prevSaldo = saldo;
    const month = String(mVal).padStart(2,'0');
    const day = String(dVal).padStart(2,'0');
    rows.push({ date: `${statementYear}-${month}-${day}`, desc: desc.trim(), amount: signedAmount });
  });
  return rows;
}
function parseReconcileCSV(text){
  const lines = text.split('\n').map(l=>l.trim()).filter(l=>l);
  const rows = [];
  lines.forEach(line=>{
    // aceita vírgula ou ponto-e-vírgula como separador
    const parts = line.includes(';') ? line.split(';') : line.split(',');
    if(parts.length < 3) return;
    const dateRaw = parts[0].trim();
    const desc = parts.slice(1, parts.length-1).join(' ').trim();
    let amountRaw = parts[parts.length-1].trim().replace(/[^\d,.-]/g,'');
    // Distingue "1.234,56" (europeu) de "-45.20" (ponto já é decimal) olhando para o que
    // aparece por último — só remove o ponto como separador de milhares se a vírgula vier depois.
    if(amountRaw.includes(',') && amountRaw.includes('.')){
      if(amountRaw.lastIndexOf(',') > amountRaw.lastIndexOf('.')) amountRaw = amountRaw.replace(/\./g,'').replace(',','.');
      else amountRaw = amountRaw.replace(/,/g,'');
    } else if(amountRaw.includes(',')){
      amountRaw = amountRaw.replace(',','.');
    }
    const amount = parseFloat(amountRaw);
    if(isNaN(amount)) return;
    // aceita DD/MM/AAAA ou AAAA-MM-DD
    let date = null;
    if(/^\d{4}-\d{2}-\d{2}/.test(dateRaw)) date = dateRaw.slice(0,10);
    else if(/^\d{2}\/\d{2}\/\d{4}/.test(dateRaw)){ const [d,m,y] = dateRaw.split('/'); date = `${y}-${m}-${d}`; }
    if(!date) return;
    rows.push({ date, desc, amount });
  });
  return rows;
}
document.getElementById('reconcile-run').addEventListener('click', ()=>{
  const csvText = document.getElementById('reconcile-csv').value;
  const owner = document.getElementById('reconcile-owner').value;
  const toleranceDays = parseInt(document.getElementById('reconcile-days').value, 10) || 0;
  const format = document.getElementById('reconcile-format').value;
  const container = document.getElementById('reconcile-results');
  let bankRows;
  if(format === 'activobank'){
    const yearInput = parseInt(document.getElementById('reconcile-ab-year').value, 10);
    const statementYear = yearInput || new Date().getFullYear();
    bankRows = parseActivoBankStatement(csvText, statementYear);
  } else {
    bankRows = parseReconcileCSV(csvText);
  }
  if(bankRows.length === 0){
    container.innerHTML = `<div class="warn-card"><div class="wtitle">Não consegui ler nenhuma linha válida.</div><p class="helptext">${format === 'activobank' ? 'Confirma que colaste as linhas de movimentos do extrato (com as duas datas, descrição, valor e saldo).' : 'Confirma que cada linha tem data, descrição e valor, separados por vírgula ou ponto-e-vírgula.'}</p></div>`;
    return;
  }
  // Junta despesas (negativo) e receitas (positivo) do dono escolhido, num único formato comparável
  const appMovs = [];
  state.entries.forEach(e=>{
    if(e.owner !== owner && e.owner !== 'conjunto') return;
    let amt = Number(e.amount)||0;
    if(e.owner === 'conjunto'){
      if(e.payer && e.payer !== owner) return; // não saiu da conta desta pessoa
      if(e.payer !== owner && !e.payer){ const s = splitShares(amt, e.splitType, e.splitPercentAfonso); amt = s[owner]; }
    }
    appMovs.push({ date: e.date, amount: e.type==='despesa' ? -amt : amt, desc: e.desc || e.category, matched: false });
  });
  state.transfers.forEach(t=>{
    if(t.fromOwner === owner && t.fromType === 'corrente') appMovs.push({ date: t.date, amount: -Number(t.amount)||0, desc: `Transferência para ${t.toType}`, matched: false });
    if(t.toOwner === owner && t.toType === 'corrente') appMovs.push({ date: t.date, amount: Number(t.amount)||0, desc: `Transferência de ${t.fromType}`, matched: false });
  });

  const dayMs = 24*60*60*1000;
  const missing = [];
  bankRows.forEach(bankRow=>{
    const match = appMovs.find(m=>{
      if(m.matched) return false;
      if(Math.abs(m.amount - bankRow.amount) > 0.01) return false;
      const diffDays = Math.abs((new Date(m.date) - new Date(bankRow.date)) / dayMs);
      return diffDays <= toleranceDays;
    });
    if(match) match.matched = true;
    else missing.push(bankRow);
  });

  let html = `<p class="helptext" style="margin-bottom:10px;">${bankRows.length - missing.length} de ${bankRows.length} movimentos do extrato já encontrados nos teus lançamentos.</p>`;
  if(missing.length === 0){
    html += `<div class="warn-ok">Tudo bate certo — nenhum movimento do extrato ficou por encontrar.</div>`;
  } else {
    html += `<p style="font-size:13px; font-weight:600; margin-bottom:8px;">Movimentos do extrato que não encontrei nos teus lançamentos:</p>`;
    html += `<table><thead><tr><th>Data</th><th>Descrição</th><th style="text-align:right;">Valor</th><th>Categoria</th><th></th></tr></thead><tbody>`;
    missing.forEach((m, i)=>{
      const isDespesa = m.amount < 0;
      const cats = isDespesa ? getDespesaCategories() : getReceitaCategories();
      html += `<tr data-reconcile-row="${i}">
        <td>${m.date.split('-').reverse().join('/')}</td>
        <td>${escapeHtml(m.desc)}</td>
        <td style="text-align:right; font-family:var(--font-mono);" class="${isDespesa?'neg':'pos'}">${fmtMoney(m.amount)}</td>
        <td><select data-reconcile-cat="${i}" style="font-size:12.5px; padding:4px 6px;">${categorySelectOptionsHtml(cats, isDespesa)}</select></td>
        <td><button class="btn small" data-reconcile-launch="${i}">Lançar</button></td>
      </tr>`;
    });
    html += `</tbody></table>`;
  }
  container.innerHTML = html;
  container.querySelectorAll('[data-reconcile-launch]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const i = parseInt(btn.getAttribute('data-reconcile-launch'), 10);
      const m = missing[i];
      if(!m) return;
      const catSelect = container.querySelector(`[data-reconcile-cat="${i}"]`);
      const category = catSelect ? catSelect.value : 'Outro';
      if(category === '__new__'){
        showToast('Escolhe uma categoria existente aqui — para criares uma nova, faz isso primeiro em Receitas & Despesas.');
        return;
      }
      const isDespesa = m.amount < 0;
      state.entries.push({
        id: uid(), type: isDespesa ? 'despesa' : 'receita', date: m.date, owner,
        category, amount: Math.abs(m.amount), desc: m.desc, essential: false
      });
      saveState();
      renderAll();
      const row = container.querySelector(`tr[data-reconcile-row="${i}"]`);
      if(row){ row.style.opacity = '0.4'; row.querySelector('button').textContent = 'Lançado ✓'; row.querySelector('button').disabled = true; }
      showToast(`Lançamento criado: ${fmtMoney(Math.abs(m.amount))} em ${escapeHtml(category)}.`);
    });
  });
});
document.getElementById('irs-jovem-save').addEventListener('click', ()=>{
  const afonsoVal = parseInt(document.getElementById('irs-jovem-ano-afonso').value, 10);
  const leonorVal = parseInt(document.getElementById('irs-jovem-ano-leonor').value, 10);
  state.settings.irsJovemStartYear.afonso = isNaN(afonsoVal) ? null : afonsoVal;
  state.settings.irsJovemStartYear.leonor = isNaN(leonorVal) ? null : leonorVal;
  saveState();
  renderIrsJovemStatus();
  showToast('IRS Jovem atualizado.');
});

document.getElementById('btn-reset').addEventListener('click', ()=>{
  document.getElementById('reset-modal-1').classList.add('show');
});
document.getElementById('reset-no-1').addEventListener('click', ()=>{
  document.getElementById('reset-modal-1').classList.remove('show');
});
document.getElementById('reset-yes-1').addEventListener('click', ()=>{
  document.getElementById('reset-modal-1').classList.remove('show');
  document.getElementById('reset-modal-2').classList.add('show');
});
document.getElementById('reset-no-2').addEventListener('click', ()=>{
  document.getElementById('reset-modal-2').classList.remove('show');
});
document.getElementById('reset-yes-2').addEventListener('click', ()=>{
  document.getElementById('reset-modal-2').classList.remove('show');
  const needPw = !usingLocalOnlyMode && window.firebaseBridge && window.__userKey && window.__userKey !== 'local';
  if(!needPw){ document.getElementById('reset-modal-3').classList.add('show'); return; }
  document.getElementById('reset-pw').value = ''; document.getElementById('reset-pw-err').style.display = 'none';
  document.getElementById('reset-modal-pw').classList.add('show');
  setTimeout(()=>document.getElementById('reset-pw').focus(), 60);
});
document.getElementById('reset-pw-no').addEventListener('click', ()=>{ document.getElementById('reset-modal-pw').classList.remove('show'); });
(function(){
  const ok = document.getElementById('reset-pw-ok'), inp = document.getElementById('reset-pw'), err = document.getElementById('reset-pw-err');
  const go = ()=>{
    const pw = inp.value; if(!pw){ err.textContent = 'Escreve a password.'; err.style.display = ''; return; }
    ok.disabled = true;
    Promise.resolve().then(()=> window.firebaseBridge.signIn(window.__userKey, pw)).then(()=>{
      ok.disabled = false; inp.value = '';
      document.getElementById('reset-modal-pw').classList.remove('show');
      document.getElementById('reset-modal-3').classList.add('show');
    }).catch(()=>{ ok.disabled = false; err.textContent = 'Password errada.'; err.style.display = ''; inp.select(); });
  };
  ok.addEventListener('click', go);
  inp.addEventListener('keydown', e=>{ if(e.key === 'Enter') go(); });
})();
document.getElementById('reset-no-3').addEventListener('click', ()=>{ document.getElementById('reset-modal-3').classList.remove('show'); });
document.getElementById('reset-yes-3').addEventListener('click', ()=>{
  document.getElementById('reset-modal-3').classList.remove('show');
  state = defaultState(); saveState(); renderAll(); showToast('Todos os dados foram repostos.');
});

/* ======================= NEW CATEGORY MODAL ======================= */
let newCatContext = null;
function openNewCategoryModal(kind, selectId){
  newCatContext = { kind, selectId, prevValue: '' };
  const sel = document.getElementById(selectId);
  const opts = [...sel.options].map(o=>o.value);
  newCatContext.prevValue = opts.length > 1 ? opts[0] : '';
  document.getElementById('newcat-name').value = '';
  document.getElementById('newcat-type-wrap').style.display = kind === 'despesa' ? 'flex' : 'none';
  document.getElementById('newcat-type').value = 'personal';
  document.getElementById('newcat-modal').classList.add('show');
  sel.value = newCatContext.prevValue;
}
document.getElementById('newcat-cancel').addEventListener('click', ()=>{
  document.getElementById('newcat-modal').classList.remove('show');
  newCatContext = null;
});
let salarioModalOwner = null;
let salarioModalCategory = null;
document.addEventListener('click', (ev)=>{
  const btn = ev.target.closest('[data-salario-recebido]');
  if(!btn) return;
  const [o, cat] = btn.getAttribute('data-salario-recebido').split('|');
  salarioModalOwner = o;
  salarioModalCategory = cat;
  document.getElementById('salario-modal-title').textContent = `Já recebeste "${cat}"?`;
  document.getElementById('salario-data').value = todayISO();
  document.getElementById('salario-modal').classList.add('show');
});
const blurToggleBtn = document.getElementById('blur-toggle-btn');
// Os navegadores não aplicam o desfoque (filter) a texto dentro de gráficos SVG, por isso nos
// gráficos os valores são trocados por "••••" enquanto estão escondidos (o original fica guardado
// e volta quando mostras os valores outra vez).
function syncSvgMask(){
  const dash = document.getElementById('view-dashboard');
  if(!dash) return;
  const on = !!(state.settings && state.settings.blurValues);
  dash.querySelectorAll('svg .money-blur').forEach(el=>{
    if(on && el.dataset.orig === undefined){ el.dataset.orig = el.textContent; el.textContent = '••••'; }
    else if(!on && el.dataset.orig !== undefined){ el.textContent = el.dataset.orig; delete el.dataset.orig; }
  });
}
function applyBlurState(){
  const dash = document.getElementById('view-dashboard');
  const on = !!(state.settings && state.settings.blurValues);
  dash.classList.toggle('blur-values', on);
  syncSvgMask();
  blurToggleBtn.textContent = on ? 'Mostrar valores' : 'Esconder valores';
}
blurToggleBtn.addEventListener('click', ()=>{
  state.settings.blurValues = !state.settings.blurValues;
  applyBlurState();
  saveState();
});
applyBlurState();
// Marca automaticamente QUALQUER valor em euros dentro do Painel com .money-blur (texto solto,
// gráficos SVG, cartões, avisos...), para o botão "Esconder valores" esconder tudo e não só os
// valores marcados à mão. Percentagens e datas não são afetadas — só o que tem "€".
const MONEY_RE = /[-−–+]?\s?\d[\d\s\u00a0\u202f.]*,\d{1,2}\s*€|€\s?[-−–+]?\d[\d\s\u00a0\u202f.]*(?:,\d{1,2})?/g;
function markDashboardMoney(){
  const root = document.getElementById('view-dashboard');
  if(!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const todo = [];
  let n;
  while((n = walker.nextNode())){
    const p = n.parentElement;
    if(!p || p.closest('.money-blur, script, style')) continue;
    MONEY_RE.lastIndex = 0;
    if(MONEY_RE.test(n.nodeValue)) todo.push(n);
  }
  todo.forEach(node=>{
    const text = node.nodeValue;
    const isSvg = !!node.parentElement.closest('svg');
    const frag = document.createDocumentFragment();
    let last = 0, m;
    MONEY_RE.lastIndex = 0;
    while((m = MONEY_RE.exec(text))){
      if(m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      const el = isSvg ? document.createElementNS('http://www.w3.org/2000/svg','tspan') : document.createElement('span');
      el.setAttribute('class','money-blur');
      el.textContent = m[0];
      frag.appendChild(el);
      last = m.index + m[0].length;
    }
    if(last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  });
}
(function(){
  const root = document.getElementById('view-dashboard');
  let scheduled = false;
  const obs = new MutationObserver(()=>{
    if(scheduled) return;
    scheduled = true;
    requestAnimationFrame(()=>{
      scheduled = false;
      obs.disconnect();
      try{ markDashboardMoney(); syncSvgMask(); }catch(e){}
      obs.observe(root, { childList:true, subtree:true, characterData:true });
    });
  });
  try{ markDashboardMoney(); syncSvgMask(); }catch(e){}
  obs.observe(root, { childList:true, subtree:true, characterData:true });
})();
document.getElementById('salario-cancel').addEventListener('click', ()=>{
  document.getElementById('salario-modal').classList.remove('show');
  salarioModalOwner = null;
  salarioModalCategory = null;
});
document.getElementById('salario-confirm').addEventListener('click', ()=>{
  if(!salarioModalOwner || !salarioModalCategory) return;
  const data = document.getElementById('salario-data').value;
  if(!data){ showToast('Escolhe o dia em que recebeste.'); return; }
  const owner = salarioModalOwner, category = salarioModalCategory;
  const finish = (mode)=>{
    const mKey = monthKey(new Date());
    // Cada clique soma o valor habitual da recorrência à conta à ordem de quem confirmou —
    // cria sempre um novo lançamento (não procura nem reaproveita um já existente).
    const tpl = state.recurring.find(t =>
      t.active && t.kind === 'receita' && t.owner === owner && t.category === category
    );
    const amount = tpl ? templateAmountForMonth(tpl, mKey) : 0;
    const entry = {
      id: uid(), type: 'receita', date: data, owner,
      category, amount, desc: tpl ? tpl.name : category,
      essential: false, templateId: tpl ? tpl.id : undefined, generated: true, immediate: true
    };
    entry.confirmUndo = { lic: JSON.parse(JSON.stringify(state.settings.lastIncomeConfirmedDate[owner] || {})), rc: JSON.parse(JSON.stringify((state.receivableCycles || {})[owner] || null)) };
    state.entries.push(entry);
    if(tpl && tpl.skippedMonths){
      tpl.skippedMonths = tpl.skippedMonths.filter(m => m !== mKey);
    }
    const prevClick = (state.settings.lastIncomeConfirmedDate[owner] || {})['Salário'] || null;
    if(category === 'Salário'){
      // Um novo Salário = um novo ciclo, para quem quer que seja (Afonso ou Leonor) — avança a
      // data de confirmação de TODAS as categorias de receita desta pessoa.
      Object.keys(state.settings.lastIncomeConfirmedDate[owner]).forEach(cat=>{
        state.settings.lastIncomeConfirmedDate[owner][cat] = data;
      });
    }
    state.settings.lastIncomeConfirmedDate[owner][category] = data;
    let owedMsg = '';
    if(category === 'Salário'){
      startReceivableCycle(owner, data, prevClick, mode);
      const owed = cycleTotal(state.receivableCycles[owner].current);
      if(owed > 0.005) owedMsg = ` ${OWNER_LABEL[otherOwnerOf(owner)]} deve-te ${fmtMoney(owed)}.`;
    }
    saveState();
    renderAll();
    document.getElementById('salario-modal').classList.remove('show');
    showToast(`+${fmtMoney(amount)} somados à conta à ordem de ${OWNER_LABEL[owner]}.${owedMsg}`);
    salarioModalOwner = null;
    salarioModalCategory = null;
  };
  if(category === 'Salário' && receivableNeedsDecision(owner)){
    askReceivableDecision(owner, decision => { if(decision !== 'cancel') finish(decision); });
  } else {
    finish('replace');
  }
});
// Pergunta mostrada ao clicar "Já recebi: Salário" quando a outra pessoa ainda não pagou o ciclo anterior.
let cycleDecisionCallback = null;
function askReceivableDecision(owner, onDecision){
  const cur = state.receivableCycles[owner].current;
  const other = otherOwnerOf(owner);
  document.getElementById('cycle-decision-text').innerHTML =
    `${OWNER_LABEL[other]} ainda não te pagou <strong>${fmtMoney(cycleTotal(cur))}</strong> (referente a ${cycleMonthsLabel(cur)}). O que fazemos a este valor ao começar o novo ciclo?<br><br>` +
    `<strong>Somar</strong> junta-o ao novo ciclo. <strong>Descartar</strong> deixa de o pedir. <strong>Cancelar</strong> não regista o salário.`;
  cycleDecisionCallback = onDecision;
  document.getElementById('cycle-decision-modal').classList.add('show');
}
function resolveCycleDecision(decision){
  document.getElementById('cycle-decision-modal').classList.remove('show');
  const cb = cycleDecisionCallback;
  cycleDecisionCallback = null;
  if(cb) cb(decision);
}
document.getElementById('cycle-decision-merge').addEventListener('click', ()=> resolveCycleDecision('merge'));
document.getElementById('cycle-decision-discard').addEventListener('click', ()=> resolveCycleDecision('replace'));
document.getElementById('cycle-decision-cancel').addEventListener('click', ()=> resolveCycleDecision('cancel'));
document.getElementById('newcat-confirm').addEventListener('click', ()=>{
  if(!newCatContext) return;
  const name = document.getElementById('newcat-name').value.trim();
  if(!name){ showToast('Escreve um nome para a categoria.'); return; }
  const { kind, selectId } = newCatContext;
  const list = state.customCategories[kind];
  const allExisting = kind==='receita' ? getReceitaCategories() : kind==='despesa' ? getDespesaCategories() : getFuturaCategories();
  const alreadyExists = allExisting.some(c => c.toLowerCase() === name.toLowerCase());
  if(!alreadyExists){
    list.push(name);
    if(kind === 'despesa'){
      state.customCategoryType[name] = document.getElementById('newcat-type').value;
      state.customCategoryGroup[name] = document.getElementById('newcat-group').value;
    }
    saveState();
  }
  if(selectId === 't-categoria') populateCategorySelect(name);
  else if(selectId === 'r-categoria') updateRecFormVisibility(name);
  else if(selectId === 'f-categoria') populateFuturaCategorySelect(name);
  document.getElementById('newcat-modal').classList.remove('show');
  newCatContext = null;
  showToast('Categoria adicionada.');
});

/* ======================= TOAST ======================= */
let toastTimer = null;
(function(){
  const tip = document.getElementById('tip'); if(!tip) return;
  function show(el, x, y){ tip.textContent = el.getAttribute('data-tip'); tip.classList.add('show'); const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width/2)) + 'px'; tip.style.top = Math.max(8, y - r.height - 14) + 'px'; }
  document.addEventListener('mousemove', ev=>{ const el = ev.target.closest && ev.target.closest('[data-tip]'); if(el) show(el, ev.clientX, ev.clientY); else tip.classList.remove('show'); });
  document.addEventListener('mouseleave', ()=> tip.classList.remove('show'));
  window.addEventListener('scroll', ()=> tip.classList.remove('show'), true);
})();
(function(){
  const b = document.getElementById('to-top'); if(!b) return;
  const check = ()=>{ const atEnd = (window.innerHeight + window.scrollY) >= document.documentElement.scrollHeight - 60; b.classList.toggle('show', atEnd && window.scrollY > 200); };
  window.addEventListener('scroll', check, {passive:true}); window.addEventListener('resize', check);
  b.addEventListener('click', ()=> window.scrollTo({top:0, behavior:'smooth'}));
})();
(function(){
  document.addEventListener('click', ev=>{ const b = ev.target.closest && ev.target.closest('[data-proxy]'); if(!b) return; const t = document.getElementById(b.getAttribute('data-proxy')); if(t) t.click(); });
})();
(function(){
  const $ = id=>document.getElementById(id);
  const num = id => { const v = parseFloat(String($(id).value).replace(',','.')); return isNaN(v) ? 0 : v; };
  $('sp-yes').addEventListener('click', ()=>{
    const tpl = state.recurring.find(t => t.active && t.kind==='receita' && t.owner==='afonso' && t.category==='Salário');
    const amt = tpl ? templateAmountForMonth(tpl, new Date().toISOString().slice(0,7)) : 0;
    if(!tpl || !(amt > 0)){ window.__spPlain = true; $('sp-step1').style.display='none'; $('sp-step2').style.display=''; $('sp-t2').textContent='Salário recebido'; $('sp-l2').textContent='Quanto caiu na CGD (€)'; $('sp-go').textContent='Confirmar salário'; $('sp-amount').value=''; setTimeout(()=>$('sp-amount').focus(),60); return; }
    $('salphase-modal').classList.remove('show'); if(window.__cgdConfirm) window.__cgdConfirm(null);
  });
  $('sp-no').addEventListener('click', ()=>{ window.__spPlain=false; $('sp-t2').textContent='Salário fase 1'; $('sp-l2').textContent='Quanto caiu na CGD nesta fase (€)'; $('sp-go').textContent='Confirmar fase 1'; $('sp-step1').style.display='none'; $('sp-step2').style.display=''; $('sp-amount').value=''; setTimeout(()=>$('sp-amount').focus(),60); });
  $('sp-go').addEventListener('click', ()=>{ const v = num('sp-amount'); if(v<=0){ showToast('Escreve o valor que caiu na CGD.'); return; } $('salphase-modal').classList.remove('show'); if(window.__cgdConfirm){ if(window.__spPlain) window.__cgdConfirm(null, v); else window.__cgdConfirm(v); } });
  function diffTxt(){ const d = Math.round((num('ph2-cgd')-num('ph2-transf'))*100)/100; $('ph2-diff').textContent = d>0.004 ? 'Ficam '+fmtMoney(d)+' na CGD (não contam como disponível).' : (d<-0.004 ? 'Atenção: transferes mais do que o que caiu.' : ''); }
  $('ph2-cgd').addEventListener('input', ()=>{ if(!$('ph2-transf').dataset.touched) $('ph2-transf').value = $('ph2-cgd').value; diffTxt(); });
  $('ph2-transf').addEventListener('input', ()=>{ $('ph2-transf').dataset.touched = '1'; diffTxt(); });
  document.addEventListener('click', ev=>{
    if(!(ev.target.closest && ev.target.closest('[data-ph2]'))) return;
    const p = state.cgd.phase2;
    $('ph2-cgd').value = p ? p.cgd : ''; $('ph2-transf').value = p ? p.transfer : ''; $('ph2-transf').dataset.touched = p ? '1' : '';
    $('ph2-undo').style.display = p ? '' : 'none'; $('ph2-ok').textContent = p ? 'Guardar alterações' : 'Confirmar fase 2'; diffTxt();
    $('ph2-date').value = p && p.date ? p.date : todayISO(); $('ph2-date').max = todayISO();
    $('ph2-modal').classList.add('show'); setTimeout(()=>$('ph2-cgd').focus(),60);
  });
  $('ph2-ok').addEventListener('click', ()=>{
    const cgd = num('ph2-cgd'), tr = num('ph2-transf'), pd = $('ph2-date').value || todayISO();
    if(cgd<=0){ showToast('Escreve o valor que caiu na CGD.'); return; }
    if(tr<0 || tr>cgd+0.004){ showToast('A transferência não pode ser maior que o salário.'); return; }
    snapUndo();
    const old = state.cgd.phase2;
    if(old && old.entryId) state.entries = state.entries.filter(x=>x.id !== old.entryId);
    let entryId = null;
    if(tr > 0.004){
      const entry = { id: uid(), type:'receita', date: pd, owner:'afonso', category:'Salário', amount: tr, desc:'Salário fase 2 · CGD para ActivoBank', essential:false, immediate:true, generated:true, salaryPhase2:true, templateId: state.cgd.templateId || undefined };
      state.entries.push(entry); entryId = entry.id;
    }
    state.cgd.phase2 = { cgd, transfer: tr, date: pd, entryId };
    saveState(); $('ph2-modal').classList.remove('show'); renderAll();
    showToast('Fase 2 registada: +' + fmtMoney(tr) + ' na conta à ordem (ActivoBank).', true);
  });
  $('ph2-cancel').addEventListener('click', ()=>$('ph2-modal').classList.remove('show'));
  $('sp-cancel1').addEventListener('click', ()=>$('salphase-modal').classList.remove('show'));
  $('sp-cancel2').addEventListener('click', ()=>$('salphase-modal').classList.remove('show'));
  $('ph2-undo').addEventListener('click', ()=>{
    const old = state.cgd.phase2; if(!old) return;
    snapUndo();
    if(old.entryId) state.entries = state.entries.filter(x=>x.id !== old.entryId);
    state.cgd.phase2 = null; saveState(); $('ph2-modal').classList.remove('show'); renderAll(); showToast('Fase 2 anulada.', true);
  });
})();

/* ======================= FEATURES OPCIONAIS (por pessoa) ======================= */
const FEAT_LIST=[
 {k:'transfers',view:'transferencias',name:'Transferências',desc:'Movimentos entre contas (ordem, poupança, investimento).'},
 {k:'futuras',view:'futuras',name:'Despesas Futuras',desc:'Compras e gastos que já sabes que vêm aí.'},
 {k:'projecoes',view:'projecoes',name:'Projeções',desc:'Como o teu dinheiro evolui nos próximos meses e anos.'},
 {k:'orcamento',view:'orcamento',name:'Orçamento anual',desc:'Previsão do ano: receitas, despesas e para onde vai a sobra.'},
 {k:'credito',view:'credito',name:'Crédito Habitação',desc:'Prestação, amortizações e dívida restante.'},
 {k:'investimentos',view:'investimentos',name:'Investimentos',desc:'Produtos, rendimentos e contribuições.'},
 {k:'solar',view:'solar',name:'Painéis Solares',desc:'Produção, vendas e retorno do investimento.'}];
function curUserKey(){ const k = (usingLocalOnlyMode ? 'local' : (window.__userKey||'local')); return String(k).toLowerCase().replace(/[.#$\/\[\]]/g,'_'); }
function featHasData(){ return state.entries.length>0 || state.transfers.length>0 || (state.mortgage.principalInicial||0)>0 || state.investmentProducts.length>0 || state.future.length>0; }
function featOn(k){ const m=(state.settings.features||{})[curUserKey()]; if(m) return !!m[k]; return featHasData(); }
function featViewOn(view){ const f=FEAT_LIST.find(x=>x.view===view); return !f || featOn(f.k); }
function featAllOn(){ return FEAT_LIST.every(f=>featOn(f.k)); }
function hasLoanCfg(){ return featOn('credito') && (state.mortgage.principalInicial||0) > 0 && (state.mortgage.installment||0) > 0; }
function featStore(){ // fixa as definições desta pessoa (a partir do estado por defeito) antes de editar
  const s=state.settings; s.features = s.features||{}; const key=curUserKey();
  if(!s.features[key]){ const o={}; const on=featHasData(); FEAT_LIST.forEach(f=>o[f.k]=on); s.features[key]=o; }
  return s.features[key];
}
function applyFeatures(){
  FEAT_LIST.forEach(f=>{
    const on=featOn(f.k);
    const b=document.querySelector('.navlist button[data-view="'+f.view+'"]'); if(b) b.classList.toggle('feat-off', !on);
    const o=document.querySelector('#mobile-nav-select option[value="'+f.view+'"]'); if(o){ o.hidden=!on; o.disabled=!on; }
    document.querySelectorAll('[data-feat="'+f.k+'"]').forEach(el=>el.classList.toggle('feat-hide', !on));
  });
  const nf=document.getElementById('nav-feat'); if(nf) nf.classList.toggle('feat-hidden', featAllOn());
  const act=document.querySelector('.view.active'); if(act && !featViewOn(act.id.replace('view-',''))) switchView('dashboard');
}
function featRowsHtml(){
  const st=(state.settings.features||{})[curUserKey()];
  return FEAT_LIST.map(f=>`<label class="feat-row"><div class="ft"><b>${f.name}</b><span>${f.desc}</span></div><input type="checkbox" data-fk="${f.k}" ${featOn(f.k)?'checked':''}></label>`).join('');
}
function bindFeatRows(box){
  box.querySelectorAll('input[data-fk]').forEach(inp=>inp.addEventListener('change',()=>{
    featStore()[inp.dataset.fk] = inp.checked; saveState(); renderAll(); renderFeatUIs();
  }));
}
function renderFeatUIs(){
  const c=document.getElementById('cfg-feat-list'); if(c){ c.innerHTML=featRowsHtml(); bindFeatRows(c); }
  const m=document.getElementById('feat-modal-list'); if(m && document.getElementById('feat-modal').classList.contains('show')){ m.innerHTML=featRowsHtml(); bindFeatRows(m); }
}
function openFeatModal(fromWelcome){
  featStore();
  const m=document.getElementById('feat-modal-list'); m.innerHTML=featRowsHtml(); bindFeatRows(m);
  document.getElementById('feat-modal').classList.add('show');
}
const CYCLE_OPTS = [
  { k:'salary', name:'Ciclo salarial', desc:'Começa quando recebes o salário e dura até ao seguinte.',
    more:'<ul><li>O ciclo <b>só muda quando carregas em “Já recebi: Salário”</b> — podes receber a dia 5 ou 25, a app acompanha.</li><li>Gastos, orçamento, poupança e “Quanto me devem” contam <b>desde esse dia</b> até ao próximo salário.</li><li>Ao carregar, a app pergunta se o salário veio de uma vez ou em duas fases e abre a lista do que fazer na conta.</li><li>Ideal se o teu dinheiro “reinicia” com o ordenado. Se te esqueceres de carregar, o ciclo anterior continua aberto.</li></ul>' },
  { k:'month',  name:'Ciclo mensal',   desc:'Do dia 1 ao último dia de cada mês, sem confirmar nada.',
    more:'<ul><li>O ciclo muda <b>sozinho no dia 1</b> de cada mês — não precisas de confirmar nada.</li><li>Gastos, orçamento, poupança e “Quanto me devem” contam do <b>dia 1 ao último dia</b> do mês.</li><li>O botão “Já recebi: Salário” continua disponível se quiseres usar a lista de verificação da conta, mas <b>não muda o ciclo</b>.</li><li>Ideal se não tens data fixa de salário ou preferes contas por mês de calendário.</li></ul>' }];
let welcomeCycleChoice = null;
function cycleRowsHtml(cur, name, detailed){
  return CYCLE_OPTS.map(o=>`<label class="cyc-row"><input type="radio" name="${name}" value="${o.k}" ${cur===o.k?'checked':''}><div class="ft"><b>${o.name}</b><span>${o.desc}</span>${detailed?`<div class="cyc-more">${o.more}</div>`:''}</div></label>`).join('');
}
function renderCycleUIs(){
  const c = document.getElementById('cfg-cycle-list');
  if(c){ c.innerHTML = cycleRowsHtml(cycleMode(), 'cfgcyc');
    c.querySelectorAll('input[name=cfgcyc]').forEach(inp=>inp.addEventListener('change', ()=>{ const to = inp.value; renderCycleUIs(); askCycleChange(to); })); }
}
function askCycleChange(to){
  if(to === cycleMode()) return;
  const m = document.getElementById('cycle-confirm-modal');
  document.getElementById('cycle-confirm-t').textContent = to === 'month' ? 'Mudar para ciclo mensal?' : 'Mudar para ciclo salarial?';
  document.getElementById('cycle-confirm-b').innerHTML = to === 'month'
    ? 'Todas as contas (gastos, orçamento, poupança e histórico) passam a contar do <b>dia 1 ao último dia de cada mês</b>, incluindo o mês em curso. Os teus registos não mudam.'
    : 'Todas as contas passam a contar <b>desde o último “Já recebi: Salário”</b> até ao seguinte, incluindo o ciclo em curso. Os teus registos não mudam.';
  m.dataset.to = to; m.classList.add('show');
}
function applyCycleMode(to){
  state.settings.cycleMode = to; saveState(); renderAll();
  showToast(to === 'month' ? 'Ciclo mensal ativo: as contas contam do dia 1 ao fim do mês.' : 'Ciclo salarial ativo: as contas contam desde o último salário.', false);
}
function markWelcomeSeen(){ if(welcomeCycleChoice) state.settings.cycleMode = welcomeCycleChoice; featStore(); const s=state.settings; s.welcomeSeen=s.welcomeSeen||{}; s.welcomeSeen[curUserKey()]=true; saveState(); renderAll(); }
function maybeShowWelcome(force){
  if(!force && ((state.settings.welcomeSeen||{})[curUserKey()])) return;
  welcomeCycleChoice = (state.settings.cycleMode === 'month' || state.settings.cycleMode === 'salary') ? state.settings.cycleMode : null;
  const wl = document.getElementById('welcome-cycle-list');
  wl.innerHTML = cycleRowsHtml(welcomeCycleChoice, 'welcyc', true);
  const syncWl = ()=>{ ['welcome-read','welcome-choose'].forEach(id=>{ const b=document.getElementById(id); b.disabled = !welcomeCycleChoice; b.style.opacity = welcomeCycleChoice ? '' : '.45'; }); const h=document.getElementById('welcome-need'); if(h) h.style.display = welcomeCycleChoice ? 'none' : ''; };
  wl.querySelectorAll('input[name=welcyc]').forEach(inp=>inp.addEventListener('change', ()=>{ welcomeCycleChoice = inp.value; syncWl(); }));
  syncWl();
  document.getElementById('welcome-modal').classList.add('show');
}
(function(){
  const $=id=>document.getElementById(id);
  $('nav-feat').addEventListener('click',()=>{ closeMobileMenu(); openFeatModal(false); });
  $('feat-modal-ok').addEventListener('click',()=>$('feat-modal').classList.remove('show'));
  $('welcome-read').addEventListener('click',()=>{ if(!welcomeCycleChoice) return; $('welcome-modal').classList.remove('show'); markWelcomeSeen(); });
  $('welcome-choose').addEventListener('click',()=>{ if(!welcomeCycleChoice) return; $('welcome-modal').classList.remove('show'); markWelcomeSeen(); openFeatModal(true); });
  $('cfg-show-welcome').addEventListener('click',()=>maybeShowWelcome(true));
  $('cycle-confirm-no').addEventListener('click',()=>{ $('cycle-confirm-modal').classList.remove('show'); renderCycleUIs(); });
  $('cycle-confirm-yes').addEventListener('click',()=>{ const to = $('cycle-confirm-modal').dataset.to; $('cycle-confirm-modal').classList.remove('show'); applyCycleMode(to); });
  $('feat-modal').addEventListener('click',e=>{ if(e.target.id==='feat-modal') $('feat-modal').classList.remove('show'); });
})();
let undoSnap = null;
function snapUndo(){ try{ undoSnap = JSON.stringify(state); }catch(e){ undoSnap = null; } }
function undoLast(){
  if(!undoSnap) return;
  try{ state = loadFromParsed(JSON.parse(undoSnap)); }catch(e){ console.error(e); return; }
  undoSnap = null; saveState(); renderAll(); showToast('Anulado.');
}
function showToast(msg, withUndo){
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.toggle('has-undo', !!(withUndo && undoSnap));
  if(withUndo && undoSnap){
    const b = document.createElement('button'); b.type='button'; b.className='toast-undo'; b.textContent='Anular';
    b.onclick = ()=>{ el.classList.remove('show'); undoLast(); };
    el.appendChild(b);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=> el.classList.remove('show'), (withUndo && undoSnap) ? 7000 : 2600);
}

/* ======================= INIT (Firebase Auth + Firestore) ======================= */
let firestoreUnsubscribe = null;
let isApplyingRemoteSnapshot = false;

function showApp(){
  document.getElementById('login-overlay').style.display = 'none';
  document.getElementById('app-root').style.display = '';
  document.body.classList.add('app-on');
}
function showLogin(){
  document.body.classList.remove('app-on');
  document.getElementById('login-overlay').style.display = 'flex';
  document.getElementById('app-root').style.display = 'none';
  document.getElementById('login-error').style.display = 'none';
}

// Compara dois estados pelo conteúdo (como ficariam gravados), ignorando a ordem das chaves.
function sameStateData(a, b){
  const A = JSON.parse(JSON.stringify(a)), B = JSON.parse(JSON.stringify(b));
  const eq = (x, y)=>{
    if(x === y) return true;
    if(!x || !y || typeof x !== 'object' || typeof y !== 'object' || Array.isArray(x) !== Array.isArray(y)) return false;
    const kx = Object.keys(x); if(kx.length !== Object.keys(y).length) return false;
    for(const k of kx){ if(!Object.prototype.hasOwnProperty.call(y, k) || !eq(x[k], y[k])) return false; }
    return true;
  };
  return eq(A, B);
}
function subscribeToFirestore(){
  const bridge = window.firebaseBridge;
  if(firestoreUnsubscribe) firestoreUnsubscribe();
  let gotFirstSnapshot = false;
  firestoreUnsubscribe = bridge.subscribe(function(docSnap){
    // Cada gravação nossa volta logo como "eco" (hasPendingWrites = ainda a caminho do servidor).
    // Se, depois de normalizado, o eco for igual ao que já temos, redesenhar daria exatamente o
    // mesmo resultado — por isso salta-se. Alterações de outro dispositivo nunca têm esta marca.
    if(gotFirstSnapshot && docSnap.metadata && docSnap.metadata.hasPendingWrites && docSnap.exists()){
      try{ if(sameStateData(loadFromParsed(docSnap.data()), state)) return; }catch(e){ /* na dúvida, segue o caminho normal */ }
    }
    gotFirstSnapshot = true;
    isApplyingRemoteSnapshot = true;
    if(docSnap.exists()){
      state = loadFromParsed(docSnap.data());
    } else {
      // Primeira vez a usar a app com esta conta — não há dados na nuvem ainda.
      state = defaultState();
    }
    initTopLevelFieldsFromState();
    renderAll();
    isApplyingRemoteSnapshot = false;
    if(!window.__welcomeChecked){ window.__welcomeChecked = true; maybeShowWelcome(); }
  }, function(err){
    console.error('Erro de sincronização com o Firestore.', err);
    showToast('Erro a sincronizar com a nuvem: ' + err.message);
  });
}

function initFirebaseAuthFlow(){
  const bridge = window.firebaseBridge;
  bridge.onAuthChanged(function(user){
    if(user){
      window.__userKey = user.email || user.uid || 'local';
      showApp();
      subscribeToFirestore();
    } else {
      if(firestoreUnsubscribe){ firestoreUnsubscribe(); firestoreUnsubscribe = null; }
      showLogin();
    }
  });

  document.getElementById('login-btn').addEventListener('click', ()=>{
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');
    errorEl.style.display = 'none';
    if(!email || !password){
      errorEl.textContent = 'Preenche o email e a password.';
      errorEl.style.display = 'block';
      return;
    }
    bridge.signIn(email, password).catch(function(err){
      errorEl.textContent = 'Não foi possível iniciar sessão: ' + err.message;
      errorEl.style.display = 'block';
    });
  });
  document.getElementById('login-password').addEventListener('keydown', (ev)=>{
    if(ev.key === 'Enter') document.getElementById('login-btn').click();
  });
  document.getElementById('btn-logout').addEventListener('click', ()=>{
    if(usingLocalOnlyMode){
      usingLocalOnlyMode = false;
      showLogin();
      return;
    }
    bridge.signOut();
  });
}
document.getElementById('login-local-only').addEventListener('click', (ev)=>{
  ev.preventDefault();
  usingLocalOnlyMode = true;
  if(firestoreUnsubscribe){ firestoreUnsubscribe(); firestoreUnsubscribe = null; }
  state = loadState();
  initTopLevelFieldsFromState();
  renderAll();
  showApp();
  if(!window.__welcomeChecked){ window.__welcomeChecked = true; maybeShowWelcome(); }
});

// O SDK do Firebase carrega como módulo (script type="module"), que pode terminar depois deste
// script "clássico" já ter corrido — por isso esperamos pelo aviso de que está pronto, em vez de
// assumir que window.firebaseBridge já existe.
if(window.firebaseBridge && window.firebaseBridge.ready){
  initFirebaseAuthFlow();
} else {
  window.addEventListener('firebase-bridge-ready', initFirebaseAuthFlow, { once:true });
}

// ===== UI v2: textos de ajuda num balão, ao lado do título do cartão =====
(function(){
  const pop = document.createElement('div'); pop.id = 'info-pop'; document.body.appendChild(pop);
  let openBtn = null;
  function closePop(){ pop.style.display='none'; if(openBtn) openBtn.classList.remove('open'); openBtn = null; }
  function openFor(btn){
    const ps = (btn._ps||[]).filter(p=>p.isConnected);
    if(!ps.length){ closePop(); return; }
    pop.innerHTML = ps.map(p=>'<p>'+p.innerHTML+'</p>').join('');
    pop.style.display='block'; pop.classList.remove('above');
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let left = Math.max(8, Math.min(r.left - 12, window.innerWidth - w - 8));
    let top = r.bottom + 10;
    if(top + h > window.innerHeight - 8 && r.top - h - 10 > 8){ top = r.top - h - 10; pop.classList.add('above'); }
    pop.style.left = left+'px'; pop.style.top = top+'px';
    pop.style.setProperty('--arrow-left', Math.max(10, r.left + r.width/2 - left - 6)+'px');
    btn.classList.add('open'); openBtn = btn;
  }
  function enhance(){
    document.querySelectorAll('p.helptext:not([data-h])').forEach(p=>{
      p.setAttribute('data-h','1');
      if(/color\s*:/.test(p.getAttribute('style')||'')) return; // avisos coloridos ficam visíveis
      p.classList.add('help-collapsed');
      const card = p.closest('.card');
      const title = card ? (card.querySelector(':scope > .card-title') || card.querySelector('.card-title')) : null;
      let btn = title ? title.querySelector('.info-btn') : null;
      if(!btn){
        btn = document.createElement('button');
        btn.type='button'; btn.className='info-btn'; btn.textContent='i'; btn.title='Mostrar/esconder explicação';
        btn._ps = [];
        if(title) title.appendChild(btn);
        else { btn.classList.add('standalone'); p.parentNode.insertBefore(btn, p); }
      }
      btn._ps = (btn._ps||[]).filter(x=>x.isConnected).concat(p);
    });
  }
  document.addEventListener('click', ev=>{
    const b = ev.target.closest && ev.target.closest('.info-btn');
    if(b){ ev.stopPropagation(); if(openBtn === b) closePop(); else { closePop(); openFor(b); } return; }
    if(!ev.target.closest('#info-pop')) closePop();
  });
  window.addEventListener('scroll', closePop, true);
  window.addEventListener('resize', closePop);
  window.__uiV2 = enhance;
  new MutationObserver(()=>{ requestAnimationFrame(enhance); }).observe(document.body, {childList:true, subtree:true});
  enhance();
})();
})();

/* ===== Guia da app: botões PDF / exportar / importar e atalhos dos chips (antes num 2.º <script>) ===== */
(function(){
  // O PDF vive em guias/ e só é descarregado quando o pedes (antes ia embebido no index.html).
  function dl(){ try{ var a=document.createElement('a'); a.href='guias/Guia_Gestao_Financeira.pdf'; a.download='Guia_Gestao_Financeira.pdf'; document.body.appendChild(a); a.click(); setTimeout(function(){a.remove();},4000);}catch(e){alert('Não foi possível abrir o PDF.');} }
  document.addEventListener('click', e=>{
    const c = e.target.closest('[data-sv-owner]'); if(c){ openSavSubsModal(c.dataset.svOwner); }
    const c2 = e.target.closest('[data-iv-owner]'); if(c2){ openInvSumModal(c2.dataset.ivOwner); }
  }, true);
  document.addEventListener('click',function(e){ var t=e.target.closest&&e.target.closest('#gd-pdf,#gd-exp,#gd-imp'); if(!t)return;
    if(t.id==='gd-pdf')dl(); else if(t.id==='gd-exp'){var b=document.getElementById('btn-export'); b&&b.click();} else {var b2=document.getElementById('btn-import'); b2&&b2.click();} });
})();
