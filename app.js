const $ = s => document.querySelector(s);
const KEY = 'budget-v1';
let db = JSON.parse(localStorage.getItem(KEY) || '{"income":{},"entries":{},"theme":"auto","cur":"€"}');
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
let view = new Date(); view.setDate(1);
let selected = null, type = 'expense';

const ym = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const ymd = (y,m,d) => `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const money = n => `${db.cur}${(Math.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2})}`;

function applyTheme(){
  const dark = db.theme==='dark' || (db.theme==='auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.theme===db.theme));
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function monthTotals(){
  const y = view.getFullYear(), m = view.getMonth();
  const days = new Date(y,m+1,0).getDate();
  let spent=0, extra=0;
  for(let d=1; d<=days; d++){
    (db.entries[ymd(y,m,d)]||[]).forEach(e => e.type==='expense' ? spent+=e.amt : extra+=e.amt);
  }
  const income = (+db.income[ym(view)]||0) + extra;
  return {spent, income, left: income-spent};
}

function render(){
  $('#monthLabel').textContent = view.toLocaleDateString('en-US',{month:'long',year:'numeric'});
  const t = monthTotals();
  $('#sumIncome').textContent = money(t.income);
  $('#sumSpent').textContent = money(t.spent);
  $('#sumLeft').textContent = money(t.left);

  const y=view.getFullYear(), m=view.getMonth();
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
$('#prev').onclick = () => { view.setMonth(view.getMonth()-1); render(); };
$('#next').onclick = () => { view.setMonth(view.getMonth()+1); render(); };

$('#settingsBtn').onclick = () => {
  $('#monthlyIncome').value = db.income[ym(view)] || '';
  $('#currency').value = db.cur; applyTheme();
  $('#settings').classList.remove('hidden'); };
$('#themeSeg').onclick = e => { const b=e.target.closest('button'); if(!b) return; db.theme=b.dataset.theme; save(); applyTheme(); };
$('#saveSettings').onclick = () => {
  db.income[ym(view)] = parseFloat($('#monthlyIncome').value)||0;
  db.cur = $('#currency').value || '€';
  save(); render(); $('#settings').classList.add('hidden'); };
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if(e.target===s) s.classList.add('hidden'); }));

applyTheme(); render();
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
