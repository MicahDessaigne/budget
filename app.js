const $ = s => document.querySelector(s);
const KEY = 'budget-v1';
let db = JSON.parse(localStorage.getItem(KEY) || '{}');
db = Object.assign({income:{}, entries:{}, theme:'auto', cur:'€', budget:0, salary:0, bal:null}, db);
const save = () => localStorage.setItem(KEY, JSON.stringify(db));

let view = new Date(); view.setDate(1);
let sel = null, type = 'expense', tab = 'cal', metric = 'expense', editing = null;

const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const NAME = {expense:'Spent', income:'Earned', give:'Given'};
const COLOR = {expense:'var(--spend)', income:'var(--earn)', give:'var(--give)'};
const ymk = (y,m) => `${y}-${String(m+1).padStart(2,'0')}`;
const ymd = (y,m,d) => `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const keyOf = d => ymd(d.getFullYear(), d.getMonth(), d.getDate());
const fmt = n => (Math.round(Math.abs(n)*100)/100).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2});
const money = n => `${n<-0.004?'−':''}${db.cur}${fmt(n)}`;
const longDate = k => new Date(k+'T12:00').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});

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
function salaryFor(y, m){
  const o = +db.income[ymk(y,m)];
  return o > 0 ? o : (+db.salary || 0);
}
function monthSum(y, m, t, upTo = 31){
  const n = Math.min(upTo, new Date(y,m+1,0).getDate());
  let s = t==='income' ? salaryFor(y,m) : 0;
  for(let d=1; d<=n; d++) s += sumOn(ymd(y,m,d), t);
  return s;
}
function sumDays(start, n, t){
  let s = 0;
  for(let i=0; i<n; i++){ const d = new Date(start); d.setDate(start.getDate()+i); s += sumOn(keyOf(d), t); }
  return s;
}

/* ---------- balance ---------- */
function balInfo(endKey){
  const b = db.bal; if(!b) return null;
  const r = {start:+b.amt||0, salary:0, earned:0, spent:0, given:0};
  const [sy,sm] = b.date.split('-').map(Number);
  const [ey,em] = endKey.split('-').map(Number);
  const n = (ey*12+em-1) - (sy*12+sm-1);
  for(let i=0; i<=n; i++){
    const idx = sy*12+sm-1+i, y = Math.floor(idx/12), m = idx%12, k = ymd(y,m,1);
    if(k >= b.date && k <= endKey) r.salary += salaryFor(y,m);
  }
  for(const k in db.entries){
    if(k < b.date || k > endKey) continue;
    db.entries[k].forEach(e => {
      if(e.type==='income') r.earned += e.amt;
      else if(e.type==='expense') r.spent += e.amt;
      else r.given += e.amt;
    });
  }
  r.total = r.start + r.salary + r.earned - r.spent - r.given;
  return r;
}
function renderBal(){
  const today = new Date(), tk = keyOf(today);
  const info = balInfo(tk);
  if(!info){
    $('#view-bal').innerHTML = `
      <div class="balhero"><div class="k">Total balance</div><div class="total">—</div>
      <div class="asof">Enter how much money you have right now. From then on, your income, earnings, spending and gifts update it automatically.</div></div>
      <button class="primary" id="setBal">Set Starting Balance</button>`;
    return;
  }
  // month-end history
  const pts = [];
  for(let k=5; k>=0; k--){
    const d = new Date(today.getFullYear(), today.getMonth()-k, 1);
    const end = k===0 ? tk : ymd(d.getFullYear(), d.getMonth(), new Date(d.getFullYear(), d.getMonth()+1, 0).getDate());
    if(end < db.bal.date) continue;
    pts.push({v: balInfo(end).total, l: MON[d.getMonth()]});
  }
  let chart = '<div class="sub">The chart appears once you have two month-ends of history.</div>';
  if(pts.length >= 2){
    const W=320,H=130,P=18, lo=Math.min(...pts.map(p=>p.v)), hi=Math.max(...pts.map(p=>p.v)), rg=(hi-lo)||1;
    const X = i => P + i*(W-2*P)/(pts.length-1), Y = v => 14 + (H-44)*(1-(v-lo)/rg);
    const line = pts.map((p,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
    chart = `<svg class="chart" viewBox="0 0 ${W} ${H}">
      <path d="${line} L${X(pts.length-1)} ${H-22} L${X(0)} ${H-22} Z" fill="var(--accent)" opacity=".12"/>
      <path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${pts.map((p,i)=>`<circle cx="${X(i)}" cy="${Y(p.v)}" r="3.5" fill="var(--accent)"/>
        <text x="${X(i)}" y="${H-6}" text-anchor="middle">${p.l}</text>`).join('')}
      <text x="${X(pts.length-1)}" y="${Y(pts[pts.length-1].v)-9}" text-anchor="end" style="fill:var(--text);font-weight:600">${money(pts[pts.length-1].v)}</text></svg>`;
  }
  $('#view-bal').innerHTML = `
    <div class="balhero"><div class="k">Total balance</div>
      <div class="total">${money(info.total)}</div>
      <div class="asof">As of today · started ${longDate(db.bal.date)}</div></div>
    <ul class="group">
      <li class="row"><span>Starting balance</span><b>${money(info.start)}</b></li>
      <li class="row"><span><i class="dot earn"></i>&nbsp; Monthly income</span><b style="color:var(--earn)">+${money(info.salary)}</b></li>
      <li class="row"><span><i class="dot earn"></i>&nbsp; Earned</span><b style="color:var(--earn)">+${money(info.earned)}</b></li>
      <li class="row"><span><i class="dot spend"></i>&nbsp; Spent</span><b style="color:var(--spend)">−${money(info.spent)}</b></li>
      <li class="row"><span><i class="dot give"></i>&nbsp; Given</span><b style="color:var(--give)">−${money(info.given)}</b></li>
    </ul>
    <div class="panelcard"><h3>LAST 6 MONTHS</h3>${chart}</div>
    <div class="group"><button class="row" id="setBal" style="color:var(--accent)">Edit Starting Balance</button></div>
    <p class="foot" style="margin-top:-8px">Monthly income is added on the 1st of each month, starting with the first month that begins on or after your start date.</p>`;
}

/* ---------- calendar ---------- */
function setSelForView(){
  const t = new Date();
  sel = (t.getFullYear()===view.getFullYear() && t.getMonth()===view.getMonth())
    ? keyOf(t) : ymd(view.getFullYear(), view.getMonth(), 1);
}
function renderCal(){
  const y = view.getFullYear(), m = view.getMonth();
  const inc = monthSum(y,m,'income'), sp = monthSum(y,m,'expense'), gv = monthSum(y,m,'give');
  $('#sumLeft').textContent = money(inc - sp - gv);
  $('#sumIncome').textContent = money(inc);
  $('#sumSpent').textContent = money(sp);
  $('#sumGive').textContent = money(gv);

  const offset = (new Date(y,m,1).getDay()+6)%7;
  const days = new Date(y,m+1,0).getDate();
  const tk = keyOf(new Date());
  let html = '<span class="day empty"></span>'.repeat(offset);
  for(let d=1; d<=days; d++){
    const k = ymd(y,m,d);
    const dots = ['expense','income','give'].filter(t => sumOn(k,t) > 0)
      .map(t => `<i style="background:${COLOR[t]}"></i>`).join('');
    html += `<button class="day ${k===tk?'today':''} ${k===sel?'sel':''}" data-k="${k}">
      <span class="n">${d}</span><span class="dots">${dots}</span></button>`;
  }
  const trail = (7 - (offset+days)%7) % 7;
  html += '<span class="day empty"></span>'.repeat(trail);
  $('#grid').innerHTML = html;
  renderDay();
}
function renderDay(){
  const list = db.entries[sel] || [];
  $('#dayTitle').textContent = longDate(sel);
  const net = list.reduce((a,e)=>a + (e.type==='income'?e.amt:-e.amt), 0);
  $('#dayNet').textContent = list.length ? money(net) : '';
  $('#dayList').innerHTML = list.map((e,i) => `<li class="row" data-i="${i}" style="cursor:pointer">
      <span><i class="dot" style="background:${COLOR[e.type]}"></i>&nbsp; ${e.note || NAME[e.type]}<small>${NAME[e.type]}</small></span>
      <b style="color:${COLOR[e.type]}">${e.type==='income'?'+':'−'}${money(e.amt).replace('−','')}</b></li>`).join('')
    || '<li class="row empty-row">No entries</li>';
}

/* ---------- entry sheet ---------- */
function openSheet(id){ $(id).classList.remove('hidden'); }
function closeSheets(){ document.querySelectorAll('.sheet').forEach(s => s.classList.add('hidden')); document.activeElement && document.activeElement.blur(); }
function setType(t){
  type = t;
  document.querySelectorAll('#typeSeg button').forEach(x => x.classList.toggle('on', x.dataset.type===t));
}
function openEntry(i = null){
  editing = i;
  const e = i!==null ? db.entries[sel][i] : null;
  setType(e ? e.type : 'expense');
  $('#amount').value = e ? e.amt : '';
  $('#note').value = e ? e.note : '';
  $('#entryTitle').textContent = e ? 'Edit' : 'New';
  $('#saveEntry').textContent = e ? 'Save' : 'Add';
  $('#delGroup').hidden = !e;
  $('#entryDate').textContent = longDate(sel);
  openSheet('#sheet');
  if(!e) setTimeout(() => $('#amount').focus(), 380);
}

/* ---------- stats helpers ---------- */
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
  const w = NAME[metric].toLowerCase();
  if(!prev) return cur ? `Nothing ${w} ${what} to compare with` : `Nothing ${w} yet`;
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
      ${t==='income' ? '<div class="sub">Weekly view counts earned entries only, not your monthly income.</div>' : ''}</div>
    <div class="panelcard"><h3>${MON[vm].toUpperCase()} ${vy} · ${NAME[t].toUpperCase()}</h3>
      <div class="big">${money(mCur)}</div>
      ${bars(mVals, mLbl, 5)}
      <div class="sub">${delta(mCur, mPrev, 'last month' + (isNow ? ' (same days)' : ''))}</div></div>
    <div class="mini">
      <div class="tile"><span>Daily avg</span><b>${money(daily)}</b></div>
      <div class="tile"><span>${isNow?'On pace for':'Month total'}</span><b>${money(isNow?daily*dim:mCur)}</b></div>
      <div class="tile"><span>${t==='expense'?'Budget used':'Net'}</span><b>${t==='expense' ? (b?Math.round(mCur/b*100)+'%':'—') : money(inc-sp-gv)}</b></div>
    </div></div>
    <ul class="group">
      <li class="row"><span><i class="dot earn"></i>&nbsp; Earned</span><b>${money(inc)}</b></li>
      <li class="row"><span><i class="dot spend"></i>&nbsp; Spent</span><b>${money(sp)}</b></li>
      <li class="row"><span><i class="dot give"></i>&nbsp; Given</span><b>${money(gv)}</b></li>
      <li class="row"><span><b>Left</b></span><b>${money(inc-sp-gv)}</b></li>
    </ul>`;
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
      <div class="tile"><div class="k"><i class="dot earn"></i>Earned</div><b>${money(tI)}</b></div>
      <div class="tile"><div class="k"><i class="dot spend"></i>Spent</div><b>${money(tS)}</b></div>
      <div class="tile"><div class="k"><i class="dot give"></i>Given</div><b>${money(tG)}</b></div>
      <div class="tile"><div class="k">Saved</div><b>${money(tI-tS-tG)}</b></div>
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
  if(tab==='bal') renderBal();
  if(tab==='stats') renderStats();
  if(tab==='year') renderYear();
  $('#title').textContent = tab==='bal' ? 'Balance'
    : tab==='year' ? view.getFullYear()
    : view.toLocaleDateString('en-US',{month:'long'});
  $('#navYear').textContent = view.getFullYear();
  $('#yearLink').style.visibility = (tab==='cal'||tab==='stats') ? 'visible' : 'hidden';
  $('#todayBtn').hidden = tab!=='cal';
  $('#addBtn').hidden = tab!=='cal';
  $('#arrows').hidden = tab==='bal';
}
function shift(n){
  view.setMonth(view.getMonth() + n*(tab==='year' ? 12 : 1));
  setSelForView(); render();
}

