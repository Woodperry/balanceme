/* BalanceMe — seller app. Everything is stored in this browser (localStorage). */
(() => {
  const { esc, money, total, paidSum, balance, isPart, isOpen, today, addDays, fmtDate, daysBetween, isOverdue, waLink, payUrl, store, copy, toast, slipHTML, downloadSlip } = BM;
  const app = document.getElementById('app');
  const nav = document.getElementById('nav');

  // If a PIN is set, everything lives encrypted in the "vault" until unlocked.
  let key = null, salt = null;
  let locked = !!store.get('vault', null);
  let profile = locked ? null : store.get('profile', null);
  let invoices = locked ? [] : store.get('invoices', []);
  let counter = locked ? 0 : (store.get('counter', 0) || 0);
  let products = locked ? [] : store.get('products', []);
  let filter = 'all';

  const cur = () => profile?.currency || 'NGN';
  const naira = (n, inv) => money(n, (inv?.biz?.currency) || cur());
  async function persist() {
    if (key) {
      store.set('vault', await BM.seal(key, salt, { profile, invoices, counter, products }));
      ['profile', 'invoices', 'counter', 'products'].forEach(store.del);
      store.set('lockname', profile?.name || ''); store.set('lockpic', profile?.logo || '');
    } else {
      store.set('profile', profile); store.set('invoices', invoices); store.set('counter', counter); store.set('products', products);
    }
  }
  const save = () => { persist(); };
  function wipeAll() {
    ['profile', 'invoices', 'counter', 'products', 'vault', 'lockname', 'lockpic', 'lockuntil', 'pinfails', 'bio', 'lockafter', 'recovery'].forEach(store.del);
    key = null; salt = null; locked = false; profile = null; invoices = []; counter = 0; products = [];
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

  let currentView = 'invoices';
  let resetPin = false; // true after unlocking with the recovery code
  let pendingCode = null; // recovery code waiting to be shown
  // ---------- Router ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [view, id] = h.split('/');
    document.body.classList.remove('dark', 'locking', 'has-tabs');
    if (locked) return renderLock();
    if (!profile && view !== 'setup') return renderWelcome();
    currentView = view || 'invoices';
    if (pendingCode) return renderRecovery();
    if (view === 'setup') return renderSetup();
    if (view === 'new') return renderNew(id);
    if (view === 'customers') return renderCustomers();
    if (view === 'customer') return renderCustomer(decodeURIComponent(id || ''));
    if (view === 'products') return renderProducts();
    if (view === 'insights') return renderInsights();
    if (view === 'inv' && find(id)) return renderDetail(id);
    return renderDashboard();
  }
  window.addEventListener('hashchange', () => { route(); app.focus({ preventScroll: true }); window.scrollTo(0, 0); });

  function setNav(html) { nav.innerHTML = html; }
  const ICONS = {
    invoices: '<path d="M7 3h10a1 1 0 0 1 1 1v17l-3-2-3 2-3-2-3 2V4a1 1 0 0 1 1-1z"/><path d="M9 8h6M9 12h6"/>',
    customers: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.6c1.6.6 2.6 2 3 4.4"/>',
    products: '<path d="M4 8l8-4 8 4-8 4-8-4z"/><path d="M4 8v8l8 4 8-4V8"/><path d="M12 12v8"/>',
    insights: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  };
  const TABS = [['invoices', 'Invoices', '#/'], ['customers', 'Customers', '#/customers'], ['products', 'Products', '#/products'], ['insights', 'Insights', '#/insights']];
  function avatarHTML(cls = 'avatar') {
    const ini = (profile?.name || 'BM').replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    return profile?.logo ? `<img class="${cls}" src="${esc(profile.logo)}" alt="">` : `<span class="${cls} avatar-ini" aria-hidden="true">${esc(ini)}</span>`;
  }
  function shopNav() {
    if (!profile) { setNav(''); queueMicrotask(bandify); return; }
    const active = (k) => (k === 'invoices' ? ['invoices', 'inv', 'new', ''].includes(currentView) : currentView === k || (k === 'customers' && currentView === 'customer'));
    const tabs = TABS.map(([k, label, href]) => `<a class="tab${active(k) ? ' on' : ''}" href="${href}" ${active(k) ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg><span>${label}</span></a>`).join('');
    setNav(`<div class="tabs" role="navigation" aria-label="Sections">${tabs}</div>
      <a class="me" href="#/setup" title="Shop details">${avatarHTML()}<span class="shopname">${esc(profile.name)}</span></a>
      ${key ? '<button class="btn btn-ghost btn-sm" id="lockBtn">Lock</button>' : ''}`);
    let bottom = document.getElementById('bottomnav');
    if (!bottom) { bottom = document.createElement('nav'); bottom.id = 'bottomnav'; bottom.setAttribute('aria-label', 'Sections'); document.body.appendChild(bottom); }
    bottom.innerHTML = tabs; document.body.classList.add('has-tabs');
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
    if (next && next.matches('.ledger, .builder, #setupForm, .list, .lift-me')) next.classList.add('lift');
  }

  // ---------- PIN lock ----------
  function lockNow() {
    if (!key) return;
    key = null; salt = null; profile = null; invoices = []; counter = 0; products = []; locked = true;
    renderLock();
  }
  // Auto-lock: after leaving the app (switching apps/tabs) or sitting idle for the chosen time.
  const lockAfter = () => { const v = store.get('lockafter', 60); return typeof v === 'number' ? v : 60; }; // seconds; 0 = immediately
  let hiddenAt = 0, lastActive = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (!key) return;
    if (document.hidden) { hiddenAt = Date.now(); if (lockAfter() === 0) lockNow(); }
    else if (Date.now() - hiddenAt > lockAfter() * 1000) lockNow();
  });
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
  setInterval(() => { if (key && !document.hidden && Date.now() - lastActive > Math.max(lockAfter(), 60) * 1000) lockNow(); }, 10000);

  let pinEntry = '';
  function renderLock() {
    document.body.classList.add('dark', 'locking');
    document.body.classList.remove('has-tabs');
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
          <div class="lock-avatar" aria-hidden="true">${store.get('lockpic', '') ? `<img src="${esc(store.get('lockpic', ''))}" alt="">` : esc(initials)}</div>
          <h1>${greet}${name ? `, ${esc(name)}` : ''}.</h1>
          <p class="lock-sub">${store.get('bio', null) ? 'Unlock to open your invoices.' : 'Enter your PIN to open your invoices.'}</p>
          ${store.get('bio', null) ? `<button type="button" class="btn btn-bio" id="bioBtn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 11v3a8 8 0 0 1-1.2 4.2M8.5 8.8A4 4 0 0 1 16 11v1.5M16 16.5c-.3 1.4-.8 2.7-1.5 3.8M5.5 16.5A13 13 0 0 0 6 11a6 6 0 0 1 9.4-4.9M18.2 8.2A6 6 0 0 1 18 11c0 1.1-.1 2.2-.3 3.2M3.6 9.5A9 9 0 0 1 19.5 6"/></svg>Use fingerprint or Face ID</button><p class="or">or enter your PIN</p>` : ''}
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
    const bb = document.getElementById('bioBtn');
    if (bb) bb.onclick = async () => {
      const msg = document.getElementById('pinMsg');
      msg.textContent = '';
      try {
        const k = await BM.bioUnlock(store.get('bio', null));
        await openVault(k);
      } catch (err) {
        msg.textContent = err && err.name === 'NotAllowedError' ? 'Fingerprint or Face ID was cancelled. Try again or use your PIN.' : 'Couldn’t unlock with fingerprint or Face ID. Use your PIN.';
      }
    };
    const f = document.getElementById('forgot');
    const wipeFlow = (btn) => {
      if (btn.dataset.armed) { wipeAll(); toast('Everything cleared. Set up your shop again.'); go('#/welcome'); route(); }
      else {
        btn.dataset.armed = '1'; btn.classList.add('danger');
        btn.textContent = store.get('recovery', null) ? 'Starting fresh deletes all invoices on this device. Tap again to continue.'
          : 'No recovery code was set up for this PIN, so the only way back in is to start fresh. That deletes all invoices on this device. Tap again to continue.';
      }
    };
    f.onclick = () => {
      if (!store.get('recovery', null)) { wipeFlow(f); return; }
      const card = app.querySelector('.lock-card');
      card.querySelectorAll('.pin-boxes, .keypad, #bioBtn, .or, #pinMsg, #forgot').forEach((el) => { el.hidden = true; });
      card.querySelector('.lock-sub').textContent = 'Type the recovery code you saved when you set your PIN.';
      card.insertAdjacentHTML('beforeend', `
        <form class="recform" id="recForm" novalidate>
          <label for="rec" class="sr">Recovery code</label>
          <input class="input rec-input" id="rec" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false">
          <p class="pin-msg" id="recMsg" role="alert"></p>
          <button class="btn btn-primary btn-block" type="submit">Unlock with recovery code</button>
          <button type="button" class="linkish" id="backPin">Back to PIN</button>
          <button type="button" class="linkish danger" id="noCode">I don’t have my code</button>
        </form>`);
      const rec = document.getElementById('rec'); rec.focus();
      rec.oninput = () => {
        const raw = rec.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
        rec.value = raw.match(/.{1,4}/g)?.join('-') || '';
      };
      document.getElementById('backPin').onclick = () => renderLock();
      document.getElementById('noCode').onclick = (e) => wipeFlow(e.currentTarget);
      document.getElementById('recForm').onsubmit = async (e) => {
        e.preventDefault();
        const msg = document.getElementById('recMsg');
        if (lockWaitLeft()) { msg.textContent = 'Too many wrong tries. Wait a moment.'; return; }
        msg.textContent = 'Checking…';
        try {
          const k = await BM.unwrapWithCode(rec.value, store.get('recovery', null));
          resetPin = true; store.set('pinfails', 0);
          history.replaceState(null, '', '#/setup');
          await openVault(k);
          toast('Unlocked. Choose a new PIN.');
        } catch {
          const fails = (store.get('pinfails', 0) || 0) + 1; store.set('pinfails', fails);
          if (fails % 5 === 0) store.set('lockuntil', Date.now() + 30000);
          msg.textContent = 'That code doesn’t match. Check it and try again.';
          const c = app.querySelector('.lock-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake');
        }
      };
    };
    showLockWait();
  }
  async function openVault(k) {
    const vault = store.get('vault', null);
    const data = await BM.unseal(k, vault);
    key = k; salt = vault.salt; profile = data.profile; invoices = data.invoices || []; counter = data.counter || 0; products = data.products || [];
    locked = false; lastActive = Date.now();
    document.body.classList.remove('dark', 'locking');
    route();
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
      await openVault(await BM.deriveKey(pinEntry, vault.salt));
      store.set('pinfails', 0);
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
    if (e.target.matches && e.target.matches('input, textarea')) return;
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
    profile = { name: "Tola's Bedding", country: 'NG', currency: 'NGN', ig: 'tolasbedding', wa: '08034567812', waCountry: 'NG', waDial: '234', bank: 'Moniepoint MFB', acct: '8034567812', acctName: 'Tola Bedding Ventures', payLink: '', logo: '' };
    counter = 0;
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
    products = [
      ['Duvet set (king)', 38000], ['Duvet set (queen)', 32000], ['Bedsheet + 4 pillowcases', 15500], ['Pillowcases (pair)', 4500],
      ['Throw pillow', 6000], ['Pillow insert', 2500], ['Mattress protector', 12000], ['Blackout curtains', 27000],
    ].map(([name, price]) => ({ id: uid(), name, price }));
    const P = Object.fromEntries(products.map((x) => [x.name, x.price]));
    const t = today();
    const people = {
      'Chiamaka O.': '08123456789', 'Ibrahim S.': '07031234567', 'Funke B.': '', 'Ada N.': '09012345678',
      'Kunle A.': '08055556666', 'Zainab M.': '08167891234', 'Tobi E.': '07069998877',
    };
    // [customer, [[product, qty]], delivery, created days ago, days to pay, payments [[amount or 'all', days ago]], reminders]
    const rows = [
      ['Zainab M.', [['Blackout curtains', 2]], 4000, 52, 3, [['all', 50]]],
      ['Tobi E.', [['Throw pillow', 2], ['Pillow insert', 2]], 2000, 36, 3, [[5000, 34]], 0, 12],
      ['Chiamaka O.', [['Duvet set (queen)', 1]], 3000, 46, 2, [['all', 45]]],
      ['Tobi E.', [['Bedsheet + 4 pillowcases', 1], ['Pillowcases (pair)', 1]], 2500, 40, 2, [['all', 38]]],
      ['Ada N.', [['Throw pillow', 4], ['Pillow insert', 4]], 0, 33, 3, [['all', 30]]],
      ['Zainab M.', [['Duvet set (king)', 1]], 3500, 27, 2, [['all', 26]]],
      ['Chiamaka O.', [['Mattress protector', 2]], 2000, 21, 2, [['all', 20]]],
      ['Kunle A.', [['Bedsheet + 4 pillowcases', 2]], 2500, 16, 2, [['all', 13]]],
      ['Funke B.', [['Throw pillow', 4], ['Pillow insert', 4]], 0, 11, 3, [['all', 9]]],
      ['Chiamaka O.', [['Duvet set (queen)', 1]], 3000, 9, 2, [['all', 8]]],
      ['Ibrahim S.', [['Bedsheet + 4 pillowcases', 2]], 2500, 7, 2, [], 2],
      ['Zainab M.', [['Blackout curtains', 3], ['Duvet set (king)', 1]], 5000, 5, 7, [[50000, 4]]],
      ['Ada N.', [['Duvet set (king)', 1], ['Pillowcases (pair)', 2]], 3500, 1, 2, []],
      ['Kunle A.', [['Mattress protector', 1]], 2000, 0, 2, []],
    ];
    invoices = rows.map(([customer, items, delivery, ago, dueIn, pays, reminders = 0, offAgo = null]) => {
      const created = addDays(t, -ago);
      const inv = {
        id: uid(), number: nextNumber(), customer, customerPhone: people[customer], customerCountry: 'NG', customerDial: '234',
        items: items.map(([desc, qty]) => ({ desc, qty, price: P[desc] })), delivery, note: '',
        created, due: addDays(created, dueIn), status: 'pending', paidOn: '', payments: [],
        reminders, lastReminder: reminders ? addDays(t, -1) : '', biz: { ...profile },
      };
      pays.forEach(([amt, d]) => inv.payments.push({ amount: amt === 'all' ? total(inv) - paidSum(inv) : amt, date: addDays(t, -d) }));
      if (inv.payments.length && balance(inv) <= 0) { inv.status = 'paid'; inv.paidOn = inv.payments[inv.payments.length - 1].date; }
      if (offAgo !== null) { inv.writtenOffAmount = balance(inv); inv.writtenOffOn = addDays(t, -offAgo); inv.status = 'writtenoff'; }
      return inv;
    }).reverse();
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
          <div class="logo-field">
            <div id="logoPrev">${p.logo ? `<img class="logo-big" src="${esc(p.logo)}" alt="Shop picture">` : '<span class="logo-big logo-empty" aria-hidden="true">+</span>'}</div>
            <div>
              <span class="label">Shop picture <span class="hint">(optional)</span></span>
              <p class="hint" style="margin:2px 0 10px">Your logo or a photo. It shows on invoices, receipts and your lock screen.</p>
              <div class="group" style="align-items:center">
                <label class="btn btn-ghost btn-sm filebtn" for="logoFile">${p.logo ? 'Change picture' : 'Upload picture'}</label>
                <input type="file" id="logoFile" accept="image/*" class="sr">
                <button type="button" class="linkish danger" id="logoRm" ${p.logo ? '' : 'hidden'}>Remove</button>
              </div>
            </div>
          </div>
          ${resetPin ? '<p class="infoline">You unlocked with your recovery code. Choose a new PIN below, then save.</p>' : ''}
          <div class="field"><label for="name">Shop name</label><input class="input" id="name" required value="${esc(p.name || '')}" placeholder="e.g. Tola's Bedding"></div>
          <div class="row2">
            <div class="field"><label for="country">Country</label><select class="input" id="country">${countryOptions(cIso)}</select></div>
            <div class="field"><label for="currency">Currency</label><select class="input" id="currency">${currencyOptions(p.currency || BM.country(cIso)[3])}</select></div>
          </div>
          <div class="row2">
            <div class="field"><label for="email">Email <span class="hint">(optional)</span></label><input class="input" id="email" type="email" autocomplete="email" value="${esc(p.email || '')}" placeholder="you@gmail.com"><span class="hint">Used to email yourself your recovery code.</span></div>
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
        <fieldset><legend>Security</legend>
          ${key ? `<p class="pin-on">PIN lock is on. Your invoices are encrypted on this device.</p>
          <div class="group"><button type="button" class="btn btn-ghost btn-sm" id="chgPin">Change PIN</button><button type="button" class="btn btn-ghost btn-sm" id="offPin">Turn off PIN</button></div>
          <div class="field" style="margin-top:16px;max-width:300px"><label for="lockAfter">Lock automatically</label>
            <select class="input" id="lockAfter">${[[0, 'As soon as I leave the app'], [60, 'After 1 minute'], [300, 'After 5 minutes'], [900, 'After 15 minutes']].map(([v, l]) => `<option value="${v}" ${lockAfter() === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
            <span class="hint">Also locks if the app sits untouched for this long (at least 1 minute).</span></div>
          <div class="bio-box" id="bioBox"></div>
          <div class="bio-box" id="recBox">
            ${store.get('recovery', null) ? '<p class="pin-on" style="margin:0 0 8px">Recovery code is set. You can use it if you forget your PIN.</p>' : '<p class="warnline" style="margin:0 0 8px">No recovery code yet. If you forget your PIN, your invoices can’t be recovered.</p>'}
            <button type="button" class="btn btn-ghost btn-sm" id="recNew">${store.get('recovery', null) ? 'Make a new recovery code' : 'Create a recovery code'}</button>
            <div class="partform" id="recConfirm" hidden><label for="recPin">Confirm your PIN</label>
              <div class="partrow"><input class="input pin-input" id="recPin" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password" placeholder="4 digits"><button type="button" class="btn btn-primary" id="recGo">Continue</button></div>
              <p class="hint">Any old recovery code stops working.</p></div>
          </div>`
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
    let pendingLogo = p.logo || '';
    const paintLogo = () => {
      $('logoPrev').innerHTML = pendingLogo ? `<img class="logo-big" src="${esc(pendingLogo)}" alt="Shop picture">` : '<span class="logo-big logo-empty" aria-hidden="true">+</span>';
      $('logoRm').hidden = !pendingLogo;
      app.querySelector('.filebtn').textContent = pendingLogo ? 'Change picture' : 'Upload picture';
    };
    $('logoFile').onchange = async () => {
      const file = $('logoFile').files[0]; if (!file) return;
      try { pendingLogo = await BM.shrinkImage(file); paintLogo(); toast('Picture added. Save to keep it.'); } catch { toast('That file isn’t a picture we can use. Try a JPG or PNG.'); }
      $('logoFile').value = '';
    };
    $('logoRm').onclick = () => { pendingLogo = ''; paintLogo(); };
    if ($('usePin')) $('usePin').onchange = () => { $('pinFields').hidden = !$('usePin').checked; if ($('usePin').checked) $('pin1').focus(); };
    if ($('chgPin')) $('chgPin').onclick = () => { $('pinFields').hidden = false; $('pin1').focus(); };
    if ($('offPin')) {
      $('offPin').onclick = async (e) => {
        const b = e.currentTarget;
        if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Tap again to turn off'; return; }
        key = null; salt = null; ['vault', 'lockname', 'lockpic', 'bio', 'recovery'].forEach(store.del); await persist();
        toast('PIN lock turned off'); renderSetup();
      };
    }
    if ($('lockAfter')) $('lockAfter').onchange = () => { store.set('lockafter', Number($('lockAfter').value)); toast('Auto-lock updated'); };
    async function paintBio() {
      const box = $('bioBox'); if (!box) return;
      if (store.get('bio', null)) {
        box.innerHTML = `<p class="pin-on" style="margin:0 0 8px">Fingerprint / Face ID unlock is on.</p><button type="button" class="btn btn-ghost btn-sm" id="bioOff">Turn off fingerprint / Face ID</button>`;
        $('bioOff').onclick = () => { store.del('bio'); toast('Fingerprint / Face ID turned off'); paintBio(); };
      } else if (await BM.bioAvailable()) {
        box.innerHTML = `<button type="button" class="btn btn-ghost btn-sm" id="bioOn">Use fingerprint or Face ID to unlock</button>
          <div class="partform" id="bioConfirm" hidden><label for="bioPin">Confirm your PIN to turn it on</label>
          <div class="partrow"><input class="input pin-input" id="bioPin" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password" placeholder="4 digits"><button type="button" class="btn btn-primary" id="bioGo">Continue</button></div>
          <p class="hint">Your phone will ask for your fingerprint, face or screen lock next.</p></div>`;
        $('bioOn').onclick = () => { $('bioConfirm').hidden = false; $('bioPin').focus(); };
        $('bioGo').onclick = async () => {
          const pin = $('bioPin').value.trim();
          if (!/^\d{4}$/.test(pin)) { $('bioPin').classList.add('err'); return; }
          try {
            const bits = await BM.deriveBits(pin, salt);
            await BM.unseal(await crypto.subtle.importKey('raw', bits, { name: 'AES-GCM' }, false, ['decrypt']), store.get('vault', null));
            store.set('bio', await BM.bioEnroll(profile.name, bits));
            toast('Fingerprint / Face ID is on'); paintBio();
          } catch (err) {
            const m = err && err.message === 'no-prf' ? 'This phone or browser can’t use fingerprint unlock with encryption yet. Your PIN still works.'
              : err && err.name === 'NotAllowedError' ? 'Cancelled. Tap the button to try again.'
              : err && err.name === 'OperationError' ? 'That PIN isn’t right.' : 'Couldn’t turn it on. Try again.';
            toast(m);
          }
        };
      } else {
        box.innerHTML = '<p class="hint" style="margin:0">Fingerprint / Face ID unlock isn’t available in this browser. Your PIN still protects your invoices.</p>';
      }
    }
    paintBio();
    if ($('recNew')) {
      $('recNew').onclick = () => { $('recConfirm').hidden = false; $('recPin').focus(); };
      $('recGo').onclick = async () => {
        const pin = $('recPin').value.trim();
        if (!/^\d{4}$/.test(pin)) { $('recPin').classList.add('err'); return; }
        try {
          const bits = await BM.deriveBits(pin, salt);
          await BM.unseal(await BM.keyFromBits(bits), store.get('vault', null));
          const code = BM.newRecoveryCode();
          store.set('recovery', await BM.wrapWithCode(code, bits));
          pendingCode = { code, next: '#/setup' }; renderRecovery();
        } catch { $('recPin').classList.add('err'); toast('That PIN isn’t right.'); }
      };
    }
    if (resetPin && key) { $('pinFields').hidden = false; $('pin1').focus(); }
    $('acct').addEventListener('input', suggest);
    $('bank').addEventListener('input', suggest);
    applyCountry();

    const f = $('setupForm');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = (id) => $(id).value.trim();
      const wantPin = !$('pinFields').hidden;
      const data = {
        name: v('name'), email: v('email'), country: v('country'), currency: v('currency'), ig: v('ig').replace(/^@/, ''),
        wa: v('wa'), waCountry: v('waCountry'), waDial: dialOf(v('waCountry')),
        logo: pendingLogo,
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
      let newBits = null;
      if (wantPin) {
        salt = BM.newSalt(); newBits = await BM.deriveBits(v('pin1'), salt); key = await BM.keyFromBits(newBits);
        if (store.get('bio', null)) { store.del('bio'); toast('PIN changed. Turn fingerprint / Face ID on again.'); }
      }
      if (key) store.set('lockname', profile.name);
      await persist();
      if (newBits) {
        // A new PIN always gets a fresh recovery code (the old one only fits the old PIN).
        const code = BM.newRecoveryCode();
        store.set('recovery', await BM.wrapWithCode(code, newBits));
        resetPin = false; pendingCode = { code, next: first ? '#/new' : '#/' };
        renderRecovery(); return;
      }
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
    const pending = invoices.filter(isOpen);
    const overdue = pending.filter(isOverdue);
    const month = today().slice(0, 7);
    const monthPays = invoices.flatMap((i) => paymentsOf(i)).filter((p) => (p.date || '').startsWith(month));
    const collectedSum = monthPays.reduce((s, p) => s + p.amount, 0);
    const sum = (arr) => arr.reduce((s, i) => s + balance(i), 0);
    const shown = invoices.filter((i) => filter === 'all' || (filter === 'unpaid' && isOpen(i)) || (filter === 'overdue' && isOverdue(i)) || (filter === 'paid' && i.status === 'paid') || (filter === 'off' && i.status === 'writtenoff'));

    app.innerHTML = `
      <div class="page-head">
        <div><h1>Who owes you</h1><p>${pending.length ? `${pending.length} unpaid invoice${pending.length > 1 ? 's' : ''}` : 'Everyone has paid.'}</p></div>
        <a class="btn btn-primary" href="#/new">New invoice</a>
      </div>
      <section class="ledger" aria-label="Summary">
        <div class="owed"><p>Owed to you</p><strong>${naira(sum(pending))}</strong><p class="small">across ${pending.length} invoice${pending.length === 1 ? '' : 's'}</p></div>
        <div><p>Collected this month</p><strong>${naira(collectedSum)}</strong><p class="small">${monthPays.length} payment${monthPays.length === 1 ? '' : 's'}</p></div>
        <div><p>Overdue</p><strong style="color:${overdue.length ? 'var(--stamp)' : 'inherit'}">${naira(sum(overdue))}</strong><p class="small">${overdue.length} past due date</p></div>
      </section>
      ${invoices.length ? `
      <div class="filters" role="group" aria-label="Filter invoices">
        ${[['all', 'All'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['paid', 'Paid'], ...(invoices.some((i) => i.status === 'writtenoff') ? [['off', 'Written off']] : [])].map(([k, l]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}
      </div>
      <div class="list">${shown.length ? shown.map(rowHTML).join('') : '<div class="empty"><p>No invoices here.</p></div>'}</div>` : `
      <div class="list"><div class="empty"><h2>No invoices yet</h2><p>Create one, send the link, and it shows up here.</p><a class="btn btn-primary" href="#/new">Create your first invoice</a></div></div>`}`;
    app.querySelectorAll('.chip').forEach((c) => { c.onclick = () => { filter = c.dataset.f; renderDashboard(); }; });
  }

  // Payments with dates; older "paid" invoices count as one payment on paidOn.
  function paymentsOf(i) {
    if (Array.isArray(i.payments) && i.payments.length) return i.payments.map((p) => ({ amount: Number(p.amount) || 0, date: p.date }));
    return i.status === 'paid' ? [{ amount: total(i), date: i.paidOn }] : [];
  }
  function statusOf(i) {
    if (i.status === 'paid') return ['paid', 'Paid'];
    if (i.status === 'writtenoff') return ['off', 'Written off'];
    if (isPart(i) && !isOverdue(i)) return ['part', `Part paid · ${naira(balance(i), i)} left`];
    if (isOverdue(i)) { const d = daysBetween(i.due, today()); return ['overdue', `${d} day${d > 1 ? 's' : ''} late`]; }
    const d = daysBetween(today(), i.due);
    return ['pending', d === 0 ? 'Due today' : `Due in ${d} day${d > 1 ? 's' : ''}`];
  }
  function rowHTML(i) {
    const [cls, label] = statusOf(i);
    return `<a class="inv" href="#/inv/${i.id}">
      <div class="inv-who"><strong>${esc(i.customer)}</strong><span>${esc(i.number)} · ${esc(fmtDate(i.created))}</span></div>
      <div class="inv-amt">${naira(i.status === 'paid' ? total(i) : balance(i), i)}</div>
      <span class="status ${cls}">${label}</span>
    </a>`;
  }

  // ---------- New invoice ----------
  function renderNew(custKey) {
    shopNav();
    const pre = custKey ? customersList().find((c) => c.key === decodeURIComponent(custKey)) : null;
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
          ${products.length ? `<div class="quick" role="group" aria-label="Add a saved product">${products.map((x) => `<button type="button" class="qchip" data-pid="${x.id}">${esc(x.name)} <em>${naira(x.price)}</em></button>`).join('')}</div>`
            : '<p class="hint" style="margin:0 0 10px">Tip: save your items under <a href="#/products">Products</a> to add them in one tap.</p>'}
          <datalist id="prodlist">${products.map((x) => `<option value="${esc(x.name)}">`).join('')}</datalist>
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
          <input class="input" data-k="desc" list="prodlist" aria-label="Item ${n + 1} name" placeholder="e.g. Duvet set (king)" value="${esc(it.desc)}">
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
    if (pre) {
      document.getElementById('customer').value = pre.name;
      document.getElementById('cphone').value = pre.phone || '';
      if (pre.country) document.getElementById('cdial').value = pre.country;
    }
    drawItems(); sync();
    const form = document.getElementById('invForm');
    form.addEventListener('input', (e) => {
      // Picking a saved product name fills in its price.
      if (e.target.dataset.k === 'desc') {
        const pr = products.find((x) => x.name.toLowerCase() === e.target.value.trim().toLowerCase());
        const priceEl = e.target.closest('.item').querySelector('[data-k=price]');
        if (pr && !priceEl.value) priceEl.value = pr.price;
      }
      sync();
    });
    app.querySelectorAll('.qchip').forEach((c) => {
      c.onclick = () => {
        sync();
        const pr = products.find((x) => x.id === c.dataset.pid); if (!pr) return;
        const same = draft.items.find((it) => it.desc.trim().toLowerCase() === pr.name.toLowerCase());
        if (same) same.qty = (Number(same.qty) || 0) + 1;
        else {
          const empty = draft.items.find((it) => !it.desc.trim() && !String(it.price).trim());
          if (empty) { empty.desc = pr.name; empty.qty = 1; empty.price = pr.price; } else draft.items.push({ desc: pr.name, qty: 1, price: pr.price });
        }
        drawItems(); sync(); toast(`${pr.name} added`);
      };
    });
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
  async function renderDetail(id, opts = {}) {
    const inv = find(id);
    const link = await payUrl(inv);
    if (!location.hash.startsWith(`#/inv/${id}`) || locked) return; // user moved on while the link was being made
    shopNav();
    const paid = inv.status === 'paid';
    const off = inv.status === 'writtenoff';
    const first = (inv.customer || '').split(' ')[0];
    const part = isPart(inv), bal = balance(inv);
    const msgSend = `Hi ${first}, here’s your invoice from ${inv.biz.name} for ${naira(part ? bal : total(inv), inv)}${part ? ' (balance left)' : ''} (${inv.number}).\n\nPay here 👇\n${link}\n\nThank you!`;
    const msgRemind = `Hi ${first}, a gentle reminder about invoice ${inv.number} from ${inv.biz.name}: ${part ? `balance of ${naira(bal, inv)}` : naira(total(inv), inv)}${isOverdue(inv) ? `, due ${fmtDate(inv.due)}` : `, due ${fmtDate(inv.due)}`}.\n\nPay here 👇\n${link}\n\nIf you’ve already sent it, please ignore this. 🙏`;
    const msgReceipt = `Hi ${first}, we’ve received your payment of ${naira(total(inv), inv)}. Thank you!\n\nYour receipt 👇\n${link}`;
    const [cls, label] = statusOf(inv);

    app.innerHTML = `
      <a class="back" href="#/">← All invoices</a>
      <div class="page-head"><div><h1>${esc(inv.customer)}</h1><p>${esc(inv.number)} · <span class="status ${cls}">${label}</span></p></div></div>
      <div class="detail">
        <div class="slipwrap">${slipHTML(inv, { stampAnim: opts.stamp })}</div>
        <div class="acts">
          ${off ? `
          <section class="offbox">
            <h2>Written off</h2>
            <p>You closed this invoice on ${esc(fmtDate(inv.writtenOffOn))}. ${naira(inv.writtenOffAmount || bal, inv)} was never collected${paidSum(inv) ? ` (the ${naira(paidSum(inv), inv)} paid before that still counts as revenue)` : ''}. It no longer counts as money owed, and the customer’s link now says the invoice is closed.</p>
            <button class="btn btn-ghost btn-sm" id="restore">Restore invoice</button>
          </section>` : paid ? `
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
            <p style="margin:0 0 12px;color:var(--muted);font-size:14px">Check your bank app first. Paid in full? Mark it paid and the customer’s link turns into a receipt. Paid part of it? Record what came in.</p>
            <div class="group">
              <button class="btn btn-paid" id="markPaid">${part ? `Mark balance paid (${naira(bal, inv)})` : 'Mark as paid'}</button>
              <button class="btn btn-ghost" id="partBtn" aria-expanded="false">Record a part payment</button>
            </div>
            <form class="partform" id="partForm" hidden>
              <label for="partAmt">Amount received</label>
              <div class="partrow">
                <div class="prefix" style="--pl:${BM.symbol(inv.biz.currency || cur()).trim().length}"><span>${esc(BM.symbol(inv.biz.currency || cur()).trim())}</span><input class="input" id="partAmt" inputmode="decimal" placeholder="0"></div>
                <button class="btn btn-primary" type="submit">Record payment</button>
              </div>
              <p class="hint">Balance now: ${naira(bal, inv)}</p>
            </form>
            <div class="group" style="margin-top:12px">
              <a class="btn btn-ghost" id="remind" target="_blank" rel="noopener" href="${esc(waLink(inv.customerPhone, msgRemind, inv.customerDial))}">Send a reminder</a>
            </div>
          </section>`}
          <section>
            <h2>History</h2>
            <ul class="timeline">
              <li><strong>Created</strong> ${esc(fmtDate(inv.created))}</li>
              <li><strong>Due</strong> ${esc(fmtDate(inv.due))}</li>
              ${inv.reminders ? `<li><strong>Reminded</strong> ${inv.reminders} time${inv.reminders > 1 ? 's' : ''}, last on ${esc(fmtDate(inv.lastReminder))}</li>` : ''}
              ${paymentsOf(inv).map((pm) => `<li><strong>Payment</strong> ${naira(pm.amount, inv)}${pm.date ? ` on ${esc(fmtDate(pm.date))}` : ''}</li>`).join('')}
              ${paid ? `<li><strong>Paid in full</strong> ${esc(fmtDate(inv.paidOn))}</li>` : off ? `<li><strong>Written off</strong> ${naira(inv.writtenOffAmount || bal, inv)} on ${esc(fmtDate(inv.writtenOffOn))}</li>` : part ? `<li><strong>Balance</strong> ${naira(bal, inv)}</li>` : ''}
            </ul>
          </section>
          <section class="group">
            ${paid ? '<button class="linkish" id="markUnpaid">Mark as unpaid</button>' : ''}
            ${!paid && !off ? '<button class="linkish" id="writeOff">Write off (they won’t pay)</button>' : ''}
            <button class="linkish danger" id="del">Delete invoice</button>
          </section>
        </div>
      </div>`;

    const $ = (s) => document.getElementById(s);
    if ($('img')) $('img').onclick = () => { downloadSlip(inv); toast(paid ? 'Receipt image saved' : 'Invoice image saved'); };
    if ($('copyLink')) $('copyLink').onclick = async () => toast((await copy(link)) ? 'Link copied' : 'Copy failed. Press and hold the link to copy it.');
    if ($('copyMsg')) $('copyMsg').onclick = async () => toast((await copy(msgSend)) ? 'Message copied. Paste it in the DM.' : 'Copy failed');
    if ($('remind')) $('remind').addEventListener('click', () => { inv.reminders = (inv.reminders || 0) + 1; inv.lastReminder = today(); save(); setTimeout(() => renderDetail(id), 300); });
    const addPayment = (amount) => {
      if (!Array.isArray(inv.payments) || !inv.payments.length) inv.payments = paymentsOf(inv);
      inv.payments.push({ amount, date: today() });
      if (balance(inv) <= 0) { inv.status = 'paid'; inv.paidOn = today(); }
      save();
    };
    if ($('markPaid')) $('markPaid').onclick = () => { addPayment(balance(inv)); renderDetail(id, { stamp: true }); toast('Marked as paid'); };
    if ($('partBtn')) {
      $('partBtn').onclick = () => { const f = $('partForm'); f.hidden = !f.hidden; $('partBtn').setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) $('partAmt').focus(); };
      $('partForm').onsubmit = (e) => {
        e.preventDefault();
        const amt = Number(String($('partAmt').value).replace(/[^\d.]/g, ''));
        if (!amt) { $('partAmt').classList.add('err'); $('partAmt').focus(); return; }
        const amount = Math.min(amt, balance(inv));
        addPayment(amount);
        if (inv.status === 'paid') { renderDetail(id, { stamp: true }); toast('Paid in full'); }
        else { renderDetail(id); toast(`${naira(amount, inv)} recorded. ${naira(balance(inv), inv)} left.`); }
      };
    }
    if ($('writeOff')) $('writeOff').onclick = (e) => {
      const b = e.currentTarget;
      if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = `Tap again to write off ${naira(balance(inv), inv)}`; return; }
      inv.writtenOffAmount = balance(inv); inv.writtenOffOn = today(); inv.status = 'writtenoff';
      save(); renderDetail(id); toast('Invoice written off');
    };
    if ($('restore')) $('restore').onclick = () => {
      inv.status = 'pending'; delete inv.writtenOffOn; delete inv.writtenOffAmount;
      save(); renderDetail(id); toast('Invoice restored');
    };
    if ($('markUnpaid')) $('markUnpaid').onclick = () => { inv.status = 'pending'; inv.paidOn = ''; inv.payments = []; save(); renderDetail(id); toast('Marked as unpaid'); };
    $('del').onclick = (e) => {
      const b = e.currentTarget;
      if (b.dataset.armed) { invoices = invoices.filter((i) => i.id !== id); save(); toast('Invoice deleted'); go('#/'); }
      else { b.dataset.armed = '1'; b.textContent = 'Tap again to delete'; }
    };
  }

  // ---------- Save your recovery code ----------
  function renderRecovery() {
    const { code, next } = pendingCode;
    shopNav();
    const body = (email) => `My BalanceMe recovery code for ${profile.name}:\n\n${code}\n\nIf I forget my PIN: open BalanceMe, tap “Forgot PIN?” on the lock screen and type this code.\nDon’t share this code with anyone.`;
    const subject = 'My BalanceMe recovery code';
    app.innerHTML = `
      <div class="page-head"><div><h1>Save your recovery code</h1><p>If you ever forget your PIN, this code is the only way back into your invoices.</p></div></div>
      <section class="panel reccard lift-me">
        <div class="rc-code" aria-label="Recovery code ${esc(code.split('').join(' '))}">${esc(code)}</div>
        <div class="field"><label for="rcEmail">Send it to this email</label><input class="input" id="rcEmail" type="email" autocomplete="email" value="${esc(profile.email || '')}" placeholder="you@gmail.com"></div>
        <div class="group">
          <a class="btn btn-primary" id="rcMail" href="#">Email it to me</a>
          ${profile.wa ? `<a class="btn btn-wa" id="rcWa" target="_blank" rel="noopener" href="${esc(waLink(profile.wa, body(), profile.waDial))}">Send to my WhatsApp</a>` : ''}
          <button class="btn btn-ghost" id="rcCopy" type="button">Copy code</button>
        </div>
        <p class="hint" style="margin:10px 0 0">On a computer? <a id="rcGmail" target="_blank" rel="noopener" href="#">Open it in Gmail instead</a>.</p>
        <ul class="rc-tips">
          <li>Keep it somewhere safe, like your email or a note. Anyone with this code and your phone can open your invoices.</li>
          <li>Setting a new PIN gives you a new code. Old codes stop working.</li>
        </ul>
        <label class="check"><input type="checkbox" id="rcSaved"> I’ve saved my recovery code</label>
        <button class="btn btn-primary btn-block" id="rcDone" type="button" disabled style="margin-top:14px">Done</button>
      </section>`;
    const $ = (id) => document.getElementById(id);
    const paintLinks = () => {
      const to = $('rcEmail').value.trim();
      $('rcMail').href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body())}`;
      $('rcGmail').href = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body())}`;
    };
    paintLinks();
    $('rcEmail').oninput = paintLinks;
    $('rcEmail').onchange = () => { profile.email = $('rcEmail').value.trim(); save(); };
    $('rcCopy').onclick = async () => toast((await copy(code)) ? 'Recovery code copied' : 'Copy failed. Write it down instead.');
    $('rcSaved').onchange = () => { $('rcDone').disabled = !$('rcSaved').checked; };
    $('rcDone').onclick = () => { pendingCode = null; toast('Recovery code saved. You’re all set.'); location.hash === next ? route() : go(next); };
  }

  // Month with the most money collected (ties: more payments wins). Falls back to invoice dates if nothing is paid yet.
  function bestMonth(invs) {
    const map = new Map();
    invs.forEach((i) => paymentsOf(i).forEach((p) => {
      if (!p.date) return;
      const k = p.date.slice(0, 7); const v = map.get(k) || { month: k, sum: 0, count: 0, orders: new Set() };
      v.sum += p.amount; v.count += 1; v.orders.add(i.id); map.set(k, v);
    }));
    if (!map.size) {
      invs.forEach((i) => { if (!i.created) return; const k = i.created.slice(0, 7); const v = map.get(k) || { month: k, sum: 0, count: 0, orders: new Set(), invoicedOnly: true }; v.orders.add(i.id); v.sum += total(i); map.set(k, v); });
    }
    const best = [...map.values()].sort((a, b) => b.sum - a.sum || b.orders.size - a.orders.size)[0];
    if (!best) return null;
    const [y, m] = best.month.split('-').map(Number);
    best.label = new Date(Date.UTC(y, m - 1, 1, 12)).toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
    return best;
  }

  // ---------- Customers (built from invoices, nothing extra to type) ----------
  function customersList() {
    const map = new Map();
    invoices.forEach((i) => {
      const phone = BM.waNumber(i.customerPhone, i.customerDial);
      const k = phone ? 'p' + phone : 'n' + String(i.customer || '').trim().toLowerCase();
      if (!map.has(k)) map.set(k, { key: k, name: i.customer, phone: i.customerPhone || '', country: i.customerCountry || '', dial: i.customerDial || '', invoices: [] });
      map.get(k).invoices.push(i);
    });
    return [...map.values()].map((c) => {
      c.invoices.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
      const latest = c.invoices[0];
      c.name = latest.customer; c.phone = latest.customerPhone || c.phone; c.country = latest.customerCountry || c.country; c.dial = latest.customerDial || c.dial;
      c.spent = c.invoices.reduce((s, i) => s + paidSum(i), 0);
      c.owes = c.invoices.reduce((s, i) => s + (isOpen(i) ? balance(i) : 0), 0);
      c.last = latest.created;
      return c;
    }).sort((a, b) => b.spent - a.spent || (b.last || '').localeCompare(a.last || ''));
  }
  const initialsOf = (n) => String(n || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

  function renderCustomers() {
    shopNav();
    const list = customersList();
    app.innerHTML = `
      <div class="page-head"><div><h1>Customers</h1><p>${list.length ? `${list.length} ${list.length === 1 ? 'person has' : 'people have'} bought from you` : 'Customers appear here after their first invoice.'}</p></div></div>
      ${list.length ? `
      <div class="list lift-me">
        <div class="searchrow"><input class="input" id="q" type="search" placeholder="Search customers" aria-label="Search customers"></div>
        <div id="clist">${list.map(custRow).join('')}</div>
      </div>` : `
      <div class="list lift-me"><div class="empty"><h2>No customers yet</h2><p>Create an invoice and the customer is saved here automatically.</p><a class="btn btn-primary" href="#/new">New invoice</a></div></div>`}`;
    const q = document.getElementById('q');
    if (q) q.oninput = () => {
      const t = q.value.trim().toLowerCase();
      document.getElementById('clist').innerHTML = list.filter((c) => c.name.toLowerCase().includes(t) || (c.phone || '').includes(t)).map(custRow).join('') || '<div class="empty"><p>No customer matches that.</p></div>';
    };
  }
  function custRow(c) {
    const n = c.invoices.length;
    return `<a class="inv cust" href="#/customer/${encodeURIComponent(c.key)}">
      <span class="cav" aria-hidden="true">${esc(initialsOf(c.name))}</span>
      <div class="inv-who"><strong>${esc(c.name)}</strong><span>${n} order${n === 1 ? '' : 's'} · last ${esc(fmtDate(c.last))}</span>
        ${c.owes ? `<span class="status overdue owes">Owes ${naira(c.owes)}</span>` : ''}</div>
      <div class="cust-right"><div class="inv-amt">${naira(c.spent)}</div><span class="small-muted">spent</span></div>
    </a>`;
  }
  function renderCustomer(k) {
    shopNav();
    const c = customersList().find((x) => x.key === k);
    if (!c) { go('#/customers'); return; }
    const first = c.name.split(' ')[0];
    app.innerHTML = `
      <a class="back" href="#/customers">← Customers</a>
      <div class="page-head">
        <div><h1>${esc(c.name)}</h1><p>${c.phone ? esc(c.phone) + ' · ' : ''}customer since ${esc(fmtDate(c.invoices[c.invoices.length - 1].created))}</p></div>
        <div class="group">
          <a class="btn btn-primary" href="#/new/${encodeURIComponent(c.key)}">New invoice for ${esc(first)}</a>
          ${c.phone ? `<a class="btn btn-ghost" target="_blank" rel="noopener" href="${esc(waLink(c.phone, `Hi ${first}, `, c.dial))}">Chat on WhatsApp</a>` : ''}
        </div>
      </div>
      <section class="ledger ledger4" aria-label="Customer summary">
        <div class="owed"><p>Total spent</p><strong>${naira(c.spent)}</strong><p class="small">across ${c.invoices.length} order${c.invoices.length === 1 ? '' : 's'}</p></div>
        <div><p>Owes you</p><strong style="color:${c.owes ? 'var(--stamp)' : 'inherit'}">${naira(c.owes)}</strong><p class="small">${c.owes ? 'unpaid balance' : 'all settled'}</p></div>
        <div><p>Average order</p><strong>${naira(c.invoices.reduce((s, i) => s + total(i), 0) / c.invoices.length)}</strong><p class="small">per invoice</p></div>
        ${(() => { const bm = bestMonth(c.invoices); return bm ? `<div><p>Busiest month</p><strong>${esc(bm.label)}</strong><p class="small">${bm.invoicedOnly ? `${naira(bm.sum)} invoiced` : `${naira(bm.sum)} paid`} · ${bm.orders.size} order${bm.orders.size === 1 ? '' : 's'}</p></div>` : ''; })()}
      </section>
      <h2 class="section-title">Invoices</h2>
      <div class="list">${c.invoices.map(rowHTML).join('')}</div>`;
  }

  // ---------- Products ----------
  function soldCount(name) {
    const n = name.trim().toLowerCase();
    return invoices.reduce((s, i) => s + (i.items || []).filter((it) => String(it.desc).trim().toLowerCase() === n).reduce((q, it) => q + (Number(it.qty) || 0), 0), 0);
  }
  function renderProducts(editId = null) {
    shopNav();
    const sym = BM.symbol(cur()).trim();
    app.innerHTML = `
      <div class="page-head"><div><h1>Products</h1><p>Save what you sell once. Then add it to any invoice in one tap.</p></div></div>
      <form class="panel lift-me addprod" id="addProd" novalidate>
        <div class="field"><label for="pname">Product name</label><input class="input" id="pname" placeholder="e.g. Duvet set (king)" autocomplete="off"></div>
        <div class="field"><label for="pprice">Price</label><div class="prefix" style="--pl:${sym.length}"><span>${esc(sym)}</span><input class="input" id="pprice" inputmode="decimal" placeholder="0"></div></div>
        <button class="btn btn-primary" type="submit">Add product</button>
      </form>
      <div class="list prodlist">${products.length ? products.map((x) => x.id === editId ? `
        <form class="inv prod editing" data-id="${x.id}">
          <input class="input" name="n" value="${esc(x.name)}" aria-label="Product name">
          <div class="prefix" style="--pl:${sym.length}"><span>${esc(sym)}</span><input class="input" name="p" inputmode="decimal" value="${esc(x.price)}" aria-label="Price"></div>
          <div class="group"><button class="btn btn-primary btn-sm" type="submit">Save</button><button class="btn btn-ghost btn-sm" type="button" data-cancel>Cancel</button></div>
        </form>` : `
        <div class="inv prod" data-id="${x.id}">
          <div class="inv-who"><strong>${esc(x.name)}</strong><span>${soldCount(x.name) ? `${soldCount(x.name)} sold` : 'Not sold yet'}</span></div>
          <div class="inv-amt">${naira(x.price)}</div>
          <div class="group prod-acts"><button class="linkish" data-edit>Edit</button><button class="linkish danger" data-del>Delete</button></div>
        </div>`).join('') : '<div class="empty"><h2>No products yet</h2><p>Add your first one above. It’ll show as a one-tap button when you create invoices.</p></div>'}
      </div>`;
    const $ = (id) => document.getElementById(id);
    $('addProd').onsubmit = (e) => {
      e.preventDefault();
      const name = $('pname').value.trim(); const price = Number(String($('pprice').value).replace(/[^\d.]/g, ''));
      $('pname').classList.toggle('err', !name); $('pprice').classList.toggle('err', !price);
      if (!name || !price) { (name ? $('pprice') : $('pname')).focus(); return; }
      products.unshift({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name, price });
      save(); toast(`${name} saved`); renderProducts(); document.getElementById('pname').focus();
    };
    app.querySelector('.prodlist').addEventListener('click', (e) => {
      const row = e.target.closest('[data-id]'); if (!row) return;
      const id = row.dataset.id;
      if (e.target.hasAttribute('data-edit')) renderProducts(id);
      if (e.target.hasAttribute('data-cancel')) renderProducts();
      if (e.target.hasAttribute('data-del')) {
        if (e.target.dataset.armed) { products = products.filter((x) => x.id !== id); save(); toast('Product deleted'); renderProducts(); }
        else { e.target.dataset.armed = '1'; e.target.textContent = 'Tap again to delete'; }
      }
    });
    const ed = app.querySelector('form.editing');
    if (ed) {
      ed.n.focus();
      ed.onsubmit = (e) => {
        e.preventDefault();
        const x = products.find((p) => p.id === ed.dataset.id);
        const name = ed.n.value.trim(); const price = Number(String(ed.p.value).replace(/[^\d.]/g, ''));
        if (!name || !price) { toast('Add a name and a price'); return; }
        x.name = name; x.price = price; save(); toast('Product updated'); renderProducts();
      };
    }
  }

  // ---------- Insights ----------
  function renderInsights() {
    shopNav();
    const pays = invoices.flatMap((i) => paymentsOf(i).map((p) => ({ ...p, inv: i }))).filter((p) => p.date);
    const t = today();
    const paidInvs = invoices.filter((i) => i.status === 'paid' && i.paidOn && i.created);
    const avgDays = paidInvs.length ? paidInvs.reduce((s, i) => s + Math.max(0, daysBetween(i.created, i.paidOn)), 0) / paidInvs.length : null;
    const custs = customersList();
    const repeat = custs.filter((c) => c.invoices.length > 1).length;

    // Last 8 weeks, oldest first
    const weeks = Array.from({ length: 8 }, (_, n) => {
      const i = 7 - n; const end = addDays(t, -i * 7); const start = addDays(end, -6);
      const inWeek = pays.filter((p) => p.date >= start && p.date <= end);
      return { start, end, sum: inWeek.reduce((s, p) => s + p.amount, 0), count: inWeek.length };
    });
    const sellers = new Map();
    invoices.forEach((i) => (i.items || []).forEach((it) => {
      const k = String(it.desc).trim(); if (!k) return;
      const v = sellers.get(k) || { name: k, qty: 0, amount: 0 };
      v.qty += Number(it.qty) || 0; v.amount += (Number(it.qty) || 0) * (Number(it.price) || 0); sellers.set(k, v);
    }));
    const best = [...sellers.values()].sort((a, b) => b.qty - a.qty || b.amount - a.amount).slice(0, 5);
    const top = custs.filter((c) => c.spent > 0).slice(0, 5);

    app.innerHTML = `
      <div class="page-head"><div><h1>Insights</h1><p>How your shop is doing, from your own invoices.</p></div></div>
      ${invoices.length ? `
      <section class="panel revenue lift-me" id="revenue" aria-label="Revenue"></section>
      <section class="panel chartpanel">
        <h2 class="panel-title">Money collected each week</h2>
        ${weekChart(weeks)}
      </section>
      <div class="two">
        <section class="panel">
          <h2 class="panel-title">Top customers</h2>
          ${top.length ? hbars(top.map((c) => ({ label: c.name, value: c.spent, text: naira(c.spent), href: `#/customer/${encodeURIComponent(c.key)}` }))) : '<p class="small-muted">No payments yet.</p>'}
        </section>
        <section class="panel">
          <h2 class="panel-title">Best sellers</h2>
          ${best.length ? hbars(best.map((b) => ({ label: b.name, value: b.qty, text: `${b.qty} sold` }))) : '<p class="small-muted">No items yet.</p>'}
        </section>
      </div>
      <section class="ledger ledger3" style="margin-top:22px" aria-label="Habits">
        ${(() => { const bm = bestMonth(invoices); return bm ? `<div><p>Best month</p><strong>${esc(bm.label)}</strong><p class="small">${bm.invoicedOnly ? `${naira(bm.sum)} invoiced` : `${naira(bm.sum)} collected from ${bm.count} payment${bm.count === 1 ? '' : 's'}`}</p></div>` : ''; })()}
        <div><p>Average time to get paid</p><strong>${avgDays === null ? '–' : `${avgDays.toFixed(1)} days`}</strong><p class="small">from invoice to full payment</p></div>
        <div><p>Repeat customers</p><strong>${custs.length ? Math.round((repeat / custs.length) * 100) : 0}%</strong><p class="small">${repeat} of ${custs.length} came back</p></div>
      </section>` : `
      <div class="list lift-me"><div class="empty"><h2>Nothing to show yet</h2><p>Send a few invoices and your revenue, top customers and best sellers will show up here.</p><a class="btn btn-primary" href="#/new">New invoice</a></div></div>`}`;
    if (invoices.length) { renderRevenue(pays); wireChart(); }
  }

  // ---------- Revenue calculator (money actually collected, by period) ----------
  let revPeriod = 'month';
  let revFrom = '', revTo = '';
  function periodRange(key, t) {
    const d = new Date(t + 'T12:00:00');
    const iso = (x) => x.toISOString().slice(0, 10);
    const monthStart = (y, m) => iso(new Date(Date.UTC(y, m, 1, 12)));
    const monthEnd = (y, m) => iso(new Date(Date.UTC(y, m + 1, 0, 12)));
    const y = d.getFullYear(), m = d.getMonth();
    switch (key) {
      case 'today': return { from: t, to: t, prev: { from: addDays(t, -1), to: addDays(t, -1) }, label: 'Today', vs: 'yesterday' };
      case 'week': {
        const start = addDays(t, -((d.getDay() + 6) % 7));
        return { from: start, to: t, prev: { from: addDays(start, -7), to: addDays(start, -1) }, label: 'This week', vs: 'last week' };
      }
      case 'month': return { from: monthStart(y, m), to: t, prev: { from: monthStart(y, m - 1), to: monthEnd(y, m - 1) }, label: 'This month', vs: 'last month' };
      case 'lastmonth': return { from: monthStart(y, m - 1), to: monthEnd(y, m - 1), prev: { from: monthStart(y, m - 2), to: monthEnd(y, m - 2) }, label: 'Last month', vs: 'the month before' };
      case 'year': return { from: `${y}-01-01`, to: t, prev: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }, label: 'This year', vs: 'last year' };
      case 'custom': {
        const from = revFrom || addDays(t, -29), to = revTo || t;
        const len = Math.max(0, daysBetween(from, to));
        return { from, to, prev: { from: addDays(from, -(len + 1)), to: addDays(from, -1) }, label: `${fmtDate(from)} – ${fmtDate(to)}`, vs: 'the same number of days before' };
      }
      default: return { from: '0000-01-01', to: '9999-12-31', prev: null, label: 'All time', vs: '' };
    }
  }
  function renderRevenue(pays) {
    const box = document.getElementById('revenue'); if (!box) return;
    const t = today();
    const r = periodRange(revPeriod, t);
    const inRange = (date, a, b) => date && date >= a && date <= b;
    const got = pays.filter((p) => inRange(p.date, r.from, r.to));
    const revenue = got.reduce((s, p) => s + p.amount, 0);
    const prevRev = r.prev ? pays.filter((p) => inRange(p.date, r.prev.from, r.prev.to)).reduce((s, p) => s + p.amount, 0) : null;
    const invoiced = invoices.filter((i) => inRange(i.created, r.from, r.to)).reduce((s, i) => s + total(i), 0);
    const writtenOff = invoices.filter((i) => i.status === 'writtenoff' && inRange(i.writtenOffOn, r.from, r.to)).reduce((s, i) => s + (Number(i.writtenOffAmount) || 0), 0);
    const owedNow = invoices.filter(isOpen).reduce((s, i) => s + balance(i), 0);
    let change = '';
    if (prevRev !== null) {
      if (prevRev === 0 && revenue === 0) change = `<span class="rev-change flat">No change from ${r.vs}</span>`;
      else if (prevRev === 0) change = `<span class="rev-change up">▲ Up from ${naira(0)} ${r.vs}</span>`;
      else {
        const pct = Math.round(((revenue - prevRev) / prevRev) * 100);
        change = `<span class="rev-change ${pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'}">${pct > 0 ? '▲' : pct < 0 ? '▼' : '•'} ${Math.abs(pct)}% vs ${r.vs} (${naira(prevRev)})</span>`;
      }
    }
    const periods = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['lastmonth', 'Last month'], ['year', 'This year'], ['all', 'All time'], ['custom', 'Pick dates']];
    box.innerHTML = `
      <h2 class="panel-title">Revenue</h2>
      <div class="rev-periods" role="group" aria-label="Choose a period">${periods.map(([k, l]) => `<button class="chip" data-p="${k}" aria-pressed="${revPeriod === k}">${l}</button>`).join('')}</div>
      ${revPeriod === 'custom' ? `<div class="rev-custom">
        <div class="field"><label for="revFrom">From</label><input class="input" type="date" id="revFrom" value="${esc(r.from)}" max="${t}"></div>
        <div class="field"><label for="revTo">To</label><input class="input" type="date" id="revTo" value="${esc(r.to)}" max="${t}"></div>
      </div>` : ''}
      <div class="rev-head">
        <p>Money collected · ${esc(r.label)}</p>
        <strong class="rev-big">${naira(revenue)}</strong>
        ${change}
      </div>
      <div class="rev-grid">
        <div><p>Payments</p><strong>${got.length}</strong></div>
        <div><p>Average payment</p><strong>${got.length ? naira(revenue / got.length) : '–'}</strong></div>
        <div><p>Invoiced</p><strong>${naira(invoiced)}</strong></div>
        <div><p>Written off</p><strong style="color:${writtenOff ? 'var(--stamp)' : 'inherit'}">${naira(writtenOff)}</strong></div>
      </div>
      <p class="rev-note">Revenue counts money actually received, including part payments, on the day it came in. Still owed to you right now: <strong>${naira(owedNow)}</strong>.</p>`;
    box.querySelectorAll('[data-p]').forEach((c) => { c.onclick = () => { revPeriod = c.dataset.p; renderRevenue(pays); }; });
    const f = document.getElementById('revFrom'), to = document.getElementById('revTo');
    if (f) {
      const upd = () => {
        revFrom = f.value; revTo = to.value;
        if (revFrom && revTo && revFrom > revTo) [revFrom, revTo] = [revTo, revFrom];
        renderRevenue(pays);
      };
      f.onchange = upd; to.onchange = upd;
    }
  }

  // Single-series weekly bar chart (SVG). One hue, rounded data-ends, hover tooltip, table for screen readers.
  function weekChart(weeks) {
    // Draw at the real on-screen width so text stays its true size.
    const W = Math.max(300, Math.min(1080, (app.clientWidth || 640) - 48)), H = 240, padL = 8, padR = 8, padT = 28, padB = 30;
    const max = Math.max(...weeks.map((w) => w.sum), 1);
    const nice = (() => { const step = 10 ** Math.floor(Math.log10(max)) / 5; return Math.ceil(max / step) * step; })();
    const cw = (W - padL - padR) / weeks.length, bw = Math.min(44, cw * 0.56);
    const y = (v) => padT + (H - padT - padB) * (1 - v / nice);
    const base = y(0);
    const bars = weeks.map((w, i) => {
      const x = padL + cw * i + (cw - bw) / 2; const top = y(w.sum); const h = base - top; const r = Math.min(4, h);
      const path = h > 0 ? `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z` : '';
      const label = new Date(w.start + 'T12:00:00').toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
      const isMax = w.sum === max && w.sum > 0;
      return `<g class="wk" data-i="${i}" tabindex="0" role="img" aria-label="Week of ${label}: ${naira(w.sum)}">
        <rect class="hit" x="${padL + cw * i}" y="${padT - 20}" width="${cw}" height="${H - padT + 20}" fill="transparent"/>
        ${path ? `<path class="bar${i === weeks.length - 1 ? ' now' : ''}" d="${path}"/>` : `<line x1="${x}" x2="${x + bw}" y1="${base}" y2="${base}" class="zero"/>`}
        ${isMax ? `<text class="vlabel" x="${x + bw / 2}" y="${top - 8}" text-anchor="middle">${esc(compact(w.sum))}</text>` : ''}
        <text class="xlabel" x="${x + bw / 2}" y="${H - 8}" text-anchor="middle">${i === weeks.length - 1 ? 'This week' : esc(label)}</text>
      </g>`;
    }).join('');
    const grid = [0.5, 1].map((f) => `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y(nice * f)}" y2="${y(nice * f)}"/>`).join('');
    window.__weeks = weeks;
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-label="Money collected per week, last 8 weeks">${grid}<line class="axis" x1="${padL}" x2="${W - padR}" y1="${base}" y2="${base}"/>${bars}</svg><div class="tip" id="tip" hidden></div></div>
      <table class="sr"><caption>Money collected per week</caption><tr><th>Week starting</th><th>Collected</th><th>Payments</th></tr>${weeks.map((w) => `<tr><td>${esc(fmtDate(w.start))}</td><td>${naira(w.sum)}</td><td>${w.count}</td></tr>`).join('')}</table>`;
  }
  function compact(v) {
    const sym = BM.symbol(cur()).trim();
    if (v >= 1e6) return sym + (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'm';
    if (v >= 1e3) return sym + Math.round(v / 1e3) + 'k';
    return sym + Math.round(v);
  }
  function wireChart() {
    const chart = app.querySelector('.chart'); if (!chart) return;
    const tip = document.getElementById('tip');
    const show = (g) => {
      const w = window.__weeks[g.dataset.i];
      tip.innerHTML = `<strong>${naira(w.sum)}</strong><span>${esc(fmtDate(w.start))} – ${esc(fmtDate(w.end))}</span><span>${w.count} payment${w.count === 1 ? '' : 's'}</span>`;
      tip.hidden = false;
      const cb = chart.getBoundingClientRect(), gb = g.querySelector('.hit').getBoundingClientRect();
      const left = Math.min(Math.max(gb.left - cb.left + gb.width / 2, 70), cb.width - 70);
      tip.style.left = left + 'px';
      chart.querySelectorAll('.wk').forEach((x) => x.classList.toggle('dim', x !== g));
    };
    const hide = () => { tip.hidden = true; chart.querySelectorAll('.wk').forEach((x) => x.classList.remove('dim')); };
    chart.querySelectorAll('.wk').forEach((g) => {
      g.addEventListener('mouseenter', () => show(g)); g.addEventListener('focus', () => show(g));
      g.addEventListener('click', () => show(g));
    });
    chart.addEventListener('mouseleave', hide);
    chart.querySelectorAll('.wk').forEach((g) => g.addEventListener('blur', hide));
  }
  function hbars(rows) {
    const max = Math.max(...rows.map((r) => r.value), 1);
    return `<ol class="hbars">${rows.map((r) => `<li>
      ${r.href ? `<a href="${r.href}">${esc(r.label)}</a>` : `<span>${esc(r.label)}</span>`}
      <span class="hb-track" aria-hidden="true"><span class="hb-fill" style="width:${Math.max(3, (r.value / max) * 100)}%"></span></span>
      <strong>${esc(r.text)}</strong></li>`).join('')}</ol>`;
  }

  route();
})();
