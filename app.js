const $ = s => document.querySelector(s);
const KEY = 'budget-v1';
let db = JSON.parse(localStorage.getItem(KEY) || '{"income":{},"entries":{},"theme":"auto","cur":"€","budget":0}');
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
let view = new Date(); view.setDate(1);
let selected = null, type = 'expense', tab = 'cal';

const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const ym = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const ymd = (y,m,d) => `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const keyOf = d => ymd(d.getFullYear(), d.getMonth(), d.getDate());
const money = n => `${db.cur}${(Math.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2})}`;

/* ---------- theme ---------- */
function applyTheme(){
  const dark = db.theme==='dark' || (db.theme==='auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.theme===db.theme));
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

/* ---------- data helpers ---------- */
const spentOn = k => (db.entries[k]||[]).filter(e=>e.type==='expense').reduce((a,e)=>a+e.amt,0);

function monthSpent(y, m, upTo = 31){
  const n = Math.min(upTo, new Date(y,m+1,0).getDate());
  let s = 0; for(let d=1; d<=n; d++) s += spentOn(ymd(y,m,d));
  return s;
}
function monthIncome(y, m){
  const k = `${y}-${String(m+1).padStart(2,'0')}`;
  let extra = 0;
  for(let d=1; d<=new Date(y,m+1,0).getDate(); d++)
    (db.entries[ymd(y,m,d)]||[]).forEach(e => { if(e.type==='income') extra += e.amt; });
  return (+db.income[k]||0) + extra;
}
function sumDays(start, n){
  let s = 0;
  for(let i=0; i<n; i++){ const d = new Date(start); d.setDate(start.getDate()+i); s += spentOn(keyOf(d)); }
  return s;
}

/* ---------- calendar ---------- */
function renderCal(){
  const y = view.getFullYear(), m = view.getMonth();
  const spent = monthSpent(y,m), income = monthIncome(y,m);
  $('#sumIncome').textContent = money(income);
  $('#sumSpent').textContent = money(spent);
  $('#sumLeft').textContent = money(income - spent);

  const offset = (new Date(y,m,1).getDay()+6)%7;
  const days = new Date(y,m+1,0).getDate();
  const today = new Date();
  let html = '<span class="day empty"></span>'.repeat(offset);
  for(let d=1; d<=days; d++){
    const list = db.entries[ymd(y,m,d)]||[];
    const sp = list.filter(e=>e.type==='expense').reduce((a,e)=>a+e.amt,0);
    const inc = list.filter(e=>e.type==='income').reduce((a,e)=>a+e.amt,0);
    const isToday = today.getFullYear()===y && today.getMonth()===m && today.getDate()===d;
    html += `<button class="day ${isToday?'today':''}" data-d="${d}"><span class="n">${d}</span>
      ${sp?`<span class="amt">−${Math.round(sp)}</span>`:''}${inc?`<span class="inc">+${Math.round(inc)}</span>`:''}</button>`;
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
  $('#entries').innerHTML = list.map((e,i)=>`<li><div>${e.note||(e.type==='expense'?'Expense':'Income')}
    <small>${e.type==='expense'?'Spent':'Earned'}</small></div>
    <div><b style="color:${e.type==='expense'?'var(--danger)':'#30d158'}">${e.type==='expense'?'−':'+'}${money(e.amt)}</b>
    <button data-i="${i}" aria-label="Delete">✕</button></div></li>`).join('') || '<li><small>No entries yet</small></li>';
}

/* ---------- stats ---------- */
function bars(vals, labels, cur){
  const max = Math.max(...vals, 1);
  return `<div class="bars">` + vals.map((v,i) =>
    `<div class="bar ${i===cur?'cur':''}"><em>${v?Math.round(v):''}</em>
     <div class="col"><u style="height:${v/max*100}%"></u></div><small>${labels[i]}</small></div>`).join('') + `</div>`;
}
function delta(cur, prev, what){
  if(!prev) return cur ? `No spending ${what} to compare with` : 'No spending yet';
  const p = Math.round((cur-prev)/prev*100);
  return `<b class="${p<=0?'good':'bad'}">${p<=0?'▼':'▲'} ${Math.abs(p)}%</b> ${p<=0?'less':'more'} than ${what}`;
}

function renderStats(){
  const today = new Date();
  // Weekly (Monday start), last 8 weeks
  const ws = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  ws.setDate(ws.getDate() - ((ws.getDay()+6)%7));
  const wVals = [], wLbl = [];
  for(let k=7; k>=0; k--){
    const s = new Date(ws); s.setDate(ws.getDate()-7*k);
    wVals.push(sumDays(s,7));
    wLbl.push(s.toLocaleDateString('en-US',{month:'short',day:'numeric'}).replace(' ','\u00a0'));
  }
  const elapsed = ((today.getDay()+6)%7) + 1;
  const prevWs = new Date(ws); prevWs.setDate(ws.getDate()-7);
  const wCur = sumDays(ws, elapsed), wPrev = sumDays(prevWs, elapsed);
  const last4 = wVals.slice(3,7), avg4 = last4.reduce((a,b)=>a+b,0)/4;

  // Monthly, 6 months ending at the viewed month
  const vy = view.getFullYear(), vm = view.getMonth();
  const mVals = [], mLbl = [];
  for(let k=5; k>=0; k--){
    const d = new Date(vy, vm-k, 1);
    mVals.push(monthSpent(d.getFullYear(), d.getMonth())); mLbl.push(MON[d.getMonth()]);
  }
  const isNow = vy===today.getFullYear() && vm===today.getMonth();
  const upTo = isNow ? today.getDate() : 31;
  const pd = new Date(vy, vm-1, 1);
  const mCur = monthSpent(vy, vm, upTo), mPrev = monthSpent(pd.getFullYear(), pd.getMonth(), upTo);
  const dim = new Date(vy, vm+1, 0).getDate();
  const daily = mCur / (isNow ? today.getDate() : dim);
  const pace = daily * dim;
  const b = db.budget || 0;

  $('#view-stats').innerHTML = `
    <div class="panelcard"><h3>This week</h3>
      <div class="big">${money(wCur)}</div>
      ${bars(wVals, wLbl, 7)}
      <div class="sub">${delta(wCur, wPrev, 'last week (same days)')}</div>
      <div class="sub">${avg4 ? delta(wCur, avg4/7*elapsed, 'your 4‑week average') : ''}</div></div>
    <div class="panelcard"><h3>${MON[vm]} ${vy}</h3>
      <div class="big">${money(mCur)}</div>
      ${bars(mVals, mLbl, 5)}
      <div class="sub">${delta(mCur, mPrev, 'last month' + (isNow ? ' (same days)' : ''))}</div></div>
    <div class="mini">
      <div class="card"><span>Daily avg</span><b>${money(daily)}</b></div>
      <div class="card"><span>${isNow?'On pace for':'Total'}</span><b>${money(isNow?pace:mCur)}</b></div>
      <div class="card accent"><span>Budget</span><b>${b ? Math.round(mCur/b*100)+'%' : '—'}</b></div>
    </div>`;
}

/* ---------- year ---------- */
function renderYear(){
  const y = view.getFullYear(), b = db.budget || 0;
  const data = MON.map((_,m) => ({ s: monthSpent(y,m), i: monthIncome(y,m) }));
  const tS = data.reduce((a,x)=>a+x.s,0), tI = data.reduce((a,x)=>a+x.i,0);
  const ref = b || Math.max(...data.map(x=>x.s), 1);
  const active = data.filter(x=>x.s>0).length || 1;
  $('#view-year').innerHTML = `
    <section class="cards">
      <div class="card"><span>Income</span><b>${money(tI)}</b></div>
      <div class="card"><span>Spent</span><b>${money(tS)}</b></div>
      <div class="card accent"><span>Saved</span><b>${money(tI-tS)}</b></div>
    </section>
    <div class="panelcard"><h3>${b ? 'Spent vs. monthly budget of ' + money(b) : 'Spent per month'}</h3>
      <div class="rows" style="margin-top:14px">` +
      data.map((x,m) => `<button class="mrow" data-m="${m}">
        <span class="lbl">${MON[m]}</span>
        <span class="track"><div class="fill ${b && x.s>b?'over':''}" style="width:${Math.min(100,x.s/ref*100)}%"></div></span>
        <span class="val ${b && x.s>b?'bad':''}">${x.s?money(x.s):'—'}</span></button>`).join('') +
      `</div><div class="sub">Average ${money(tS/active)} per month with spending. Tap a month to open it.</div></div>`;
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

$('#view-year').onclick = e => {
  const r = e.target.closest('.mrow'); if(!r) return;
  view.setMonth(+r.dataset.m); tab = 'cal'; render();
};
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if(!b) return;
  tab = b.dataset.tab; render(); scrollTo(0,0);
};

applyTheme(); render();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
