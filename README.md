# BalanceMe

**Invoices for Instagram and WhatsApp sellers.** Send a clean invoice in one message, see who has paid and who hasn't, send a reminder in one tap, and send a stamped receipt when the money lands.

Built for **Zura Hack: Beta Edition**, Fintech & Payments track.

**Live app:** https://woodperry.github.io/balanceme/

**Backup link:** https://getbalanceme.vercel.app (some Nigerian mobile networks block `vercel.app` addresses, so use the main link if this one doesn't load)

## The problem

In Nigeria, a huge share of small businesses sell through Instagram DMs and WhatsApp. A typical sale looks like this:

1. The customer asks "how much?"
2. The seller types the price, the delivery fee and the account number by hand, in the chat.
3. The customer says they'll pay later.
4. The seller scrolls back through dozens of chats to remember who paid, who didn't, and how much.
5. "Have you sent it?" … "Please check again" … "I've sent it o".

No record, no receipt. Money gets lost in the chats.

## What BalanceMe does

- **Invoice in seconds.** Type the customer's name and what they bought. A live paper-slip preview shows exactly what the customer will see.
- **One link, sent where the customer already is.** Send it on WhatsApp in one tap, copy a ready-made message for an Instagram DM, or save the invoice as an image for WhatsApp status or Instagram stories.
- **An easy way to pay.** The customer's page shows the amount, account number and account name with copy buttons, plus an optional "Pay with card" link (Paystack or Flutterwave).
- **"I've sent the money" button.** The customer taps it and WhatsApp opens with a message to the seller that names the invoice number and amount.
- **Who owes you.** The dashboard shows the total owed to you, the amount collected this month and anything overdue, with filters for Unpaid, Overdue and Paid.
- **One-tap reminders.** A polite WhatsApp reminder with the payment link. The app counts how many reminders you've sent.
- **Works in any country.** Pick your country and currency (36 countries and 27 currencies, from ₦ and GH₵ to KSh, £, € and $). Account details can be a local account number, an IBAN or a mobile money number.
- **Country codes for WhatsApp.** The seller's and the customer's numbers each have a country code picker, so WhatsApp links work across borders, e.g. a London seller and a Lagos customer.
- **Bank suggestions from the account number (Nigeria).** Type a 10-digit account number and BalanceMe suggests which banks it could belong to. It runs the CBN NUBAN check-digit algorithm against each bank's code, entirely in the browser with no API keys. It also recognises phone-number accounts used by Opay, PalmPay, Moniepoint and Kuda.
- **Part payments.** Record each payment as it comes in ("₦30,000 received"). The invoice shows *Paid so far* and *Balance to pay*, the customer's link and reminders show the balance, and the PAID stamp only lands when the balance hits zero.
- **Products.** Save items and prices once, then tap to add them to an invoice. Typing a saved product's name fills in its price, and each product shows how many have sold.
- **Customers.** Built automatically from invoices. Each customer shows total spent, what they owe and their order history, with buttons for "New invoice for them" (pre-filled) and "Chat on WhatsApp".
- **Revenue calculator.** Shows money actually collected (including part payments, counted on the day they arrived) for Today, This week, This month, Last month, This year, All time or any date range. It also shows the change from the previous period, the number of payments, the average payment, the amount invoiced and the amount written off.
- **Write off.** Close an invoice the customer will never pay. The balance stops counting as owed, a grey "Written off" stamp marks it, the customer's link says the invoice is closed, and it can be restored if they pay after all.
- **Short payment links.** Invoice data is packed in a compact format and compressed in the browser, which roughly halves link length (e.g. `…/balanceme/p/#z…`). Older links still open.
- **Busiest month.** Each customer's page shows the month they paid you the most (amount and number of orders), and Insights shows your shop's best month for money collected.
- **Insights.** Money collected each week (last 8 weeks, with hover details), money collected in the last 30 days, average time to get paid, repeat-customer rate, top customers and best sellers.
- **Shop picture.** Upload a logo or photo. It's cropped and shrunk in the browser, then shown in the header, on invoices and on receipt images, and on the PIN lock screen.
- **PIN lock with real encryption.** Sellers can lock the dashboard with a 4-digit PIN. The invoices are then encrypted on the device (AES-256-GCM with a key derived from the PIN through PBKDF2-SHA-256, 310,000 iterations), so customer names and amounts can't be read from storage without the PIN. Other details: a greeting by shop name, a shuffled keypad so onlookers can't learn the PIN from finger positions, a choice of auto-lock timing (as soon as you leave the app, or after 1, 5 or 15 minutes away or idle), a 30-second wait after 5 wrong tries, and "Forgot PIN?" to start fresh. Customers never need a PIN.
- **Recovery code for forgotten PINs.** Setting a PIN creates a one-time recovery code (16 characters, with look-alikes such as 0/O and 1/I removed). Sellers save it with one tap: **Email it to me** opens their mail app or Gmail with the code ready to send to themselves, and there's also **Send to my WhatsApp** or **Copy**. "Forgot PIN?" on the lock screen accepts the code, unlocks the data and asks for a new PIN, which issues a fresh code. The code wraps the PIN-derived key with its own PBKDF2-derived key, so recovery needs no server and the encryption stays intact.
- **Fingerprint / Face ID unlock.** An optional passkey uses the WebAuthn PRF extension. After the phone checks your fingerprint or face, the passkey releases a secret that decrypts the PIN-derived key. So biometrics genuinely unlock the encrypted data, and no key is ever stored in plain form. The PIN remains the backup, and changing the PIN switches biometrics off until you turn them on again.
- **Its own look.** An indigo theme inspired by adire, the Yoruba resist-dyed cloth, with a rubber-stamp logo and a short stamp intro that lasts under a second and plays once per visit.
- **Stamped receipts.** Tap "Mark as paid" and a PAID stamp lands on the slip. Send the receipt link on WhatsApp or save it as an image.

