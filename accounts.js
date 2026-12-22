/* Budget v8 — multi-account extension */
(function () {
  const $ = selector => document.querySelector(selector);
  const todayKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));

  // Migrate the existing single balance and all existing entries without deleting data.
  if (!Array.isArray(db.accounts) || db.accounts.length === 0) {
    const today = todayKey();
    db.accounts = [{
      id: 'main',
      name: 'Main',
      amount: db.bal ? Number(db.bal.amt) || 0 : 0,
      date: db.bal?.date || today
    }];
  }
  if (!Array.isArray(db.transfers)) db.transfers = [];
  db.entries = db.entries || {};
  Object.values(db.entries).forEach(list => {
    (list || []).forEach(entry => {
      if (!entry.accountId) entry.accountId = db.accounts[0].id;
    });
  });
  let activeAccountId = db.accounts[0].id;
  save();

  function getAccount(id) {
    return db.accounts.find(account => account.id === id) || db.accounts[0];
  }

  function accountLabel(id) {
    return getAccount(id)?.name || 'Main';
  }

  function optionsHTML(selectedId) {
    return db.accounts.map(account =>
      `<option value="${escapeHTML(account.id)}" ${account.id === selectedId ? 'selected' : ''}>${escapeHTML(account.name)}</option>`
    ).join('');
  }

  function infoFor(account, endDate = todayKey()) {
    if (!account) return null;
    const startDate = account.date || todayKey();
    const result = {
      starting: Number(account.amount) || 0,
      monthlyIncome: 0,
      earned: 0,
      spent: 0,
      given: 0,
      transfersIn: 0,
      transfersOut: 0
    };

    const [startYear, startMonth] = startDate.split('-').map(Number);
    const [endYear, endMonth] = endDate.split('-').map(Number);
    const monthCount = endYear * 12 + endMonth - (startYear * 12 + startMonth);

    // The existing recurring monthly income remains assigned to the original Main account.
    if (account.id === db.accounts[0].id) {
      for (let i = 0; i <= monthCount; i++) {
        const index = startYear * 12 + startMonth - 1 + i;
        const year = Math.floor(index / 12);
        const month = index % 12;
        const firstDay = `${year}-${String(month + 1).padStart(2,'0')}-01`;
        if (firstDay >= startDate && firstDay <= endDate) {
          result.monthlyIncome += salaryFor(year, month);
        }
      }
    }

    Object.entries(db.entries).forEach(([date, entries]) => {
      if (date < startDate || date > endDate) return;
      (entries || []).forEach(entry => {
        if (entry.accountId !== account.id) return;
        if (entry.type === 'income') result.earned += Number(entry.amt) || 0;
        if (entry.type === 'expense') result.spent += Number(entry.amt) || 0;
        if (entry.type === 'give') result.given += Number(entry.amt) || 0;
      });
    });

    db.transfers.forEach(transfer => {
      if (transfer.date < startDate || transfer.date > endDate) return;
      if (transfer.fromId === account.id) result.transfersOut += transfer.amount;
      if (transfer.toId === account.id) result.transfersIn += transfer.amount;
    });

    result.total = result.starting + result.monthlyIncome + result.earned
      - result.spent - result.given + result.transfersIn - result.transfersOut;
    return result;
  }

  function combinedTotal() {
    return db.accounts.reduce((total, account) => total + infoFor(account).total, 0);
  }

  function renderAccountBalance() {
    const cards = db.accounts.map(account => {
      const info = infoFor(account);
      return `<button type="button" data-account-id="${escapeHTML(account.id)}"
        class="panelcard" style="display:block;width:100%;text-align:left;border:1px solid var(--line);border-radius:18px;padding:17px;background:var(--card);margin:0 0 10px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px">
          <strong>${escapeHTML(account.name)}</strong>
          <span style="font-size:12px;color:var(--muted)">VIEW DETAILS ›</span>
        </div>
        <div style="font-size:29px;font-weight:750;letter-spacing:-1px;margin-top:8px">${money(info.total)}</div>
        <div class="sub" style="margin-top:5px">Starting balance ${money(info.starting)}</div>
      </button>`;
    }).join('');

    $('#view-bal').innerHTML = `
      <div class="balhero">
        <div class="k">All accounts · total</div>
        <div class="total">${money(combinedTotal())}</div>
        <div class="asof">${db.accounts.length} account${db.accounts.length === 1 ? '' : 's'} · combined balance</div>
      </div>
      <div class="dayhead" style="margin:18px 2px 10px"><h3>YOUR ACCOUNTS</h3></div>
      ${cards}
      <div class="group" style="margin-top:14px">
        <button class="row" id="v8AddAccount" style="color:var(--accent);font-weight:650">＋ Add an account</button>
        <button class="row" id="v8Transfer">↔ Transfer between accounts</button>
      </div>
      <p class="foot">Tap an account to see its balance and activity. Transfers move money between accounts without counting as income or spending.</p>`;

    $('#v8AddAccount').onclick = createAccount;
    $('#v8Transfer').onclick = createTransfer;
    $('#view-bal').querySelectorAll('[data-account-id]').forEach(button => {
      button.onclick = () => showAccount(button.dataset.accountId);
    });
  }

  function showAccount(id) {
    const account = getAccount(id);
    if (!account) return;
    const info = infoFor(account);
    const activity = [];

    Object.entries(db.entries).forEach(([date, entries]) => {
      (entries || []).forEach((entry, index) => {
        if (entry.accountId === id) activity.push({date, entry, index});
      });
    });

    db.transfers.forEach(transfer => {
      if (transfer.fromId === id || transfer.toId === id) {
        activity.push({date:transfer.date, transfer});
      }
    });

    activity.sort((a,b) => b.date.localeCompare(a.date));
    const history = activity.slice(0,30).map(item => {
      if (item.transfer) {
        const incoming = item.transfer.toId === id;
        const otherId = incoming ? item.transfer.fromId : item.transfer.toId;
        return `<div class="row">
          <span style="flex:1"><b>Transfer ${incoming ? 'from' : 'to'} ${escapeHTML(accountLabel(otherId))}</b><small>${longDate(item.date)}</small></span>
          <b>${incoming ? '+' : '−'}${money(item.transfer.amount).replace('−','')}</b>
        </div>`;
      }
      const entry = item.entry;
      const isIncome = entry.type === 'income';
      return `<div class="row">
        <span style="flex:1;min-width:0"><b>${escapeHTML(entry.note || NAME[entry.type])}</b>
          <small>${longDate(item.date)} · ${NAME[entry.type]} · ${escapeHTML(entry.category || 'Other')}</small></span>
        <b style="color:${COLOR[entry.type]}">${isIncome ? '+' : '−'}${money(entry.amt).replace('−','')}</b>
      </div>`;
    }).join('') || '<div class="row"><span>No activity in this account yet.</span></div>';

    const overlay = document.createElement('div');
    overlay.className = 'sheet';
    overlay.id = 'v8AccountSheet';
    overlay.innerHTML = `<div class="panel">
      <div class="grab"></div>
      <div class="sbar">
        <button class="txt" id="v8Back">Back</button>
        <b>${escapeHTML(account.name)}</b>
        <button class="txt strong" id="v8EditAccount">Edit</button>
      </div>
      <div class="balhero">
        <div class="k">${escapeHTML(account.name)} balance</div>
        <div class="total">${money(info.total)}</div>
        <div class="asof">As of today</div>
      </div>
      <ul class="group">
        <li class="row"><span>Starting balance</span><b>${money(info.starting)}</b></li>
        <li class="row"><span>Monthly income</span><b style="color:var(--earn)">+${money(info.monthlyIncome)}</b></li>
        <li class="row"><span>Earned</span><b style="color:var(--earn)">+${money(info.earned)}</b></li>
        <li class="row"><span>Spent</span><b style="color:var(--spend)">−${money(info.spent)}</b></li>
        <li class="row"><span>Given</span><b style="color:var(--give)">−${money(info.given)}</b></li>
        <li class="row"><span>Transfers in</span><b style="color:var(--earn)">+${money(info.transfersIn)}</b></li>
        <li class="row"><span>Transfers out</span><b>−${money(info.transfersOut)}</b></li>
      </ul>
      <div class="dayhead"><h3>RECENT ACTIVITY</h3></div>
      <div class="group">${history}</div>
      <div class="group"><button class="row destructive" id="v8DeleteAccount">Delete account</button></div>
    </div>`;

    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.querySelector('#v8Back').onclick = close;
    overlay.onclick = event => { if (event.target === overlay) close(); };

    overlay.querySelector('#v8EditAccount').onclick = () => {
      const name = prompt('Account name:', account.name);
      if (name === null) return;
      if (!name.trim()) return alert('Please enter an account name.');

      const amountText = prompt('Starting balance:', String(account.amount || 0));
      if (amountText === null) return;
      const amount = Number(amountText);
      if (!Number.isFinite(amount)) return alert('Enter a valid starting amount.');

      const date = prompt('Starting balance date (YYYY-MM-DD):', account.date || todayKey());
      if (date === null) return;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00`))) {
        return alert('Enter the date in YYYY-MM-DD format.');
      }

      account.name = name.trim();
      account.amount = amount;
      account.date = date;
      save();
      close();
      renderAccountBalance();
    };

    overlay.querySelector('#v8DeleteAccount').onclick = () => {
      if (db.accounts.length <= 1) return alert('You need to keep at least one account.');
      const hasEntries = Object.values(db.entries).some(list =>
        (list || []).some(entry => entry.accountId === id)
      );
      const hasTransfers = db.transfers.some(t => t.fromId === id || t.toId === id);
      if (hasEntries || hasTransfers) {
        return alert('This account has activity. To protect your history, accounts with entries or transfers cannot be deleted yet.');
      }
      if (!confirm(`Delete "${account.name}"?`)) return;
      db.accounts = db.accounts.filter(item => item.id !== id);
      if (activeAccountId === id) activeAccountId = db.accounts[0].id;
      save();
      close();
      renderAccountBalance();
    };
  }

  function createAccount() {
    const name = prompt('Name this account (for example, Savings or Holiday):');
    if (name === null) return;
    if (!name.trim()) return alert('Please enter an account name.');

    const amountText = prompt('Starting balance:', '0');
    if (amountText === null) return;
    const amount = Number(amountText);
    if (!Number.isFinite(amount)) return alert('Enter a valid starting amount.');

    const today = todayKey();
    db.accounts.push({
      id: `account-${Date.now().toString(36)}`,
      name: name.trim(),
      amount,
      date: today
    });
    save();
    renderAccountBalance();
  }

  function createTransfer() {
    if (db.accounts.length < 2) {
      return alert('Create another account before making a transfer.');
    }

    const fromText = prompt(
      'Transfer FROM account — enter its number:\n' +
      db.accounts.map((account,index) => `${index + 1}. ${account.name}`).join('\n'),
      '1'
    );
    if (fromText === null) return;
    const from = db.accounts[Number(fromText) - 1];
    if (!from) return alert('Choose a valid account number.');

    const destinations = db.accounts.filter(account => account.id !== from.id);
    const toText = prompt(
      'Transfer TO account — enter its number:\n' +
      destinations.map((account,index) => `${index + 1}. ${account.name}`).join('\n'),
      '1'
    );
    if (toText === null) return;
    const to = destinations[Number(toText) - 1];
    if (!to) return alert('Choose a valid destination account number.');

    const amountText = prompt('Transfer amount:', '');
    if (amountText === null) return;
    const amount = Number(amountText);
    if (!(amount > 0) || !Number.isFinite(amount)) return alert('Enter a valid positive amount.');

    db.transfers.push({
      id: `transfer-${Date.now().toString(36)}`,
      date: todayKey(),
      fromId: from.id,
      toId: to.id,
      amount
    });
    save();
    renderAccountBalance();
  }

  // Add the account picker to the existing entry sheet and preserve the original editor.
  const originalOpenEntry = window.openEntry;
  window.openEntry = function (index = null) {
    originalOpenEntry(index);
    let picker = $('#v8EntryAccount');
    if (!picker) {
      const row = document.createElement('label');
      row.className = 'row';
      row.innerHTML = '<span>Account</span><select id="v8EntryAccount" aria-label="Account"></select>';
      $('#category').closest('.group').appendChild(row);
      picker = $('#v8EntryAccount');
    }
    const existing = index !== null ? db.entries[sel][index] : null;
    picker.innerHTML = optionsHTML(existing?.accountId || activeAccountId);
  };

  // Replace the original save handler so every entry is stored against the selected account.
  $('#saveEntry').onclick = () => {
    const amount = parseFloat($('#amount').value);
    if (!(amount > 0)) {
      $('#amount').focus();
      return;
    }
    const accountId = $('#v8EntryAccount')?.value || db.accounts[0].id;
    const entry = {
      type,
      amt: amount,
      note: $('#note').value.trim(),
      category: $('#category').value || 'Other',
      accountId
    };
    activeAccountId = accountId;
    const list = (db.entries[sel] ||= []);
    if (editing !== null) list[editing] = entry;
    else list.push(entry);
    save();
    closeSheets();
    render();
    notifyNew();
  };

  // Display the account name beside each calendar entry.
  window.renderDay = function () {
    const list = db.entries[sel] || [];
    $('#dayTitle').textContent = longDate(sel);
    const net = list.reduce((sum,entry) => sum + (entry.type === 'income' ? entry.amt : -entry.amt), 0);
    $('#dayNet').textContent = list.length ? money(net) : '';
    $('#dayList').innerHTML = list.map((entry,index) => `
      <li class="row" data-i="${index}" style="cursor:pointer">
        <span><i class="dot" style="background:${COLOR[entry.type]}"></i>&nbsp; ${escapeHTML(entry.note || NAME[entry.type])}
          <small>${NAME[entry.type]} · ${escapeHTML(entry.category || 'Other')} · ${escapeHTML(accountLabel(entry.accountId))}</small>
        </span>
        <b style="color:${COLOR[entry.type]}">${entry.type === 'income' ? '+' : '−'}${money(entry.amt).replace('−','')}</b>
      </li>`).join('') || '<li class="row empty-row">No entries</li>';
  };

  // The main router calls this function whenever the Balance tab is opened.
  window.renderBal = renderAccountBalance;

  // Refresh after the migration and activate v8.
  save();
  render();
})();
