# 消費券紀錄 (Voucher Record)

Macau consumption-voucher tracker: best-combination calculator, balances,
usage records and statistics, shared with family by invite code.
Standalone web version of the Muse app, for GitHub Pages.

## Features

- **計數 Calc** — enter a purchase price (optionally scoped to one person
  and/or one bank), get the best voucher combination: maximizes total 減
  subject to 3×減 ≤ price (tie-break: fewer vouchers, then larger
  denominations). Shows usable effective price (3×減), voucher total
  discount （減）, and still-to-pay (price − 減）, including the
  no-discount remainder. The combination lists person · bank app ·
  denomination × count. Confirming deducts the vouchers and adds usage
  records, with undo.
- **餘額 Balance** — select person → bank/channel → tap denominations
  (10/20/50/100/200) with +/− steppers.
  People: Pman, Mum, Chuu, Chuu Mum, Chuu Bro.
  Channels: BOC中銀， ICBC工商， TaiFung大豐， Mpay, Luso國際，
  AliPay支付寶， Uepay, CGB廣發.
- **紀錄 Records** — add/edit/delete usage records (date, person, channel,
  減； 額 = 減×3, 實消費 = 減×2), grouped by date.
- **統計 Stats** — all-time total, by-person bars, by-period totals
  (periods split on >21-day gaps), weekly discount bars.
- 繁中/EN toggle (persisted per device), mobile-first, PWA manifest.
- **Sharing** — Firebase Email/Password login, create a group with an
  invite code or join by invite code; group members share the same
  balances and records in realtime. Without login (or before Firebase is
  configured) the app runs in local mode on that device.
- **Import/export** — in the Share menu: import a Muse-app export JSON
  (`{balances, usage}`) with a summary confirmation; duplicates are
  skipped by source id, so re-importing is idempotent. Export downloads
  the current data in the same format.

## Setup (one-time)

1. Create a Firebase project (Spark plan is fine). Enable
   **Authentication → Email/Password** and **Firestore Database**.
2. Register a web app and copy its `firebaseConfig` into
   [`firebase-config.js`](firebase-config.js) (replace the six PLACEHOLDER
   values). This config is not a secret; access is controlled by rules.
3. Publish [`firestore.rules`](firestore.rules) in Firestore → Rules.
   Balances and records are readable/writable by group members only,
   never public.
4. In Authentication → Settings → Authorized domains, add
   `lsisan1212.github.io`.
5. Enable GitHub Pages for this repo (deploy from `main`, root).

Until step 2 is done, the app runs in local mode: everything works, data
stays in the browser's localStorage on that device.

## Privacy

No analytics, no tracking. Shared data lives in Firestore, visible to
group members only. **Never commit personal data to this public repo** —
in particular the import file (`voucher-record-import.json`, kept outside
the repo and covered by `.gitignore`) and any export JSON. Never commit
secrets or credentials.

## Develop

No build step — plain HTML/CSS/JS with the Firebase modular SDK from CDN.

```sh
npm test            # pure-logic tests (matcher, import dedup, periods)
python3 -m http.server 8000   # then open http://localhost:8000
```