## How it works

- Plain HTML, CSS and JavaScript. There's no build step, no server and no database.
- **The whole invoice is stored in the link** (base64url-encoded JSON after the `#`). Anyone with the link can view the invoice without an account. Because the data sits in the URL fragment, it never reaches the server.
- The seller's shop details and invoices are saved in their own browser's `localStorage`.
- WhatsApp handoff uses public `wa.me` click-to-chat links. Numbers are converted to international format using the chosen country code (e.g. `0803…` with +234 becomes `234803…`).
- Bank suggestions use the CBN NUBAN check-digit algorithm (weights 3-7-3 over the bank code and account serial). They're suggestions only, and the seller confirms their bank.
- Invoice and receipt images (1080×1350, Instagram portrait size) are drawn with the HTML Canvas API. On phones they open the native share sheet.

## Files

| File | What it is |
|---|---|
| `index.html` + `app.js` | Seller app: welcome, shop setup, dashboard, new invoice, invoice detail |
| `pay.html` | Customer payment and receipt page |
| `common.js` | Shared helpers: money format, link encoding, WhatsApp links, the slip and image export |
| `styles.css` | Styles |

## Run it locally

Open `index.html` in a browser, or serve the folder with any static server.

## Credits

- **Fonts:** [Schibsted Grotesk](https://fonts.google.com/specimen/Schibsted+Grotesk) and [Courier Prime](https://fonts.google.com/specimen/Courier+Prime) via Google Fonts (SIL Open Font License)
- **WhatsApp click-to-chat:** public `wa.me` links. No WhatsApp API keys are used.
- **NUBAN algorithm:** Central Bank of Nigeria's Nigeria Uniform Bank Account Number standard
- **Browser APIs:** Web Crypto API (PBKDF2, HKDF, AES-GCM), WebAuthn passkeys with the PRF extension, Canvas API, Web Share API, Clipboard API, localStorage, TextEncoder/TextDecoder
- **AI tools:** Code and the demo video were made with the help of Claude (Anthropic) during the hackathon window
- **Hosting:** GitHub Pages (main) and Vercel (backup)

No other libraries or frameworks are used.

## What's next

- Accounts and sync across devices
- Verified account-name lookup through a bank-verification API (e.g. Paystack Resolve Account) behind a small server
- Automatic payment confirmation through bank transfer webhooks (e.g. Paystack dedicated virtual accounts), so "Mark as paid" happens by itself
- Instalment plans for larger orders
- Product catalogue to speed up invoice creation