/* ---------- events ---------- */
$('#grid').onclick = e => {
  const b = e.target.closest('.day'); if(!b || !b.dataset.k) return;
  sel = b.dataset.k; renderCal();
};
$('#dayList').onclick = e => { const r = e.target.closest('li[data-i]'); if(r) openEntry(+r.dataset.i); };
$('#addBtn').onclick = () => openEntry();
$('#todayBtn').onclick = () => { view = new Date(); view.setDate(1); setSelForView(); render(); };
$('#yearLink').onclick = () => { tab = 'year'; render(); scrollTo(0,0); };
$('#typeSeg').onclick = e => { const b = e.target.closest('button'); if(b) setType(b.dataset.type); };
$('#saveEntry').onclick = () => {
  const amt = parseFloat($('#amount').value);
  if(!(amt > 0)){ $('#amount').focus(); return; }
  const entry = {type, amt, note:$('#note').value.trim()};
  const list = (db.entries[sel] ||= []);
  if(editing!==null) list[editing] = entry; else list.push(entry);
  save(); closeSheets(); render();
};
$('#delEntry').onclick = () => {
  db.entries[sel].splice(editing,1);
  if(!db.entries[sel].length) delete db.entries[sel];
  save(); closeSheets(); render();
};
document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheets);
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if(e.target===s) closeSheets(); }));

