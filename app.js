/* BalanceMe — seller app. Everything is stored in this browser (localStorage). */
(() => {
  const { esc, money, total, today, addDays, fmtDate, daysBetween, isOverdue, waLink, payUrl, store, copy, toast, slipHTML, downloadSlip } = BM;
  const app = document.getElementById('app');
  const nav = document.getElementById('nav');

  // If a PIN is set, everything lives encrypted in the "vault" until unlocked.
  let key = null, salt = null;
  let locked = !!store.get('vault', null);
  let profile = locked ? null : store.get('profile', null);
  let invoices = locked ? [] : store.get('invoices', []);
  let counter = locked ? 0 : (store.get('counter', 0) || 0);
  let filter = 'all';

  const cur = () => profile?.currency || 'NGN';
  const naira = (n, inv) => money(n, (inv?.biz?.currency) || cur());
  async function persist() {
    if (key) {
      store.set('vault', await BM.seal(key, salt, { profile, invoices, counter }));
      ['profile', 'invoices', 'counter'].forEach(store.del);
    } else {
      store.set('profile', profile); store.set('invoices', invoices); store.set('counter', counter);
    }
  }
  const save = () => { persist(); };
  function wipeAll() {
    ['profile', 'invoices', 'counter', 'vault', 'lockname', 'lockuntil'].forEach(store.del);
    key = null; salt = null; locked = false; profile = null; invoices = []; counter = 0;
  }
  const find = (id) => invoices.find((i) => i.id === id);
  const go = (h) => { location.hash = h; };

  function prefix() {
    const words = String(profile?.name || 'BM').replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/);
    return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase() || 'BM';
  }
  function nextNumber() {
    counter += 1; const n = counter;
    return `${prefix()}-${String(n).padStart(4, '0')}`;
  }

  // ---------- Router ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [view, id] = h.split('/');
    document.body.classList.remove('dark', 'locking');
    if (locked) return renderLock();
    if (!profile && view !== 'setup') return renderWelcome();
    if (view === 'setup') return renderSetup();
    if (view === 'new') return renderNew();
    if (view === 'inv' && find(id)) return renderDetail(id);
    return renderDashboard();
  }
  window.addEventListener('hashchange', () => { route(); app.focus({ preventScroll: true }); window.scrollTo(0, 0); });

  function setNav(html) { nav.innerHTML = html; }
  function shopNav() {
    setNav(profile ? `<span class="shopname">${esc(profile.name)}</span><a class="btn btn-ghost btn-sm" href="#/setup">Shop details</a>${key ? '<button class="btn btn-ghost btn-sm" id="lockBtn">Lock</button>' : ''}` : '');
    queueMicrotask(bandify);
  }
  nav.addEventListener('click', (e) => { if (e.target.id === 'lockBtn') lockNow(); });

  // Moves the page heading onto the indigo adire band; panels right after it overlap the band's edge.
  function bandify() {
    const head = app.querySelector(':scope > .page-head');
    if (!head) return;
    const band = document.createElement('div'); band.className = 'band';
    const back = app.querySelector(':scope > .back');
    if (back) band.appendChild(back);
    band.appendChild(head);
    app.prepend(band);
    const next = band.nextElementSibling;
    if (next && next.matches('.ledger, .builder, #setupForm, .list')) next.classList.add('lift');
  }

  // ---------- PIN lock ----------
  function lockNow() {
    if (!key) return;
    key = null; salt = null; profile = null; invoices = []; counter = 0; locked = true;
    renderLock();
  }
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (key && Date.now() - hiddenAt > 3 * 60 * 1000) lockNow(); // auto-lock after 3 minutes away
  });

  let pinEntry = '';
  function renderLock() {
    document.body.classList.add('dark', 'locking');
    setNav('');
    pinEntry = '';
    const name = store.get('lockname', '');
    const h = new Date().getHours();
    const greet = h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
    const initials = (name || 'BM').replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = digits.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [digits[i], digits[j]] = [digits[j], digits[i]]; }
    const key9 = digits.slice(0, 9).map((d) => `<button type="button" class="key" data-d="${d}">${d}</button>`).join('');
    app.innerHTML = `
      <section class="lock">
        <div class="lock-card">
          <div class="lock-avatar" aria-hidden="true">${esc(initials)}</div>
          <h1>${greet}${name ? `, ${esc(name)}` : ''}.</h1>
          <p class="lock-sub">Enter your PIN to open your invoices.</p>
          <div class="pin-boxes" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
          <p class="pin-msg" id="pinMsg" role="alert"></p>
          <div class="keypad" role="group" aria-label="PIN keypad">
            ${key9}<span></span><button type="button" class="key" data-d="${digits[9]}">${digits[9]}</button><button type="button" class="key key-back" data-back aria-label="Delete">⌫</button>
          </div>
          <button type="button" class="linkish" id="forgot">Forgot PIN?</button>
        </div>
      </section>`;
    app.querySelector('.keypad').addEventListener('click', (e) => {
      const b = e.target.closest('.key'); if (!b) return;
      if (b.hasAttribute('data-back')) pinBack(); else pinDigit(b.dataset.d);
    });
    const f = document.getElementById('forgot');
    f.onclick = () => {
      if (f.dataset.armed) { wipeAll(); toast('Everything cleared. Set up your shop again.'); go('#/welcome'); route(); }
      else { f.dataset.armed = '1'; f.textContent = 'This deletes all invoices on this device. Tap again to continue.'; f.classList.add('danger'); }
    };
    showLockWait();
  }
  function paintPin() {
    app.querySelectorAll('.pin-boxes span').forEach((b, i) => b.classList.toggle('on', i < pinEntry.length));
  }
  function lockWaitLeft() { return Math.max(0, (store.get('lockuntil', 0) || 0) - Date.now()); }
  function showLockWait() {
    const left = lockWaitLeft(); const msg = document.getElementById('pinMsg');
    if (!msg) return;
    if (left) { msg.textContent = `Too many wrong tries. Try again in ${Math.ceil(left / 1000)}s.`; setTimeout(showLockWait, 1000); }
    else if (msg.textContent.startsWith('Too many')) msg.textContent = '';
  }
  function pinBack() { pinEntry = pinEntry.slice(0, -1); paintPin(); }
  async function pinDigit(d) {
    if (lockWaitLeft() || pinEntry.length >= 4) return;
    pinEntry += d; paintPin();
    if (pinEntry.length < 4) return;
    const vault = store.get('vault', null);
    const msg = document.getElementById('pinMsg');
    msg.textContent = 'Opening…';
    try {
      const k = await BM.deriveKey(pinEntry, vault.salt);
      const data = await BM.unseal(k, vault);
      key = k; salt = vault.salt; profile = data.profile; invoices = data.invoices || []; counter = data.counter || 0;
      locked = false; store.set('pinfails', 0);
      document.body.classList.remove('dark', 'locking');
      route();
    } catch {
      const fails = (store.get('pinfails', 0) || 0) + 1; store.set('pinfails', fails);
      pinEntry = ''; paintPin();
      const card = app.querySelector('.lock-card'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      if (fails % 5 === 0) { store.set('lockuntil', Date.now() + 30000); showLockWait(); }
      else msg.textContent = 'Wrong PIN. Try again.';
    }
  }
  document.addEventListener('keydown', (e) => {
    if (!locked || !document.body.classList.contains('locking')) return;
    if (/^\d$/.test(e.key)) pinDigit(e.key);
    else if (e.key === 'Backspace') pinBack();
  });

  // ---------- Welcome ----------
  function renderWelcome() {
    setNav('');
    document.body.classList.add('dark');
    const sample = {
      number: 'TB-0012', customer: 'Funmi A.', status: 'pending',
      items: [{ desc: 'Duvet set (king)', qty: 1, price: 38000 }, { desc: 'Pillowcases', qty: 2, price: 4500 }],
      delivery: 3500, due: addDays(today(), 2),
      biz: { name: "Tola's Bedding", ig: 'tolasbedding', bank: 'Moniepoint MFB', acct: '8034567812', acctName: 'Tola Bedding Ventures', currency: 'NGN' },
    };
    app.innerHTML = `
      <section class="welcome">
        <div>
          <h1>Send the bill. Stop asking “have you sent it?”</h1>
          <p class="lede">BalanceMe gives Instagram and WhatsApp sellers a clean invoice in one message, a list of who has paid and who hasn’t, one-tap reminders, and a stamped receipt when the money lands.</p>
          <div class="actions">
            <a class="btn btn-primary" href="#/setup">Set up my shop</a>
            <button class="btn btn-ghost" id="demo">Try it with a sample shop</button>
          </div>
          <ol class="how">
            <li>Add your shop name and account details once.</li>
            <li>Type what the customer bought. Send the link on WhatsApp or DM.</li>
            <li>They pay by transfer and tap “I’ve sent the money”. You get a WhatsApp message.</li>
            <li>Check your bank app, tap “Mark as paid”, and send the receipt.</li>
          </ol>
        </div>
        <div class="welcome-slip">${slipHTML(sample)}</div>
      </section>`;
    document.getElementById('demo').onclick = loadDemo;
  }

  function loadDemo() {
    profile = { name: "Tola's Bedding", country: 'NG', currency: 'NGN', ig: 'tolasbedding', wa: '08034567812', waCountry: 'NG', waDial: '234', bank: 'Moniepoint MFB', acct: '8034567812', acctName: 'Tola Bedding Ventures', payLink: '' };
    counter = 0;
    const t = today();
    const mk = (customer, phone, items, delivery, createdAgo, dueIn, paidAgo, reminders = 0) => {
      const created = addDays(t, -createdAgo);
      return {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2),
        number: nextNumber(), customer, customerPhone: phone, customerCountry: 'NG', customerDial: '234', items, delivery, note: '',
        created, due: addDays(created, dueIn), status: paidAgo === null ? 'pending' : 'paid',
        paidOn: paidAgo === null ? '' : addDays(t, -paidAgo), reminders, lastReminder: reminders ? addDays(t, -1) : '',
      };
    };
    invoices = [
      mk('Chiamaka O.', '08123456789', [{ desc: 'Duvet set (queen)', qty: 1, price: 32000 }], 3000, 9, 2, 8),
      mk('Ibrahim S.', '07031234567', [{ desc: 'Bedsheet + 4 pillowcases', qty: 2, price: 15500 }], 2500, 7, 2, null, 2),
      mk('Funke B.', '', [{ desc: 'Throw pillows', qty: 4, price: 6000 }, { desc: 'Pillow inserts', qty: 4, price: 2500 }], 0, 4, 3, 2),
      mk('Ada N.', '09012345678', [{ desc: 'Duvet set (king)', qty: 1, price: 38000 }, { desc: 'Pillowcases', qty: 2, price: 4500 }], 3500, 1, 2, null),
      mk('Kunle A.', '08055556666', [{ desc: 'Mattress protector', qty: 1, price: 12000 }], 2000, 0, 2, null),
    ].reverse();
    invoices.forEach((i) => { i.biz = { ...profile }; });
    persist();
    toast('Sample shop loaded');
    go('#/');
    route();
  }

  // ---------- Shop setup ----------
  const countryOptions = (sel) => BM.COUNTRIES.map(([iso, name]) => `<option value="${iso}" ${iso === sel ? 'selected' : ''}>${BM.flag(iso)} ${esc(name)}</option>`).join('');
  const dialOptions = (selIso) => BM.COUNTRIES.map(([iso, name, dial]) => `<option value="${iso}" ${iso === selIso ? 'selected' : ''}>${BM.flag(iso)} +${dial}</option>`).join('');
  const currencyOptions = (sel) => Object.keys(BM.CURRENCIES).map((c) => `<option value="${c}" ${c === sel ? 'selected' : ''}>${c} (${BM.symbol(c).trim()})</option>`).join('');
  const dialOf = (iso) => BM.country(iso)[2];

  function renderSetup() {
    shopNav();
    const p = profile || {};
    const cIso = p.country || 'NG';
    app.innerHTML = `
      <div class="page-head"><div><h1>${profile ? 'Shop details' : 'Set up your shop'}</h1>
        <p>These show on every invoice. Customers use them to pay you.</p></div></div>
      <form class="panel" id="setupForm" novalidate style="max-width:640px">
        <p class="formerr" id="err" hidden></p>
        <fieldset><legend>Your shop</legend>
          <div class="field"><label for="name">Shop name</label><input class="input" id="name" required value="${esc(p.name || '')}" placeholder="e.g. Tola's Bedding"></div>
          <div class="row2">
            <div class="field"><label for="country">Country</label><select class="input" id="country">${countryOptions(cIso)}</select></div>
            <div class="field"><label for="currency">Currency</label><select class="input" id="currency">${currencyOptions(p.currency || BM.country(cIso)[3])}</select></div>
          </div>
          <div class="row2">
            <div class="field"><label for="ig">Instagram handle <span class="hint">(optional)</span></label><input class="input" id="ig" value="${esc(p.ig || '')}" placeholder="tolasbedding"></div>
            <div class="field"><label for="wa">Your WhatsApp number</label>
              <div class="phone"><select class="input" id="waCountry" aria-label="Country code">${dialOptions(p.waCountry || cIso)}</select><input class="input" id="wa" required inputmode="tel" value="${esc(p.wa || '')}" placeholder="803 456 7812"></div>
              <span class="hint">Customers message you here when they pay.</span></div>
          </div>
        </fieldset>
        <fieldset><legend>Where customers pay</legend>
          <div class="field"><label for="acct" id="acctLabel"></label><input class="input" id="acct" required autocomplete="off" value="${esc(p.acct || '')}"><span class="hint" id="acctHint"></span></div>
          <div class="banks" id="banks" aria-live="polite"></div>
          <div class="field"><label for="bank" id="bankLabel"></label><input class="input" id="bank" required list="banks-list" value="${esc(p.bank || '')}"></div>
          <div class="field"><label for="acctName">Account name</label><input class="input" id="acctName" required value="${esc(p.acctName || '')}" placeholder="As it shows in your bank app"></div>
          <div class="field"><label for="payLink">Card payment link <span class="hint">(optional)</span></label><input class="input" id="payLink" type="url" value="${esc(p.payLink || '')}" placeholder="e.g. your Paystack, Flutterwave, Stripe or PayPal page"><span class="hint">Adds a “Pay with card” button for customers who prefer it.</span></div>
        </fieldset>
        <fieldset><legend>PIN lock</legend>
          ${key ? `<p class="pin-on">PIN lock is on. Your invoices are encrypted on this device.</p>
          <div class="group"><button type="button" class="btn btn-ghost btn-sm" id="chgPin">Change PIN</button><button type="button" class="btn btn-ghost btn-sm" id="offPin">Turn off PIN</button></div>`
          : `<label class="check"><input type="checkbox" id="usePin"> Lock BalanceMe with a 4-digit PIN</label>
          <p class="hint" style="margin:4px 0 0 28px">Encrypts your invoices on this device. Customers never need it.</p>`}
          <div class="row2" id="pinFields" hidden style="margin-top:14px">
            <div class="field"><label for="pin1">${key ? 'New PIN' : 'Choose a PIN'}</label><input class="input pin-input" id="pin1" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="4 digits"></div>
            <div class="field"><label for="pin2">Type it again</label><input class="input pin-input" id="pin2" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" placeholder="4 digits"></div>
          </div>
        </fieldset>
        <datalist id="banks-list"></datalist>
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
          <button class="btn btn-primary" type="submit">${profile ? 'Save shop details' : 'Save and continue'}</button>
          ${profile ? '<a class="btn btn-ghost" href="#/">Cancel</a>' : '<a class="btn btn-ghost" href="#/welcome">Back</a>'}
        </div>
      </form>
      ${profile ? `<p style="margin-top:28px;max-width:640px;font-size:14px;color:var(--muted)">Your invoices are saved in this browser only. <button class="linkish danger" id="reset">Clear all invoices and shop details</button></p>` : ''}`;

    const $ = (id) => document.getElementById(id);
    const NG_LIST = ['Access Bank', 'Ecobank', 'FCMB', 'Fidelity Bank', 'First Bank', 'GTBank', 'Kuda', 'Moniepoint MFB', 'Opay', 'PalmPay', 'Polaris Bank', 'Providus Bank', 'Stanbic IBTC', 'Sterling Bank', 'UBA', 'Union Bank', 'Wema Bank', 'Zenith Bank'];
    const isNG = () => $('country').value === 'NG';
    function applyCountry() {
      const ng = isNG();
      $('acctLabel').textContent = ng ? 'Account number' : 'Account number, IBAN or mobile money number';
      $('acct').placeholder = ng ? '10 digits' : 'As customers should type it';
      $('acct').inputMode = ng ? 'numeric' : 'text';
      $('acct').maxLength = ng ? 10 : 34;
      $('acctHint').textContent = ng ? 'Type it first. We’ll suggest which bank it belongs to.' : '';
      $('bankLabel').textContent = ng ? 'Bank' : 'Bank or mobile money provider';
      $('bank').placeholder = ng ? 'Pick a suggestion or type your bank' : 'e.g. MTN MoMo, M-Pesa, Barclays';
      $('banks-list').innerHTML = ng ? NG_LIST.map((b) => `<option value="${b}">`).join('') : '';
      suggest();
    }
    function suggest() {
      const box = $('banks');
      const a = $('acct').value.replace(/\D/g, '');
      if (!isNG() || a.length !== 10) { box.innerHTML = ''; return; }
      const list = BM.guessBanks(a);
      box.innerHTML = list.length
        ? `<p>This number could belong to:</p><div class="bank-chips">${list.map((b) => `<button type="button" class="bank-chip" aria-pressed="${$('bank').value === b}">${esc(b)}</button>`).join('')}</div>`
        : '<p class="warnline">This doesn’t look like a valid Nigerian account number. Check it, or type your bank below.</p>';
      box.querySelectorAll('.bank-chip').forEach((c) => {
        c.onclick = () => { $('bank').value = c.textContent; $('bank').classList.remove('err'); suggest(); $('acctName').focus(); };
      });
    }
    $('country').onchange = () => {
      const c = BM.country($('country').value);
      $('currency').value = c[3]; $('waCountry').value = c[0]; applyCountry();
    };
    if ($('usePin')) $('usePin').onchange = () => { $('pinFields').hidden = !$('usePin').checked; if ($('usePin').checked) $('pin1').focus(); };
    if ($('chgPin')) $('chgPin').onclick = () => { $('pinFields').hidden = false; $('pin1').focus(); };
    if ($('offPin')) {
      $('offPin').onclick = async (e) => {
        const b = e.currentTarget;
        if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to turn off'; return; }
        key = null; salt = null; store.del('vault'); store.del('lockname'); await persist();
        toast('PIN lock turned off'); renderSetup();
      };
    }
    $('acct').addEventListener('input', suggest);
    $('bank').addEventListener('input', suggest);
    applyCountry();

    const f = $('setupForm');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = (id) => $(id).value.trim();
      const wantPin = !$('pinFields').hidden;
      const data = {
        name: v('name'), country: v('country'), currency: v('currency'), ig: v('ig').replace(/^@/, ''),
        wa: v('wa'), waCountry: v('waCountry'), waDial: dialOf(v('waCountry')),
        bank: v('bank'), acct: isNG() ? v('acct').replace(/\D/g, '') : v('acct').replace(/\s+/g, ' '), acctName: v('acctName'), payLink: v('payLink'),
      };
      const errs = [];
      f.querySelectorAll('.input').forEach((i) => i.classList.remove('err'));
      const bad = (id, msg) => { $(id).classList.add('err'); errs.push(msg); };
      if (!data.name) bad('name', 'Add your shop name.');
      if (BM.waNumber(data.wa, data.waDial).length < data.waDial.length + 6) bad('wa', 'Add a WhatsApp number customers can reach.');
      if (isNG() && data.acct.length !== 10) bad('acct', 'Nigerian account numbers have 10 digits.');
      if (!isNG() && data.acct.replace(/\W/g, '').length < 4) bad('acct', 'Add the account details customers should pay to.');
      if (!data.bank) bad('bank', 'Add your bank or provider.');
      if (!data.acctName) bad('acctName', 'Add the account name.');
      if (data.payLink && !/^https?:\/\//i.test(data.payLink)) bad('payLink', 'The card payment link should start with https://');
      if (wantPin && !/^\d{4}$/.test(v('pin1'))) bad('pin1', 'Your PIN must be 4 digits.');
      else if (wantPin && v('pin1') !== v('pin2')) bad('pin2', 'The two PINs don’t match.');
      const err = $('err');
      if (errs.length) { err.hidden = false; err.textContent = errs.join(' '); f.querySelector('.err')?.focus(); return; }
      const first = !profile;
      profile = data;
      if (wantPin) { salt = BM.newSalt(); key = await BM.deriveKey(v('pin1'), salt); }
      if (key) store.set('lockname', profile.name);
      await persist();
      toast(first ? 'Shop saved. Create your first invoice.' : 'Shop details saved');
      go(first ? '#/new' : '#/');
    };
    const reset = $('reset');
    if (reset) {
      reset.onclick = () => {
        if (reset.dataset.armed) {
          wipeAll(); toast('Everything cleared'); go('#/welcome'); route();
        } else { reset.dataset.armed = '1'; reset.textContent = 'Tap again to clear everything'; }
      };
    }
  }

  // ---------- Dashboard ----------
  function renderDashboard() {
    shopNav();
    const pending = invoices.filter((i) => i.status !== 'paid');
    const overdue = pending.filter(isOverdue);
    const month = today().slice(0, 7);
    const collected = invoices.filter((i) => i.status === 'paid' && (i.paidOn || '').startsWith(month));
    const sum = (arr) => arr.reduce((s, i) => s + total(i), 0);
    const shown = invoices.filter((i) => filter === 'all' || (filter === 'unpaid' && i.status !== 'paid') || (filter === 'overdue' && isOverdue(i)) || (filter === 'paid' && i.status === 'paid'));

    app.innerHTML = `
      <div class="page-head">
        <div><h1>Who owes you</h1><p>${pending.length ? `${pending.length} unpaid invoice${pending.length > 1 ? 's' : ''}` : 'Everyone has paid.'}</p></div>
        <a class="btn btn-primary" href="#/new">New invoice</a>
      </div>
      <section class="ledger" aria-label="Summary">
        <div class="owed"><p>Owed to you</p><strong>${naira(sum(pending))}</strong><p class="small">across ${pending.length} invoice${pending.length === 1 ? '' : 's'}</p></div>
        <div><p>Collected this month</p><strong>${naira(sum(collected))}</strong><p class="small">${collected.length} paid</p></div>
        <div><p>Overdue</p><strong style="color:${overdue.length ? 'var(--stamp)' : 'inherit'}">${naira(sum(overdue))}</strong><p class="small">${overdue.length} past due date</p></div>
      </section>
      ${invoices.length ? `
      <div class="filters" role="group" aria-label="Filter invoices">
        ${[['all', 'All'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid']].map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}
      </div>
      <div class="list">${shown.length ? shown.map(rowHTML).join('') : '<div class="empty"><p>No invoices here.</p></div>'}</div>` : `
      <div class="list"><div class="empty"><h2>No invoices yet</h2><p>Create one, send the link, and it shows up here.</p><a class="btn btn-primary" href="#/new">Create your first invoice</a></div></div>`}`;
    app.querySelectorAll('.chip').forEach((c) => { c.onclick = () => { filter = c.dataset.f; renderDashboard(); }; });
  }

  function statusOf(i) {
    if (i.status === 'paid') return ['paid', 'Paid'];
    if (isOverdue(i)) { const d = daysBetween(i.due, today()); return ['overdue', `${d} day${d > 1 ? 's' : ''} late`]; }
    const d = daysBetween(today(), i.due);
    return ['pending', d === 0 ? 'Due today' : `Due in ${d} day${d > 1 ? 's' : ''}`];
  }
  function rowHTML(i) {
    const [cls, label] = statusOf(i);
    return `<a class="inv" href="#/inv/${i.id}">
      <div class="inv-who"><strong>${esc(i.customer)}</strong><span>${esc(i.number)} · ${esc(fmtDate(i.created))}</span></div>
      <div class="inv-amt">${naira(total(i), i)}</div>
      <span class="status ${cls}">${label}</span>
    </a>`;
  }

  // ---------- New invoice ----------
  function renderNew() {
    shopNav();
    const sym = BM.symbol(cur()).trim();
    const draft = {
      number: '', customer: '', customerPhone: '', items: [{ desc: '', qty: 1, price: '' }],
      delivery: '', due: addDays(today(), 2), note: '', status: 'pending', biz: { ...profile },
    };
    draft.number = `${prefix()}-${String(counter + 1).padStart(4, '0')}`;

    app.innerHTML = `
      <div class="page-head"><div><h1>New invoice</h1><p>Your customer sees exactly what’s in the preview.</p></div></div>
      <div class="builder">
        <form class="panel" id="invForm" novalidate>
          <p class="formerr" id="err" hidden></p>
          <div class="row2">
            <div class="field"><label for="customer">Customer name</label><input class="input" id="customer" autocomplete="off" placeholder="e.g. Ada N."></div>
            <div class="field"><label for="cphone">Customer’s WhatsApp <span class="hint">(optional)</span></label><div class="phone"><select class="input" id="cdial" aria-label="Customer country code">${dialOptions(profile.waCountry || profile.country || 'NG')}</select><input class="input" id="cphone" inputmode="tel" placeholder="901 234 5678"></div></div>
          </div>
          <div class="field" style="margin-bottom:6px"><span class="label">What they bought</span></div>
          <div class="items-head" aria-hidden="true"><span>Item</span><span>Qty</span><span>Price</span><span></span></div>
          <div class="items" id="items"></div>
          <button type="button" class="linkish" id="addItem" style="margin-bottom:20px">Add another item</button>
          <div class="row2">
            <div class="field"><label for="delivery">Delivery fee <span class="hint">(optional)</span></label><div class="prefix" style="--pl:${sym.length}"><span>${esc(sym)}</span><input class="input" id="delivery" inputmode="numeric" placeholder="0"></div></div>
            <div class="field"><label for="due">Pay by</label><input class="input" id="due" type="date" value="${draft.due}" min="${today()}"></div>
          </div>
          <div class="field"><label for="note">Note to customer <span class="hint">(optional)</span></label><textarea class="input" id="note" rows="2" placeholder="e.g. Delivery 2 days after payment"></textarea></div>
          <button class="btn btn-primary btn-block" type="submit">Create invoice</button>
        </form>
        <div class="preview"><p class="preview-label">Live preview</p><div id="pv"></div></div>
      </div>`;

    const itemsEl = document.getElementById('items');
    function drawItems() {
      itemsEl.innerHTML = draft.items.map((it, n) => `
        <div class="item" data-n="${n}">
          <input class="input" data-k="desc" aria-label="Item ${n + 1} name" placeholder="e.g. Duvet set (king)" value="${esc(it.desc)}">
          <input class="input" data-k="qty" aria-label="Item ${n + 1} quantity" inputmode="numeric" value="${esc(it.qty)}">
          <div class="prefix" style="--pl:${sym.length}"><span>${esc(sym)}</span><input class="input" data-k="price" aria-label="Item ${n + 1} price" inputmode="numeric" placeholder="0" value="${esc(it.price)}"></div>
          <button type="button" class="rm" aria-label="Remove item ${n + 1}" ${draft.items.length === 1 ? 'hidden' : ''}>×</button>
        </div>`).join('');
    }
    const num = (s) => Number(String(s).replace(/[^\d.]/g, '')) || 0;
    function sync() {
      draft.customer = document.getElementById('customer').value.trim();
      draft.customerPhone = document.getElementById('cphone').value.trim();
      draft.customerCountry = document.getElementById('cdial').value;
      draft.customerDial = dialOf(draft.customerCountry);
      draft.delivery = num(document.getElementById('delivery').value);
      draft.due = document.getElementById('due').value || addDays(today(), 2);
      draft.note = document.getElementById('note').value.trim();
      itemsEl.querySelectorAll('.item').forEach((row) => {
        const it = draft.items[row.dataset.n];
        it.desc = row.querySelector('[data-k=desc]').value;
        it.qty = row.querySelector('[data-k=qty]').value;
        it.price = row.querySelector('[data-k=price]').value;
      });
      const view = { ...draft, items: draft.items.map((x) => ({ desc: x.desc.trim(), qty: num(x.qty), price: num(x.price) })) };
      document.getElementById('pv').innerHTML = slipHTML(view);
      return view;
    }
    drawItems(); sync();
    const form = document.getElementById('invForm');
    form.addEventListener('input', sync);
    document.getElementById('addItem').onclick = () => {
      sync(); draft.items.push({ desc: '', qty: 1, price: '' }); drawItems(); sync();
      itemsEl.querySelector('.item:last-child [data-k=desc]').focus();
    };
    itemsEl.addEventListener('click', (e) => {
      if (!e.target.classList.contains('rm')) return;
      sync(); draft.items.splice(Number(e.target.closest('.item').dataset.n), 1); drawItems(); sync();
    });
    form.onsubmit = (e) => {
      e.preventDefault();
      const view = sync();
      const err = document.getElementById('err');
      form.querySelectorAll('.input').forEach((i) => i.classList.remove('err'));
      const errs = [];
      if (!view.customer) { document.getElementById('customer').classList.add('err'); errs.push('Add the customer’s name.'); }
      const items = view.items.filter((x) => x.desc || x.price);
      if (!items.length || items.some((x) => !x.desc || !x.price || !x.qty)) {
        itemsEl.querySelectorAll('.item').forEach((row, n) => {
          const x = view.items[n];
          if (!x.desc) row.querySelector('[data-k=desc]').classList.add('err');
          if (!x.price) row.querySelector('[data-k=price]').classList.add('err');
          if (!x.qty) row.querySelector('[data-k=qty]').classList.add('err');
        });
        errs.push('Each item needs a name, quantity and price.');
      }
      if (errs.length) { err.hidden = false; err.textContent = errs.join(' '); form.querySelector('.err')?.focus(); return; }
      const inv = {
        ...view, items, id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        number: nextNumber(), created: today(), status: 'pending', paidOn: '', reminders: 0, lastReminder: '', biz: { ...profile },
      };
      invoices.unshift(inv); save();
      toast('Invoice created. Send it to your customer.');
      go(`#/inv/${inv.id}`);
    };
  }

  // ---------- Invoice detail ----------
  function renderDetail(id, opts = {}) {
    shopNav();
    const inv = find(id);
    const paid = inv.status === 'paid';
    const link = payUrl(inv);
    const first = (inv.customer || '').split(' ')[0];
    const msgSend = `Hi ${first}, here’s your invoice from ${inv.biz.name} for ${naira(total(inv), inv)} (${inv.number}).\n\nSee the details and pay here: ${link}\n\nThank you!`;
    const msgRemind = `Hi ${first}, a gentle reminder about invoice ${inv.number} from ${inv.biz.name}: ${naira(total(inv), inv)}${isOverdue(inv) ? `, due ${fmtDate(inv.due)}` : `, due ${fmtDate(inv.due)}`}.\n\nPay here: ${link}\n\nIf you’ve already sent it, please ignore this. 🙏`;
    const msgReceipt = `Hi ${first}, we’ve received your payment of ${naira(total(inv), inv)}. Thank you!\n\nHere’s your receipt: ${link}`;
    const [cls, label] = statusOf(inv);

    app.innerHTML = `
      <a class="back" href="#/">← All invoices</a>
      <div class="page-head"><div><h1>${esc(inv.customer)}</h1><p>${esc(inv.number)} · <span class="status ${cls}">${label}</span></p></div></div>
      <div class="detail">
        <div class="slipwrap">${slipHTML(inv, { stampAnim: opts.stamp })}</div>
        <div class="acts">
          ${paid ? `
          <section>
            <h2>Send the receipt</h2>
            <div class="group">
              <a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(waLink(inv.customerPhone, msgReceipt, inv.customerDial))}">Send receipt on WhatsApp</a>
              <button class="btn btn-ghost" id="img">Save receipt as image</button>
            </div>
          </section>` : `
          <section>
            <h2>Send to ${esc(first)}</h2>
            <div class="group">
              <a class="btn btn-wa" target="_blank" rel="noopener" href="${esc(waLink(inv.customerPhone, msgSend, inv.customerDial))}">Send on WhatsApp</a>
              <button class="btn btn-ghost" id="copyMsg">Copy message for Instagram DM</button>
              <button class="btn btn-ghost" id="img">Save as image</button>
            </div>
          </section>
          <section>
            <h2>Payment link</h2>
            <div class="linkbox"><code>${esc(link)}</code><button class="btn btn-ghost btn-sm" id="copyLink">Copy link</button><a class="btn btn-ghost btn-sm" href="${esc(link)}" target="_blank" rel="noopener">Open</a></div>
          </section>
          <section>
            <h2>Got the alert?</h2>
            <p style="margin:0 0 12px;color:var(--muted);font-size:14px">Check your bank app first, then mark it paid. The customer’s link turns into a receipt when you send it.</p>
            <div class="group">
              <button class="btn btn-paid" id="markPaid">Mark as paid</button>
              <a class="btn btn-ghost" id="remind" target="_blank" rel="noopener" href="${esc(waLink(inv.customerPhone, msgRemind, inv.customerDial))}">Send a reminder</a>
            </div>
          </section>`}
          <section>
            <h2>History</h2>
            <ul class="timeline">
              <li><strong>Created</strong> ${esc(fmtDate(inv.created))}</li>
              <li><strong>Due</strong> ${esc(fmtDate(inv.due))}</li>
              ${inv.reminders ? `<li><strong>Reminded</strong> ${inv.reminders} time${inv.reminders > 1 ? 's' : ''}, last on ${esc(fmtDate(inv.lastReminder))}</li>` : ''}
              ${paid ? `<li><strong>Paid</strong> ${esc(fmtDate(inv.paidOn))}</li>` : ''}
            </ul>
          </section>
          <section class="group">
            ${paid ? '<button class="linkish" id="markUnpaid">Mark as unpaid</button>' : ''}
            <button class="linkish danger" id="del">Delete invoice</button>
          </section>
        </div>
      </div>`;

    const $ = (s) => document.getElementById(s);
    $('img').onclick = () => { downloadSlip(inv); toast(paid ? 'Receipt image saved' : 'Invoice image saved'); };
    if ($('copyLink')) $('copyLink').onclick = async () => toast((await copy(link)) ? 'Link copied' : 'Copy failed. Press and hold the link to copy it.');
    if ($('copyMsg')) $('copyMsg').onclick = async () => toast((await copy(msgSend)) ? 'Message copied. Paste it in the DM.' : 'Copy failed');
    if ($('remind')) $('remind').addEventListener('click', () => { inv.reminders = (inv.reminders || 0) + 1; inv.lastReminder = today(); save(); setTimeout(() => renderDetail(id), 300); });
    if ($('markPaid')) $('markPaid').onclick = () => { inv.status = 'paid'; inv.paidOn = today(); save(); renderDetail(id, { stamp: true }); toast('Marked as paid'); };
    if ($('markUnpaid')) $('markUnpaid').onclick = () => { inv.status = 'pending'; inv.paidOn = ''; save(); renderDetail(id); toast('Marked as unpaid'); };
    $('del').onclick = (e) => {
      const b = e.currentTarget;
      if (b.dataset.armed) { invoices = invoices.filter((i) => i.id !== id); save(); toast('Invoice deleted'); go('#/'); }
      else { b.dataset.armed = '1'; b.textContent = 'Tap again to delete'; }
    };
  }

  route();
})();
