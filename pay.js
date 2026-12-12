/* BalanceMe customer page: shows the invoice or receipt stored in the link. */
  (async () => {
    const { esc, money, total, balance, fmtDate, waLink, copy, toast, slipHTML, downloadSlip } = BM;
    const home = location.pathname.includes('/p/') ? '../' : './';
    const root = document.getElementById('pay');
    let inv;
    try { inv = await BM.decodeLink(location.hash.slice(1)); } catch { inv = null; }
    if (!inv || !inv.number) {
      root.innerHTML = `<div class="bad"><h1 style="font-size:26px;margin:0 0 8px">This invoice link is incomplete</h1>
        <p style="color:var(--muted);margin:0">Part of the link may have been cut off. Ask the seller to send it again.</p></div>
        <p class="powered">Made with <a href="${home}">BalanceMe</a></p>`;
      return;
    }
    if (inv.status === 'writtenoff') {
      document.title = `Invoice ${inv.number} from ${inv.biz.name}`;
      root.innerHTML = `<div class="band"><a class="pay-mark" href="${home}">${BM.logo()}<span>Balance<i>Me</i></span></a></div>
        <div class="paybox lift" style="margin-top:-40px;text-align:center"><h2>This invoice is closed</h2>
        <p style="margin:0;color:var(--muted)">${esc(inv.biz.name)} has closed invoice ${esc(inv.number)}. There’s nothing to pay here. Message the seller if you think this is a mistake.</p></div>
        <p class="powered">Invoices by <a href="${home}">BalanceMe</a></p>`;
      return;
    }
    const b = inv.biz, paid = inv.status === 'paid', amt = money(paid ? total(inv) : balance(inv), b.currency);
    const isNG = (b.currency || 'NGN') === 'NGN';
    document.title = `${paid ? 'Receipt' : 'Invoice'} ${inv.number} from ${b.name}`;
    const sentMsg = `Hi ${b.name}, I’ve sent ${amt} for invoice ${inv.number} (${inv.customer}). Please confirm. Thank you!`;

    root.innerHTML = `
      <div class="band">
        <a class="pay-mark" href="${home}">${BM.logo()}<span>Balance<i>Me</i></span></a>
        <p class="from">${paid ? 'Your receipt from' : 'Invoice from'} <strong>${esc(b.name)}</strong></p>
      </div>
      ${slipHTML(inv).replace('class="slip', 'class="lift slip')}
      ${paid ? `
      <div class="paybox">
        <h2>Payment received. Thank you!</h2>
        <button class="btn btn-ghost btn-block" id="img">Save receipt as image</button>
      </div>` : `
      <div class="paybox">
        <h2>${isNG ? 'Pay by bank transfer' : 'How to pay'}</h2>
        <div>
          <div class="copyrow"><div><span>${BM.paidSum(inv) > 0 ? 'Balance to pay' : 'Amount'}</span><strong>${amt}</strong></div><button class="btn btn-ghost btn-sm" data-copy="${balance(inv)}" data-what="Amount">Copy</button></div>
          <div class="copyrow"><div><span>${isNG ? 'Account number' : 'Account'} · ${esc(b.bank)}</span><strong style="overflow-wrap:anywhere">${esc(b.acct)}</strong></div><button class="btn btn-ghost btn-sm" data-copy="${esc(b.acct)}" data-what="Account number">Copy</button></div>
          <div class="copyrow"><div><span>Account name</span><strong style="font-family:var(--ui);font-size:16px">${esc(b.acctName)}</strong></div></div>
        </div>
        <a class="btn btn-wa btn-block" id="sent" target="_blank" rel="noopener" href="${esc(waLink(b.wa, sentMsg))}">I’ve sent the money</a>
        <p class="sent-note">This opens WhatsApp with a message to the seller. They’ll confirm and send your receipt.</p>
        ${b.payLink ? `<a class="btn btn-ghost btn-block" href="${esc(b.payLink)}" target="_blank" rel="noopener">Pay with card instead</a>` : ''}
        <button class="btn btn-ghost btn-block" id="img">Save invoice as image</button>
      </div>`}
      <p class="powered">Invoices by <a href="${home}">BalanceMe</a></p>`;

    root.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.onclick = async () => toast((await copy(btn.dataset.copy)) ? `${btn.dataset.what} copied` : 'Copy failed. Press and hold to copy.');
    });
    document.getElementById('img').onclick = () => { downloadSlip(inv); toast('Image saved'); };
  })();