$('#prev').onclick = () => shift(-1);
$('#next').onclick = () => shift(1);

/* swipe months on the calendar */
let tx=0, ty=0;
$('#calwrap').addEventListener('touchstart', e => { tx=e.touches[0].clientX; ty=e.touches[0].clientY; }, {passive:true});
$('#calwrap').addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
  if(Math.abs(dx) > 60 && Math.abs(dy) < 40) shift(dx < 0 ? 1 : -1);
}, {passive:true});

/* settings */
$('#settingsBtn').onclick = () => {
  $('#salary').value = db.salary || '';
  $('#monthOverride').value = db.income[ymk(view.getFullYear(), view.getMonth())] || '';
  $('#ovLabel').textContent = `Only ${view.toLocaleDateString('en-US',{month:'short',year:'numeric'})}`;
  $('#budget').value = db.budget || '';
  $('#currency').value = db.cur; applyTheme();
  openSheet('#settings');
};
$('#themeSeg').onclick = e => { const b = e.target.closest('button'); if(!b) return; db.theme = b.dataset.theme; save(); applyTheme(); };
$('#saveSettings').onclick = () => {
  db.salary = parseFloat($('#salary').value) || 0;
  const k = ymk(view.getFullYear(), view.getMonth()), o = parseFloat($('#monthOverride').value);
  if(o > 0) db.income[k] = o; else delete db.income[k];
  db.budget = parseFloat($('#budget').value) || 0;
  db.cur = $('#currency').value || '€';
  save(); closeSheets(); render();
};

/* balance */
$('#view-bal').addEventListener('click', e => {
  if(!e.target.closest('#setBal')) return;
  $('#balAmt').value = db.bal ? db.bal.amt : '';
  $('#balDate').value = db.bal ? db.bal.date : keyOf(new Date());
  $('#balResetGroup').hidden = !db.bal;
  openSheet('#balSheet');
});
$('#saveBal').onclick = () => {
  const amt = parseFloat($('#balAmt').value), date = $('#balDate').value;
  if(isNaN(amt) || !date) return;
  db.bal = {amt, date}; save(); closeSheets(); render();
};
$('#balReset').onclick = () => { db.bal = null; save(); closeSheets(); render(); };

/* year / month taps */
$('#view-year').addEventListener('click', e => {
  const r = e.target.closest('.mrow'); if(!r) return;
  view.setMonth(+r.dataset.m); setSelForView(); tab = 'cal'; render(); scrollTo(0,0);
});
document.querySelector('.tabs').onclick = e => {
  const b = e.target.closest('button'); if(!b) return;
  tab = b.dataset.tab; render(); scrollTo(0,0);
};

setSelForView(); applyTheme(); render();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
