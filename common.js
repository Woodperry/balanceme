/* BalanceMe — shared helpers used by the seller app (index.html) and the customer page (pay.html). */
const BM = (() => {
  // ---- Countries & currencies ----
  // [ISO code, name, dialling code, default currency]
  const COUNTRIES = [
    ['NG', 'Nigeria', '234', 'NGN'], ['GH', 'Ghana', '233', 'GHS'], ['KE', 'Kenya', '254', 'KES'], ['ZA', 'South Africa', '27', 'ZAR'],
    ['UG', 'Uganda', '256', 'UGX'], ['TZ', 'Tanzania', '255', 'TZS'], ['RW', 'Rwanda', '250', 'RWF'], ['CM', 'Cameroon', '237', 'XAF'],
    ['CI', 'Côte d’Ivoire', '225', 'XOF'], ['SN', 'Senegal', '221', 'XOF'], ['BJ', 'Benin', '229', 'XOF'], ['TG', 'Togo', '228', 'XOF'],
    ['SL', 'Sierra Leone', '232', 'SLE'], ['LR', 'Liberia', '231', 'LRD'], ['GM', 'Gambia', '220', 'GMD'], ['EG', 'Egypt', '20', 'EGP'],
    ['ET', 'Ethiopia', '251', 'ETB'], ['ZM', 'Zambia', '260', 'ZMW'], ['ZW', 'Zimbabwe', '263', 'USD'], ['MA', 'Morocco', '212', 'MAD'],
    ['US', 'United States', '1', 'USD'], ['CA', 'Canada', '1', 'CAD'], ['GB', 'United Kingdom', '44', 'GBP'], ['IE', 'Ireland', '353', 'EUR'],
    ['DE', 'Germany', '49', 'EUR'], ['FR', 'France', '33', 'EUR'], ['NL', 'Netherlands', '31', 'EUR'], ['IT', 'Italy', '39', 'EUR'],
    ['ES', 'Spain', '34', 'EUR'], ['AE', 'United Arab Emirates', '971', 'AED'], ['SA', 'Saudi Arabia', '966', 'SAR'], ['IN', 'India', '91', 'INR'],
    ['PK', 'Pakistan', '92', 'PKR'], ['PH', 'Philippines', '63', 'PHP'], ['BR', 'Brazil', '55', 'BRL'], ['AU', 'Australia', '61', 'AUD'],
  ];
  const CURRENCIES = {
    NGN: ['₦', 0], GHS: ['GH₵', 2], KES: ['KSh', 0], ZAR: ['R', 2], UGX: ['USh', 0], TZS: ['TSh', 0], RWF: ['FRw', 0],
    XAF: ['FCFA ', 0], XOF: ['CFA ', 0], SLE: ['Le', 2], LRD: ['L$', 2], GMD: ['D', 2], EGP: ['E£', 2], ETB: ['Br', 2],
    ZMW: ['K', 2], MAD: ['MAD ', 2], USD: ['$', 2], CAD: ['C$', 2], GBP: ['£', 2], EUR: ['€', 2], AED: ['AED ', 2],
    SAR: ['SAR ', 2], INR: ['₹', 2], PKR: ['Rs', 0], PHP: ['₱', 2], BRL: ['R$', 2], AUD: ['A$', 2],
  };
  const flag = (iso) => String.fromCodePoint(...[...iso].map((c) => 127397 + c.charCodeAt(0)));
  const country = (iso) => COUNTRIES.find((c) => c[0] === iso) || COUNTRIES[0];
  const symbol = (cur) => (CURRENCIES[cur] || CURRENCIES.NGN)[0];
  function money(n, cur = 'NGN') {
    const [sym, dec] = CURRENCIES[cur] || CURRENCIES.NGN;
    const v = Number(n) || 0;
    return sym + v.toLocaleString('en', { minimumFractionDigits: dec && v % 1 ? 2 : 0, maximumFractionDigits: dec });
  }
  const naira = (n) => money(n, 'NGN');

  // ---- Nigerian account numbers (NUBAN) → which banks could they belong to? ----
  // The 10th digit is a check digit calculated from the bank's code, so we can rule banks in or out without any API.
  const NG_BANKS = [
    ['Access Bank', '044'], ['Access Bank (Diamond)', '063'], ['Citibank', '023'], ['Ecobank', '050'], ['Fidelity Bank', '070'],
    ['First Bank', '011'], ['FCMB', '214'], ['Globus Bank', '103'], ['GTBank', '058'], ['Heritage Bank', '030'],
    ['Jaiz Bank', '301'], ['Keystone Bank', '082'], ['Lotus Bank', '303'], ['Optimus Bank', '107'], ['Parallex Bank', '104'],
    ['Polaris Bank', '076'], ['PremiumTrust Bank', '105'], ['Providus Bank', '101'], ['Signature Bank', '106'],
    ['Stanbic IBTC', '221'], ['Standard Chartered', '068'], ['Sterling Bank', '232'], ['SunTrust Bank', '100'],
    ['Taj Bank', '302'], ['Titan Trust Bank', '102'], ['UBA', '033'], ['Union Bank', '032'], ['Unity Bank', '215'],
    ['Wema Bank', '035'], ['Zenith Bank', '057'],
    ['Opay', '100004'], ['PalmPay', '100033'], ['Moniepoint MFB', '090405'], ['Kuda', '090267'], ['Paga', '100002'],
    ['VFD MFB', '090110'], ['FairMoney MFB', '090551'], ['Carbon', '100026'], ['Rubies MFB', '090175'], ['Sparkle MFB', '090325'],
  ];
  const PHONE_BANKS = ['Opay', 'PalmPay', 'Moniepoint MFB', 'Kuda'];
  function nubanValid(code, acct) {
    const digits = (code.padStart(6, '0') + acct.slice(0, 9)).split('').map(Number);
    const w = [3, 7, 3];
    const sum = digits.reduce((s, d, i) => s + d * w[i % 3], 0);
    return (10 - (sum % 10)) % 10 === Number(acct[9]);
  }
  function guessBanks(acct) {
    const a = String(acct || '').replace(/\D/g, '');
    if (a.length !== 10) return [];
    const hits = NG_BANKS.filter(([, code]) => nubanValid(code, a)).map(([name]) => name);
    // Fintech accounts are often the owner's phone number (minus the 0), e.g. 803 456 7812.
    const looksLikePhone = /^[789][01]\d{8}$/.test(a);
    const phone = looksLikePhone ? PHONE_BANKS.filter((b) => !hits.includes(b)) : [];
    const order = (n) => (PHONE_BANKS.includes(n) && looksLikePhone ? 0 : 1);
    return [...new Set([...hits, ...phone])].sort((x, y) => order(x) - order(y));
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  // ---- Invoice maths ----
  const subtotal = (inv) => (inv.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  const total = (inv) => subtotal(inv) + (Number(inv.delivery) || 0);
  // Part payments: inv.payments = [{ amount, date }]. Older invoices marked paid count as fully paid.
  const paidSum = (inv) => {
    if (Array.isArray(inv.payments) && inv.payments.length) return inv.payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    return inv.status === 'paid' ? total(inv) : 0;
  };
  const balance = (inv) => Math.max(0, Math.round((total(inv) - paidSum(inv)) * 100) / 100);
  // "Open" = still expecting money. Written-off invoices are closed but unpaid.
  const isOpen = (inv) => inv.status !== 'paid' && inv.status !== 'writtenoff';
  const isPart = (inv) => isOpen(inv) && paidSum(inv) > 0;

  // ---- Dates ----
  const today = () => new Date().toISOString().slice(0, 10);
  const addDays = (iso, d) => { const t = new Date(iso + 'T12:00:00'); t.setDate(t.getDate() + d); return t.toISOString().slice(0, 10); };
  const fmtDate = (iso) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  const isOverdue = (inv) => isOpen(inv) && balance(inv) > 0 && inv.due && daysBetween(inv.due, today()) > 0;

  // ---- Phone numbers → WhatsApp links ----
  // dial = country calling code (e.g. "234"). Handles "0803…", "803…", "+234 803…" and "234803…".
  function waNumber(raw, dial = '') {
    const s = String(raw || '').trim();
    let d = s.replace(/\D/g, '');
    if (!d) return '';
    if (s.startsWith('+')) return d;
    if (d.startsWith('00')) return d.slice(2);
    dial = String(dial || '').replace(/\D/g, '');
    if (dial) return d.startsWith(dial) && d.length >= dial.length + 8 ? d : dial + d.replace(/^0+/, '');
    if (d.startsWith('0') && d.length === 11) d = '234' + d.slice(1);
    return d;
  }
  // Phones: wa.me opens the WhatsApp app. Computers: go straight to WhatsApp Web,
  // because wa.me's hand-off to the desktop app often leaves a blank tab.
  const isComputer = () => {
    try { return !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && matchMedia('(pointer: fine)').matches; } catch { return false; }
  };
  const waLink = (num, text, dial = '') => {
    const n = waNumber(num, dial);
    const t = encodeURIComponent(text);
    if (isComputer()) return `https://web.whatsapp.com/send?${n ? `phone=${n}&` : ''}text=${t}`;
    return (n ? `https://wa.me/${n}` : 'https://wa.me/') + '?text=' + t;
  };

  // ---- Links: the whole invoice lives in the URL hash, so no server or database is needed ----
  function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(str) {
    let s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  }
  // Short keys keep the links compact.
  function pack(inv) {
    const b = inv.biz || {};
    return {
      v: 1, i: inv.number, c: inv.customer, cp: waNumber(inv.customerPhone, inv.customerDial),
      it: (inv.items || []).map((x) => [x.desc, Number(x.qty) || 0, Number(x.price) || 0]),
      d: Number(inv.delivery) || 0, n: inv.note || '', cr: inv.created, du: inv.due,
      s: inv.status === 'paid' ? 1 : 0, pd: inv.paidOn || '', pp: inv.status === 'paid' ? 0 : paidSum(inv),
      b: [b.name, b.ig, waNumber(b.wa, b.waDial), b.bank, b.acct, b.acctName, b.payLink || '', b.currency || 'NGN'],
    };
  }
  function unpack(p) {
    const [name, ig, wa, bank, acct, acctName, payLink, currency] = p.b || [];
    return {
      number: p.i, customer: p.c, customerPhone: p.cp,
      items: (p.it || []).map(([desc, qty, price]) => ({ desc, qty, price })),
      delivery: p.d, note: p.n, created: p.cr, due: p.du,
      status: p.s ? 'paid' : 'pending', paidOn: p.pd, payments: p.pp ? [{ amount: p.pp, date: '' }] : [],
      biz: { name, ig, wa, waDial: '', bank, acct, acctName, payLink, currency: currency || 'NGN' },
    };
  }
  // ---- Short payment links (v3): compact delimited text, compressed when that's shorter ----
  // Old links (base64 JSON) still open. "z…" = deflate-compressed, "r…" = plain.
  const FS = '\x1d', RS = '\x1e', US = '\x1f';
  const clean = (v) => String(v ?? '').replace(/[\x1d\x1e\x1f]/g, ' ');
  const num = (v) => (Number(v) ? String(Number(v)) : '');
  const shortDate = (iso) => (iso ? iso.slice(2).replace(/-/g, '') : '');
  const longDate = (s) => (s && s.length === 6 ? `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}` : '');
  function packShort(inv) {
    const b = inv.biz || {};
    const items = (inv.items || []).map((x) => [clean(x.desc), num(x.qty), num(x.price)].join(US)).join(RS);
    const paid = inv.status === 'paid';
    return ['3', clean(inv.number), clean(inv.customer), items, num(inv.delivery), clean(inv.note), shortDate(inv.due),
      paid ? '1' : inv.status === 'writtenoff' ? '2' : '', shortDate(inv.paidOn), paid ? '' : num(paidSum(inv)),
      clean(b.name), clean(b.ig), waNumber(b.wa, b.waDial), clean(b.bank), clean(b.acct), clean(b.acctName), clean(b.payLink),
      (b.currency && b.currency !== 'NGN') ? b.currency : ''].join(FS);
  }
  function unpackShort(txt) {
    const f = txt.split(FS);
    const [, number, customer, items, delivery, note, due, s, paidOn, pp, name, ig, wa, bank, acct, acctName, payLink, currency] = f;
    return {
      number, customer, customerPhone: '',
      items: (items ? items.split(RS) : []).map((r) => { const [desc, qty, price] = r.split(US); return { desc, qty: Number(qty) || 0, price: Number(price) || 0 }; }),
      delivery: Number(delivery) || 0, note: note || '', due: longDate(due), status: s === '1' ? 'paid' : s === '2' ? 'writtenoff' : 'pending', paidOn: longDate(paidOn),
      payments: Number(pp) ? [{ amount: Number(pp), date: '' }] : [],
      biz: { name, ig, wa, waDial: '', bank, acct, acctName, payLink, currency: currency || 'NGN' },
    };
  }
  const b64url = (u8) => { let b = ''; u8.forEach((x) => { b += String.fromCharCode(x); }); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64url = (s) => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
  const streamBytes = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  async function encodeLink(inv) {
    const raw = new TextEncoder().encode(packShort(inv));
    let out = 'r' + b64url(raw);
    if (typeof CompressionStream !== 'undefined') {
      try { const z = 'z' + b64url(await streamBytes(raw, new CompressionStream('deflate-raw'))); if (z.length < out.length) out = z; } catch { /* keep plain */ }
    }
    return out;
  }
  async function decodeLink(h) {
    if (h[0] === 'z') return unpackShort(new TextDecoder().decode(await streamBytes(unb64url(h.slice(1)), new DecompressionStream('deflate-raw'))));
    if (h[0] === 'r') return unpackShort(new TextDecoder().decode(unb64url(h.slice(1))));
    return unpack(decode(h)); // older links
  }
  const payUrl = async (inv) => new URL('p/', location.href).href.split('#')[0] + '#' + await encodeLink(inv);

  // ---- Storage (per browser) ----
  const store = {
    get(key, fallback) { try { const v = localStorage.getItem('bm_' + key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
    set(key, val) { try { localStorage.setItem('bm_' + key, JSON.stringify(val)); } catch { /* storage full or blocked */ } },
    del(key) { try { localStorage.removeItem('bm_' + key); } catch { /* ignore */ } },
  };

  // ---- Clipboard ----
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove(); return ok;
    }
  }

  // ---- Toast ----
  let toastTimer;
  function toast(msg) {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ---- The paper slip (HTML) ----
  function slipHTML(inv, opts = {}) {
    const b = inv.biz || {};
    const m = (n) => money(n, b.currency || 'NGN');
    const items = (inv.items || []).filter((x) => x.desc || x.price);
    const rows = items.length ? items.map((x) => `
      <div class="slip-row"><span>${esc(x.desc || 'Item')}${Number(x.qty) > 1 ? ` <em>× ${Number(x.qty)}</em>` : ''}</span><span>${m((Number(x.qty) || 0) * (Number(x.price) || 0))}</span></div>`).join('')
      : '<div class="slip-row slip-empty"><span>Add an item to see it here</span><span></span></div>';
    const paid = inv.status === 'paid';
    const off = inv.status === 'writtenoff';
    const part = !paid && paidSum(inv) > 0;
    return `
    <article class="slip${paid ? ' is-paid' : ''}${off ? ' is-off' : ''}${opts.stampAnim ? ' stamp-in' : ''}" aria-label="Invoice ${esc(inv.number)}">
      <header class="slip-head">
        <div class="slip-who">
          ${b.logo ? `<img class="slip-logo" src="${esc(b.logo)}" alt="">` : ''}
          <div><p class="slip-biz">${esc(b.name || 'Your shop')}</p>
          ${b.ig ? `<p class="slip-ig">@${esc(String(b.ig).replace(/^@/, ''))}</p>` : ''}</div>
        </div>
        <div class="slip-no"><span>${paid ? 'Receipt' : 'Invoice'}</span><strong>${esc(inv.number || '')}</strong></div>
      </header>
      <div class="slip-meta">
        <div><span>For</span><strong>${esc(inv.customer || 'Customer name')}</strong></div>
        <div><span>${paid ? 'Paid on' : 'Due'}</span><strong>${esc(fmtDate(paid ? inv.paidOn : inv.due))}</strong></div>
      </div>
      <div class="slip-items">${rows}
        ${Number(inv.delivery) ? `<div class="slip-row slip-sub"><span>Delivery</span><span>${m(inv.delivery)}</span></div>` : ''}
      </div>
      ${part ? `<div class="slip-row slip-sub slip-pp"><span>Total</span><span>${m(total(inv))}</span></div>
      <div class="slip-row slip-sub slip-pp"><span>Paid so far</span><span>− ${m(paidSum(inv))}</span></div>` : ''}
      <div class="slip-total"><span>${paid ? 'Paid' : off ? 'Not collected' : part ? 'Balance to pay' : 'Total to pay'}</span><strong>${m(paid ? total(inv) : balance(inv))}</strong></div>
      ${!paid && !off && (b.bank || b.acct) ? `
      <div class="slip-bank">
        <span>Transfer to</span>
        <strong>${esc(b.acct || '')}</strong>
        <em>${esc(b.bank || '')}${b.acctName ? ' — ' + esc(b.acctName) : ''}</em>
      </div>` : ''}
      ${inv.note ? `<p class="slip-note">${esc(inv.note)}</p>` : ''}
      <div class="stamp" aria-hidden="${paid ? 'false' : 'true'}"><span>Paid</span><small>${esc(fmtDate(inv.paidOn))}</small></div>
      ${off ? `<div class="stamp stamp-off"><span>Written off</span><small>${esc(fmtDate(inv.writtenOffOn || ''))}</small></div>` : ''}
    </article>`;
  }

  // ---- The paper slip (image for WhatsApp status / Instagram story) ----
  async function slipImage(inv) {
    try { await document.fonts.ready; } catch { /* ignore */ }
    const W = 1080, H = 1350, b = inv.biz || {}, paid = inv.status === 'paid';
    const m = (n) => money(n, b.currency || 'NGN');
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    const UI = '"Schibsted Grotesk", Arial, sans-serif', MONO = '"Courier Prime", "Courier New", monospace';
    x.fillStyle = '#E6EAF2'; x.fillRect(0, 0, W, H);

    const items = (inv.items || []).filter((i) => i.desc || i.price).slice(0, 7);
    const left = 110, right = W - 110;
    const slipH = 446 + items.length * 62 + (Number(inv.delivery) ? 62 : 0) + 80 + (!paid && b.acct ? 200 : 0) + 96 + (!paid && paidSum(inv) > 0 ? 90 : 0);
    const top = Math.max(80, Math.round((H - 90 - slipH) / 2));
    const bottom = Math.min(top + slipH, H - 110);

    // paper with torn zig-zag bottom
    x.save();
    x.shadowColor = 'rgba(24,33,63,.18)'; x.shadowBlur = 40; x.shadowOffsetY = 18;
    x.fillStyle = '#FFFFFF';
    x.beginPath(); x.moveTo(left, top); x.lineTo(right, top); x.lineTo(right, bottom);
    const teeth = 22, tw = (right - left) / teeth;
    for (let i = teeth; i > 0; i--) { x.lineTo(left + (i - 0.5) * tw, bottom + 18); x.lineTo(left + (i - 1) * tw, bottom); }
    x.closePath(); x.fill(); x.restore();

    const P = left + 64, R = right - 64; let y = top + 96;
    x.fillStyle = '#18213F'; x.textBaseline = 'alphabetic';
    let nameX = P;
    if (b.logo) {
      try {
        const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = b.logo; });
        x.save(); x.beginPath(); x.arc(P + 40, y - 18, 40, 0, Math.PI * 2); x.clip(); x.drawImage(img, P, y - 58, 80, 80); x.restore();
        nameX = P + 100;
      } catch { /* skip logo */ }
    }
    x.fillStyle = '#18213F'; x.font = `800 52px ${UI}`; x.fillText(clip(x, b.name || 'Your shop', 520 - (nameX - P)), nameX, y);
    x.textAlign = 'right'; x.font = `600 26px ${UI}`; x.fillStyle = '#5A6282';
    x.fillText(paid ? 'Receipt' : 'Invoice', R, y - 34);
    x.font = `700 34px ${MONO}`; x.fillStyle = '#18213F'; x.fillText(inv.number || '', R, y + 4);
    x.textAlign = 'left';
    if (b.ig) { x.font = `500 28px ${UI}`; x.fillStyle = '#5A6282'; x.fillText('@' + String(b.ig).replace(/^@/, ''), nameX, y + 44); }

    y += 120; dash(x, P, R, y); y += 70;
    x.font = `500 26px ${UI}`; x.fillStyle = '#5A6282';
    x.fillText('For', P, y); x.fillText(paid ? 'Paid on' : 'Due', P + 520, y);
    y += 44; x.font = `700 34px ${UI}`; x.fillStyle = '#18213F';
    x.fillText(clip(x, inv.customer || '', 480), P, y); x.fillText(fmtDate(paid ? inv.paidOn : inv.due), P + 520, y);
    y += 50; dash(x, P, R, y); y += 66;

    x.font = `400 32px ${MONO}`;
    items.forEach((it) => {
      const q = Number(it.qty) || 0;
      x.fillStyle = '#18213F'; x.textAlign = 'left';
      x.fillText(clip(x, (it.desc || 'Item') + (q > 1 ? ` x${q}` : ''), 560), P, y);
      x.textAlign = 'right'; x.fillText(m(q * (Number(it.price) || 0)), R, y); y += 62;
    });
    if (Number(inv.delivery)) { x.textAlign = 'left'; x.fillStyle = '#5A6282'; x.fillText('Delivery', P, y); x.textAlign = 'right'; x.fillText(m(inv.delivery), R, y); y += 62; }
    x.textAlign = 'left'; y -= 10; dash(x, P, R, y); y += 90;

    const part = !paid && paidSum(inv) > 0;
    if (part) {
      y -= 30; x.font = `400 28px ${MONO}`; x.fillStyle = '#5A6282';
      x.fillText('Total', P, y); x.textAlign = 'right'; x.fillText(m(total(inv)), R, y); x.textAlign = 'left'; y += 46;
      x.fillText('Paid so far', P, y); x.textAlign = 'right'; x.fillText('- ' + m(paidSum(inv)), R, y); x.textAlign = 'left'; y += 74;
    }
    x.font = `600 30px ${UI}`; x.fillStyle = '#5A6282'; x.fillText(paid ? 'Paid' : part ? 'Balance to pay' : 'Total to pay', P, y);
    x.textAlign = 'right'; x.font = `800 72px ${UI}`; x.fillStyle = '#18213F'; x.fillText(m(paid ? total(inv) : balance(inv)), R, y + 6);
    x.textAlign = 'left';

    if (!paid && b.acct) {
      y += 70; x.fillStyle = '#EEF1FB'; roundRect(x, P - 24, y, R - P + 48, 130, 16); x.fill();
      x.font = `500 24px ${UI}`; x.fillStyle = '#5A6282'; x.fillText('Transfer to', P, y + 40);
      x.font = `700 44px ${MONO}`; x.fillStyle = '#2340D8'; x.fillText(b.acct, P, y + 92);
      x.textAlign = 'right'; x.font = `600 26px ${UI}`; x.fillStyle = '#18213F';
      x.fillText(clip(x, b.bank || '', 360), R, y + 60); x.font = `400 24px ${UI}`; x.fillStyle = '#5A6282';
      x.fillText(clip(x, b.acctName || '', 360), R, y + 94); x.textAlign = 'left';
    }

    if (paid) {
      x.save(); x.translate(W / 2 + 60, top + 470 + items.length * 20); x.rotate(-0.21);
      x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.82; x.strokeStyle = '#C81E3A'; x.fillStyle = '#C81E3A'; x.lineWidth = 9;
      roundRect(x, -190, -88, 380, 176, 18); x.stroke();
      x.lineWidth = 3; roundRect(x, -172, -70, 344, 140, 10); x.stroke();
      x.textAlign = 'center'; x.font = `900 96px ${UI}`; x.fillText('PAID', 0, 22);
      x.font = `700 24px ${MONO}`; x.fillText(fmtDate(inv.paidOn), 0, 58); x.restore();
    }

    x.textAlign = 'center'; x.font = `600 26px ${UI}`; x.fillStyle = '#5A6282';
    x.fillText(paid ? 'Thank you for your patronage' : 'After paying, tap “I’ve sent the money” on your payment link', W / 2, H - 52);
    return cv;

    function dash(c, a, z, yy) { c.save(); c.strokeStyle = '#CDD3E3'; c.lineWidth = 3; c.setLineDash([10, 10]); c.beginPath(); c.moveTo(a, yy); c.lineTo(z, yy); c.stroke(); c.restore(); }
    function roundRect(c, rx, ry, rw, rh, r) { c.beginPath(); c.moveTo(rx + r, ry); c.arcTo(rx + rw, ry, rx + rw, ry + rh, r); c.arcTo(rx + rw, ry + rh, rx, ry + rh, r); c.arcTo(rx, ry + rh, rx, ry, r); c.arcTo(rx, ry, rx + rw, ry, r); c.closePath(); }
    function clip(c, t, max) { t = String(t); if (c.measureText(t).width <= max) return t; while (t.length && c.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
  }

  async function downloadSlip(inv) {
    const cv = await slipImage(inv);
    const name = `${inv.number || 'invoice'}-${inv.status === 'paid' ? 'receipt' : 'invoice'}.png`;
    cv.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
        try { await navigator.share({ files: [file], title: name }); return; } catch { /* fall through to download */ }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  }

  // ---- Shop picture: crop to a square and shrink so it stays small in storage ----
  function shrinkImage(file, size = 256) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file); const im = new Image();
      im.onload = () => {
        const side = Math.min(im.naturalWidth, im.naturalHeight);
        const c = document.createElement('canvas'); c.width = size; c.height = size;
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, size, size);
        g.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.85));
      };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Not an image')); };
      im.src = url;
    });
  }

  // ---- Logo: a rubber "paid" stamp with a tick ----
  const logo = (cls = '') => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="5"/><circle cx="32" cy="32" r="20.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M21.5 33l7 7 14.5-16" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  // ---- PIN encryption: PBKDF2 (SHA-256) → AES-GCM 256, all in the browser ----
  const toB64 = (u8) => { let b = ''; u8.forEach((x) => { b += String.fromCharCode(x); }); return btoa(b); };
  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const newSalt = () => toB64(crypto.getRandomValues(new Uint8Array(16)));
  // PIN → 256 raw key bits (same result as deriving an AES key directly, so older vaults still open).
  async function deriveBits(pin, salt) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: fromB64(salt), iterations: 310000, hash: 'SHA-256' }, base, 256));
  }
  const keyFromBits = (bits) => crypto.subtle.importKey('raw', bits, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  async function deriveKey(pin, salt) { return keyFromBits(await deriveBits(pin, salt)); }

  // ---- Recovery code: a one-time code that also unlocks the PIN-derived key ----
  const RC_ABC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no 0/O, 1/I/L, U to avoid mix-ups
  function newRecoveryCode() {
    let out = '';
    while (out.length < 16) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 240) out += RC_ABC[b % 30]; }
    return out.match(/.{4}/g).join('-');
  }
  const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  async function wrapWithCode(code, keyBits) {
    const salt = newSalt(); const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(normCode(code), salt), keyBits);
    return { salt, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
  }
  async function unwrapWithCode(code, rec) {
    const bits = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(rec.iv) }, await deriveKey(normCode(code), rec.salt), fromB64(rec.ct));
    return keyFromBits(new Uint8Array(bits));
  }

  // ---- Fingerprint / Face ID: a passkey with the WebAuthn "PRF" extension ----
  // The passkey returns a secret only after the phone checks your fingerprint or face.
  // That secret encrypts the PIN-derived key, so biometrics really unlock the data (no key sits in storage).
  async function bioAvailable() {
    try { return !!(window.PublicKeyCredential && window.isSecureContext && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; }
  }
  const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
  async function prfKey(secret) {
    const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode('balanceme-bio'), info: new Uint8Array() }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function bioGetSecret(credId, prfSalt) {
    const cred = await navigator.credentials.get({ publicKey: {
      challenge: rand(32), allowCredentials: [{ type: 'public-key', id: fromB64(credId) }], userVerification: 'required', timeout: 60000,
      extensions: { prf: { eval: { first: fromB64(prfSalt) } } },
    } });
    const out = cred && cred.getClientExtensionResults().prf?.results?.first;
    if (!out) throw new Error('no-prf');
    return new Uint8Array(out);
  }
  async function bioEnroll(name, keyBits) {
    const prfSalt = toB64(rand(32));
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rand(32), rp: { name: 'BalanceMe' }, user: { id: rand(16), name: name || 'BalanceMe shop', displayName: name || 'BalanceMe shop' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000, extensions: { prf: { eval: { first: fromB64(prfSalt) } } },
    } });
    const ext = cred.getClientExtensionResults().prf || {};
    if (ext.enabled === false) throw new Error('no-prf');
    const credId = toB64(new Uint8Array(cred.rawId));
    const secret = ext.results?.first ? new Uint8Array(ext.results.first) : await bioGetSecret(credId, prfSalt);
    const iv = rand(12);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await prfKey(secret), keyBits);
    return { credId, prfSalt, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
  }
  async function bioUnlock(bio) {
    const secret = await bioGetSecret(bio.credId, bio.prfSalt);
    const bits = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(bio.iv) }, await prfKey(secret), fromB64(bio.ct));
    return keyFromBits(new Uint8Array(bits));
  }
  async function seal(key, salt, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
    return { v: 1, salt, iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
  }
  async function unseal(key, vault) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(vault.iv) }, key, fromB64(vault.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  return { isOpen, decodeLink, keyFromBits, newRecoveryCode, wrapWithCode, unwrapWithCode, deriveBits, bioAvailable, bioEnroll, bioUnlock, shrinkImage, paidSum, balance, isPart, logo, newSalt, deriveKey, seal, unseal, COUNTRIES, CURRENCIES, flag, country, symbol, money, guessBanks, naira, esc, subtotal, total, today, addDays, fmtDate, daysBetween, isOverdue, waNumber, waLink, encode, decode, pack, unpack, payUrl, store, copy, toast, slipHTML, slipImage, downloadSlip };
})();
