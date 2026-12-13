const $ = s => document.querySelector(s);
const KEY = 'budget-v1';
let db = JSON.parse(localStorage.getItem(KEY) || '{}');
db = Object.assign({income:{}, entries:{}, theme:'auto', cur:'€', budget:0}, db);
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
let view = new Date(); view.setDate(1);
let selected = null, type = 'expense', tab = 'cal', metric = 'expense';

const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const NAME = {expense:'Spent', income:'Earned', give:'Given'};
const COLOR = {expense:'var(--spend)', income:'var(--earn)', give:'var(--give)'};
const ym = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const ymk = (y,m) => `${y}-${String(m+1).padStart(2,'0')}`;
const ymd = (y,m,d) => `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const keyOf = d => ymd(d.getFullYear(), d.getMonth(), d.getDate());
const money = n => `${db.cur}${(Math.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2})}`;

/* ---------- theme ---------- */
function applyTheme(){
  const dark = db.theme==='dark' || (db.theme==='auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#f2f2f7';
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.theme===db.theme));
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ---------- data helpers ---------- */
const sumOn = (k, t) => (db.entries[k]||[]).filter(e=>e.type===t).reduce((a,e)=>a+e.amt,0);

// Month total for one type. For "income", the monthly salary you set is included.
function monthSum(y, m, t, upTo = 31){
  const n = Math.min(upTo, new Date(y,m+1,0).getDate());
  let s = t==='income' ? (+db.income[ymk(y,m)]||0) : 0;
  for(let d=1; d<=n; d++) s += sumOn(ymd(y,m,d), t);
  return s;
}
function sumDays(start, n, t){
  let s = 0;
  for(let i=0; i<n; i++){ const d = new Date(start); d.setDate(start.getDate()+i); s += sumOn(keyOf(d), t); }
  return s;
}

/* ---------- calendar ---------- */
function renderCal(){
  const y = view.getFullYear(), m = view.getMonth();
  const inc = monthSum(y,m,'income'), sp = monthSum(y,m,'expense'), gv = monthSum(y,m,'give');
  $('#sumLeft').textContent = money(inc - sp - gv);
  $('#sumIncome').textContent = money(inc);
  $('#sumSpent').textContent = money(sp);
  $('#sumGive').textContent = money(gv);

  const offset = (new Date(y,m,1).getDay()+6)%7;
  const days = new Date(y,m+1,0).getDate();
  const today = new Date();
  let html = '<span class="day empty"></span>'.repeat(offset);
  for(let d=1; d<=days; d++){
    const k = ymd(y,m,d);
    const s = sumOn(k,'expense'), i = sumOn(k,'income'), g = sumOn(k,'give');
    const isToday = today.getFullYear()===y && today.getMonth()===m && today.getDate()===d;
    html += `<button class="day ${isToday?'today':''}" data-d="${d}"><span class="n">${d}</span>
      <span class="amt">${s?Math.round(s):''}</span>
      <span class="dots">${i?'<i style="background:var(--earn)"></i>':''}${g?'<i style="background:var(--give)"></i>':''}</span></button>`;
  }
  $('#grid').innerHTML = html;
}

function openDay(d){
  selected = ymd(view.getFullYear(), view.getMonth(), d);
  $('#sheetTitle').textContent = new Date(selected+'T12:00').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  renderEntries();
  $('#sheet').classList.remove('hidden');
}
function renderEntries(){
  const list = db.entries[selected]||[];
  $('#entries').innerHTML = list.map((e,i)=>`<li><div>${e.note||NAME[e.type]}
    <small>${NAME[e.type]}</small></div>
    <div><b style="color:${COLOR[e.type]}">${e.type==='income'?'+':'−'}${money(e.amt)}</b>
    <button data-i="${i}" aria-label="Delete">✕</button></div></li>`).join('') || '<li><small>No entries yet</small></li>';
}

/* ---------- shared stats bits ---------- */
function metricSeg(){
  return `<div class="seg" id="metricSeg">` + ['expense','income','give'].map(t =>
    `<button data-m="${t}" class="${metric===t?'on':''}">${NAME[t]}</button>`).join('') + `</div>`;
}
function bars(vals, labels, cur){
  const max = Math.max(...vals, 1);
  return `<div class="bars">` + vals.map((v,i) =>
    `<div class="bar ${i===cur?'cur':''}"><em>${v?Math.round(v):''}</em>
     <div class="col"><u style="height:${v/max*100}%"></u></div><small>${labels[i]}</small></div>`).join('') + `</div>`;
}
function delta(cur, prev, what){
  if(!prev) return cur ? `Nothing ${NAME[metric].toLowerCase()} ${what} to compare with` : `Nothing ${NAME[metric].toLowerCase()} yet`;
  const p = Math.round((cur-prev)/prev*100);
  const up = p>0, good = metric==='income' ? p>=0 : p<=0;
  return `<b class="${good?'good':'bad'}">${up?'▲':'▼'} ${Math.abs(p)}%</b> ${up?'more':'less'} than ${what}`;
}
function wireMetricSeg(){
  const s = $('#metricSeg'); if(!s) return;
  s.onclick = e => { const b = e.target.closest('button'); if(!b) return; metric = b.dataset.m; render(); };
}

/* ---------- stats ---------- */
function renderStats(){
  const t = metric, today = new Date();
  const ws = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  ws.setDate(ws.getDate() - ((ws.getDay()+6)%7));
  const wVals = [], wLbl = [];
  for(let k=7; k>=0; k--){
    const s = new Date(ws); s.setDate(ws.getDate()-7*k);
    wVals.push(sumDays(s,7,t));
    wLbl.push(s.toLocaleDateString('en-US',{month:'short',day:'numeric'}).replace(' ','\u00a0'));
  }
  const elapsed = ((today.getDay()+6)%7) + 1;
  const prevWs = new Date(ws); prevWs.setDate(ws.getDate()-7);
  const wCur = sumDays(ws, elapsed, t), wPrev = sumDays(prevWs, elapsed, t);
  const avg4 = wVals.slice(3,7).reduce((a,b)=>a+b,0)/4;

  const vy = view.getFullYear(), vm = view.getMonth();
  const mVals = [], mLbl = [];
  for(let k=5; k>=0; k--){
    const d = new Date(vy, vm-k, 1);
    mVals.push(monthSum(d.getFullYear(), d.getMonth(), t)); mLbl.push(MON[d.getMonth()]);
  }
  const isNow = vy===today.getFullYear() && vm===today.getMonth();
  const upTo = isNow ? today.getDate() : 31;
  const pd = new Date(vy, vm-1, 1);
  const mCur = monthSum(vy, vm, t, upTo), mPrev = monthSum(pd.getFullYear(), pd.getMonth(), t, upTo);
  const dim = new Date(vy, vm+1, 0).getDate();
  const daily = mCur / (isNow ? today.getDate() : dim);
  const b = db.budget || 0;
  const inc = monthSum(vy,vm,'income'), sp = monthSum(vy,vm,'expense'), gv = monthSum(vy,vm,'give');

  $('#view-stats').innerHTML = `
    ${metricSeg()}
    <div style="--c:${COLOR[t]}">
    <div class="panelcard"><h3>THIS WEEK · ${NAME[t].toUpperCase()}</h3>
      <div class="big">${money(wCur)}</div>
      ${bars(wVals, wLbl, 7)}
      <div class="sub">${delta(wCur, wPrev, 'last week (same days)')}</div>
      ${avg4 ? `<div class="sub">${delta(wCur, avg4/7*elapsed, 'your 4‑week average')}</div>` : ''}
      ${t==='income' ? '<div class="sub">Weekly view counts income entries only, not your monthly salary.</div>' : ''}</div>
    <div class="panelcard"><h3>${MON[vm].toUpperCase()} ${vy} · ${NAME[t].toUpperCase()}</h3>
      <div class="big">${money(mCur)}</div>
      ${bars(mVals, mLbl, 5)}
      <div class="sub">${delta(mCur, mPrev, 'last month' + (isNow ? ' (same days)' : ''))}</div></div>
    <div class="mini">
      <div class="card"><span>Daily avg</span><b>${money(daily)}</b></div>
      <div class="card"><span>${isNow?'On pace for':'Month total'}</span><b>${money(isNow?daily*dim:mCur)}</b></div>
      <div class="card"><span>${t==='expense'?'Budget used':'Net'}</span><b>${t==='expense' ? (b?Math.round(mCur/b*100)+'%':'—') : money(inc-sp-gv)}</b></div>
    </div></div>
    <div class="card list" style="padding:4px 16px">
      <div class="lrow"><i class="dot earn"></i><span>Earned</span><b>${money(inc)}</b></div>
      <div class="lrow"><i class="dot spend"></i><span>Spent</span><b>${money(sp)}</b></div>
      <div class="lrow"><i class="dot give"></i><span>Given</span><b>${money(gv)}</b></div>
      <div class="lrow"><span><b>Left</b></span><b>${money(inc-sp-gv)}</b></div>
    </div>`;
  wireMetricSeg();
}

/* ---------- year ---------- */
function renderYear(){
  const t = metric, y = view.getFullYear(), b = db.budget || 0;
  const rows = MON.map((_,m) => monthSum(y,m,t));
  const tI = MON.reduce((a,_,m)=>a+monthSum(y,m,'income'),0);
  const tS = MON.reduce((a,_,m)=>a+monthSum(y,m,'expense'),0);
  const tG = MON.reduce((a,_,m)=>a+monthSum(y,m,'give'),0);
  const useBudget = t==='expense' && b;
  const ref = useBudget ? b : Math.max(...rows, 1);
  const total = rows.reduce((a,x)=>a+x,0);
  const active = rows.filter(x=>x>0).length || 1;

  $('#view-year').innerHTML = `
    <div class="grid2">
      <div class="card"><div class="k"><i class="dot earn"></i>Earned</div><b>${money(tI)}</b></div>
      <div class="card"><div class="k"><i class="dot spend"></i>Spent</div><b>${money(tS)}</b></div>
      <div class="card"><div class="k"><i class="dot give"></i>Given</div><b>${money(tG)}</b></div>
      <div class="card"><div class="k">Saved</div><b>${money(tI-tS-tG)}</b></div>
    </div>
    ${metricSeg()}
    <div class="panelcard" style="--c:${COLOR[t]}"><h3>${useBudget ? 'SPENT VS. BUDGET OF ' + money(b).toUpperCase() : NAME[t].toUpperCase() + ' PER MONTH'}</h3>
      <div class="rows">` +
      rows.map((v,m) => `<button class="mrow" data-m="${m}">
        <span class="lbl">${MON[m]}</span>
        <span class="track"><div class="fill ${useBudget && v>b?'over':''}" style="width:${Math.min(100,v/ref*100)}%"></div></span>
        <span class="val">${v?money(v):'—'}</span></button>`).join('') +
      `</div><div class="sub">Average ${money(total/active)} per active month. Tap a month to open it.</div></div>`;
  wireMetricSeg();
}

/* ---------- router ---------- */
function render(){
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('hidden', v.id !== 'view-'+tab));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  if(tab==='cal') renderCal();
  if(tab==='stats') renderStats();
  if(tab==='year') renderYear();
  $('#monthLabel').textContent = tab==='year'
    ? view.getFullYear()
    : view.toLocaleDateString('en-US',{month:'long',year:'numeric'});
}

/* ---------- events ---------- */
$('#grid').onclick = e => { const b=e.target.closest('.day'); if(b&&!b.classList.contains('empty')) openDay(+b.dataset.d); };
$('#entries').onclick = e => { const b=e.target.closest('button'); if(!b) return;
  db.entries[selected].splice(+b.dataset.i,1); save(); renderEntries(); render(); };
$('#typeSeg').onclick = e => { const b=e.target.closest('button'); if(!b) return; type=b.dataset.type;
  document.querySelectorAll('#typeSeg button').forEach(x=>x.classList.toggle('on',x===b)); };
$('#entryForm').onsubmit = e => { e.preventDefault();
  const amt = parseFloat($('#amount').value); if(!amt) return;
  (db.entries[selected] ||= []).push({type, amt, note:$('#note').value.trim()});
  save(); e.target.reset(); renderEntries(); render(); };
$('#closeSheet').onclick = () => $('#sheet').classList.add('hidden');

$('#prev').onclick = () => { view.setMonth(view.getMonth() - (tab==='year' ? 12 : 1)); render(); };
$('#next').onclick = () => { view.setMonth(view.getMonth() + (tab==='year' ? 12 : 1)); render(); };

$('#settingsBtn').onclick = () => {
  $('#monthlyIncome').value = db.income[ym(view)] || '';
  $('#budget').value = db.budget || '';
  $('#currency').value = db.cur; applyTheme();
  $('#settings').classList.remove('hidden'); };
$('#themeSeg').onclick = e => { const b=e.target.closest('button'); if(!b) return; db.theme=b.dataset.theme; save(); applyTheme(); };
$('#saveSettings').onclick = () => {
  db.income[ym(view)] = parseFloat($('#monthlyIncome').value) || 0;
  db.budget = parseFloat($('#budget').value) || 0;
  db.cur = $('#currency').value || '€';
  save(); render(); $('#settings').classList.add('hidden'); };
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if(e.target===s) s.classList.add('hidden'); }));

$('#view-year').addEventListener('click', e => {
  const r = e.target.closest('.mrow'); if(!r) return;
  view.setMonth(+r.dataset.m); tab = 'cal'; render();
});
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if(!b) return;
  tab = b.dataset.tab; render(); scrollTo(0,0);
};

applyTheme(); render();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
