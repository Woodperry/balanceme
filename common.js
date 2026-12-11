/* BalanceMe — shared helpers used by the seller app (index.html) and the customer page (pay.html). */
const BM = (() => {
  const naira = (n) => '₦' + Math.round(Number(n) || 0).toLocaleString('en-NG');

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  // ---- Invoice maths ----
  const subtotal = (inv) => (inv.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  const total = (inv) => subtotal(inv) + (Number(inv.delivery) || 0);

  // ---- Dates ----
  const today = () => new Date().toISOString().slice(0, 10);
  const addDays = (iso, d) => { const t = new Date(iso + 'T12:00:00'); t.setDate(t.getDate() + d); return t.toISOString().slice(0, 10); };
  const fmtDate = (iso) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000);
  const isOverdue = (inv) => inv.status !== 'paid' && inv.due && daysBetween(inv.due, today()) > 0;

  // ---- Phone numbers → WhatsApp links ----
  function waNumber(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.startsWith('0') && d.length === 11) d = '234' + d.slice(1);
    return d;
  }
  const waLink = (num, text) => {
    const n = waNumber(num);
    return (n ? `https://wa.me/${n}` : 'https://wa.me/') + '?text=' + encodeURIComponent(text);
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
      v: 1, i: inv.number, c: inv.customer, cp: inv.customerPhone || '',
      it: (inv.items || []).map((x) => [x.desc, Number(x.qty) || 0, Number(x.price) || 0]),
      d: Number(inv.delivery) || 0, n: inv.note || '', cr: inv.created, du: inv.due,
      s: inv.status === 'paid' ? 1 : 0, pd: inv.paidOn || '',
      b: [b.name, b.ig, b.wa, b.bank, b.acct, b.acctName, b.payLink || ''],
    };
  }
  function unpack(p) {
    const [name, ig, wa, bank, acct, acctName, payLink] = p.b || [];
    return {
      number: p.i, customer: p.c, customerPhone: p.cp,
      items: (p.it || []).map(([desc, qty, price]) => ({ desc, qty, price })),
      delivery: p.d, note: p.n, created: p.cr, due: p.du,
      status: p.s ? 'paid' : 'pending', paidOn: p.pd,
      biz: { name, ig, wa, bank, acct, acctName, payLink },
    };
  }
  const payUrl = (inv) => new URL('pay.html', location.href).href.split('#')[0] + '#' + encode(pack(inv));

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
    const items = (inv.items || []).filter((x) => x.desc || x.price);
    const rows = items.length ? items.map((x) => `
      <div class="slip-row"><span>${esc(x.desc || 'Item')}${Number(x.qty) > 1 ? ` <em>× ${Number(x.qty)}</em>` : ''}</span><span>${naira((Number(x.qty) || 0) * (Number(x.price) || 0))}</span></div>`).join('')
      : '<div class="slip-row slip-empty"><span>Add an item to see it here</span><span></span></div>';
    const paid = inv.status === 'paid';
    return `
    <article class="slip${paid ? ' is-paid' : ''}${opts.stampAnim ? ' stamp-in' : ''}" aria-label="Invoice ${esc(inv.number)}">
      <header class="slip-head">
        <div>
          <p class="slip-biz">${esc(b.name || 'Your shop')}</p>
          ${b.ig ? `<p class="slip-ig">@${esc(String(b.ig).replace(/^@/, ''))}</p>` : ''}
        </div>
        <div class="slip-no"><span>${paid ? 'Receipt' : 'Invoice'}</span><strong>${esc(inv.number || '')}</strong></div>
      </header>
      <div class="slip-meta">
        <div><span>For</span><strong>${esc(inv.customer || 'Customer name')}</strong></div>
        <div><span>${paid ? 'Paid on' : 'Due'}</span><strong>${esc(fmtDate(paid ? inv.paidOn : inv.due))}</strong></div>
      </div>
      <div class="slip-items">${rows}
        ${Number(inv.delivery) ? `<div class="slip-row slip-sub"><span>Delivery</span><span>${naira(inv.delivery)}</span></div>` : ''}
      </div>
      <div class="slip-total"><span>${paid ? 'Paid' : 'Total to pay'}</span><strong>${naira(total(inv))}</strong></div>
      ${!paid && (b.bank || b.acct) ? `
      <div class="slip-bank">
        <span>Transfer to</span>
        <strong>${esc(b.acct || '')}</strong>
        <em>${esc(b.bank || '')}${b.acctName ? ' — ' + esc(b.acctName) : ''}</em>
      </div>` : ''}
      ${inv.note ? `<p class="slip-note">${esc(inv.note)}</p>` : ''}
      <div class="stamp" aria-hidden="${paid ? 'false' : 'true'}"><span>Paid</span><small>${esc(fmtDate(inv.paidOn))}</small></div>
    </article>`;
  }

  // ---- The paper slip (image for WhatsApp status / Instagram story) ----
  async function slipImage(inv) {
    try { await document.fonts.ready; } catch { /* ignore */ }
    const W = 1080, H = 1350, b = inv.biz || {}, paid = inv.status === 'paid';
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    const UI = '"Schibsted Grotesk", Arial, sans-serif', MONO = '"Courier Prime", "Courier New", monospace';
    x.fillStyle = '#E6EAF2'; x.fillRect(0, 0, W, H);

    const items = (inv.items || []).filter((i) => i.desc || i.price).slice(0, 7);
    const left = 110, right = W - 110;
    const slipH = 446 + items.length * 62 + (Number(inv.delivery) ? 62 : 0) + 80 + (!paid && b.acct ? 200 : 0) + 96;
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
    x.font = `800 52px ${UI}`; x.fillText(clip(x, b.name || 'Your shop', 520), P, y);
    x.textAlign = 'right'; x.font = `600 26px ${UI}`; x.fillStyle = '#5A6282';
    x.fillText(paid ? 'Receipt' : 'Invoice', R, y - 34);
    x.font = `700 34px ${MONO}`; x.fillStyle = '#18213F'; x.fillText(inv.number || '', R, y + 4);
    x.textAlign = 'left';
    if (b.ig) { x.font = `500 28px ${UI}`; x.fillStyle = '#5A6282'; x.fillText('@' + String(b.ig).replace(/^@/, ''), P, y + 44); }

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
      x.textAlign = 'right'; x.fillText(naira(q * (Number(it.price) || 0)), R, y); y += 62;
    });
    if (Number(inv.delivery)) { x.textAlign = 'left'; x.fillStyle = '#5A6282'; x.fillText('Delivery', P, y); x.textAlign = 'right'; x.fillText(naira(inv.delivery), R, y); y += 62; }
    x.textAlign = 'left'; y -= 10; dash(x, P, R, y); y += 90;

    x.font = `600 30px ${UI}`; x.fillStyle = '#5A6282'; x.fillText(paid ? 'Paid' : 'Total to pay', P, y);
    x.textAlign = 'right'; x.font = `800 72px ${UI}`; x.fillStyle = '#18213F'; x.fillText(naira(total(inv)), R, y + 6);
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

  return { naira, esc, subtotal, total, today, addDays, fmtDate, daysBetween, isOverdue, waNumber, waLink, encode, decode, pack, unpack, payUrl, store, copy, toast, slipHTML, slipImage, downloadSlip };
})();
