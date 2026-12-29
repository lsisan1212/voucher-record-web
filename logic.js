// Pure logic shared by the browser app and node tests. No DOM, no network.

export const PERSONS = ['Pman', 'Mum', 'Chuu', 'Chuu Mum', 'Chuu Bro'];
export const CHANNELS = [
  'BOC中銀', 'ICBC工商', 'TaiFung大豐', 'Mpay',
  'Luso國際', 'AliPay支付寶', 'Uepay', 'CGB廣發',
];
export const DENOMS = [10, 20, 50, 100, 200];

// A voucher of denomination D is a 減 (discount) of D: it covers 3×D of
// spending, of which 2×D is paid in cash and D is discounted.
export const faceOf = discount => discount * 3;   // 額
export const actualOf = discount => discount * 2; // 實消費

export const balanceKey = (person, channel, denom) => `${person}|${channel}|${denom}`;

// balances: [{person, channel, denom, count}]
// Returns the best combination for a purchase price: maximize total 減
// subject to 3×減 ≤ price; tie-break fewer vouchers, then larger
// denominations first. Remainder (price − 3×減) gets no discount.
// scope: {person?, channel?} limits which vouchers may be used.
export function matchCombination(balances, price, scope = {}) {
  const empty = {
    items: [], totalDiscount: 0, effectivePrice: 0,
    topUp: Math.max(0, price || 0), remainder: Math.max(0, price || 0),
    voucherCount: 0,
  };
  if (!Number.isFinite(price) || price <= 0) return empty;
  const capUnits = Math.floor(price / 3 / 10); // total 減 cap, in $10 units
  if (capUnits <= 0) return empty;

  const types = (balances || [])
    .filter(b => b.count > 0 && DENOMS.includes(b.denom))
    .filter(b => !scope.person || b.person === scope.person)
    .filter(b => !scope.channel || b.channel === scope.channel)
    .map(b => ({ ...b, units: b.denom / 10 }));
  if (!types.length) return empty;

  // dp[u] = best pick list reaching exactly u units, or null.
  // "Best" = fewer vouchers, then more of the larger denominations.
  const better = (a, b) => {
    if (!a) return b;
    if (!b) return a;
    const count = p => p.reduce((s, x) => s + x.count, 0);
    if (count(a) !== count(b)) return count(a) < count(b) ? a : b;
    for (const d of [...DENOMS].reverse()) {
      const na = a.filter(x => x.denom === d).reduce((s, x) => s + x.count, 0);
      const nb = b.filter(x => x.denom === d).reduce((s, x) => s + x.count, 0);
      if (na !== nb) return na > nb ? a : b;
    }
    return a;
  };

  let dp = new Array(capUnits + 1).fill(null);
  dp[0] = [];
  for (const t of types) {
    const next = dp.slice();
    for (let u = 0; u <= capUnits; u++) {
      if (!dp[u]) continue;
      for (let k = 1; k <= t.count && u + k * t.units <= capUnits; k++) {
        const cand = [...dp[u], { person: t.person, channel: t.channel, denom: t.denom, count: k }];
        next[u + k * t.units] = better(next[u + k * t.units], cand);
      }
    }
    dp = next;
  }

  let bestUnits = 0;
  for (let u = capUnits; u >= 0; u--) if (dp[u]) { bestUnits = u; break; }
  const items = (dp[bestUnits] || [])
    .sort((a, b) => b.denom - a.denom || a.person.localeCompare(b.person));
  const totalDiscount = bestUnits * 10;
  const effectivePrice = faceOf(totalDiscount);
  return {
    items,
    totalDiscount,
    effectivePrice,
    topUp: price - totalDiscount,
    remainder: price - effectivePrice,
    voucherCount: items.reduce((s, x) => s + x.count, 0),
  };
}

// Apply a matched combination to balances (pure; returns new array).
export function deductCombination(balances, items) {
  const out = (balances || []).map(b => ({ ...b }));
  for (const it of items) {
    const row = out.find(b => b.person === it.person && b.channel === it.channel && b.denom === it.denom);
    if (row) row.count = Math.max(0, row.count - it.count);
  }
  return out;
}

// Usage records created by using a combination: one per person+channel.
export function combinationRecords(items, date) {
  const byKey = new Map();
  for (const it of items) {
    const k = `${it.person}|${it.channel}`;
    const rec = byKey.get(k) || { date, person: it.person, channel: it.channel, discount: 0 };
    rec.discount += it.denom * it.count;
    byKey.set(k, rec);
  }
  return [...byKey.values()];
}

export const totalDiscountOf = records =>
  (records || []).reduce((s, r) => s + (Number(r.discount) || 0), 0);

export function totalsByPerson(records) {
  const out = {};
  for (const r of records || []) out[r.person] = (out[r.person] || 0) + (Number(r.discount) || 0);
  return out;
}

// Group dated records into scheme periods: a gap of >21 days starts a new one.
export function periodsOf(records) {
  const dated = [...(records || [])]
    .filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date || ''))
    .sort((a, b) => a.date.localeCompare(b.date));
  const periods = [];
  for (const r of dated) {
    const last = periods[periods.length - 1];
    const gap = last
      ? (Date.parse(r.date) - Date.parse(last.end)) / 864e5
      : Infinity;
    if (!last || gap > 21) periods.push({ start: r.date, end: r.date, total: 0, count: 0 });
    const p = periods[periods.length - 1];
    p.end = r.date;
    p.total += Number(r.discount) || 0;
    p.count += 1;
  }
  return periods;
}

export function monthlyTotals(records) {
  const out = {};
  for (const r of records || []) {
    const m = (r.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(m)) out[m] = (out[m] || 0) + (Number(r.discount) || 0);
  }
  return Object.entries(out).sort(([a], [b]) => a.localeCompare(b))
    .map(([month, total]) => ({ month, total }));
}

// ---- Import (Muse app export) ----
// File shape: { balances: [{person,channel,denom,count}],
//               usage: [{id?, date, person, channel|null, discount}] }
export function parseImport(raw) {
  const d = raw?.data && typeof raw.data === 'object' ? raw.data : raw;
  if (!d || !Array.isArray(d.usage) || !Array.isArray(d.balances))
    throw new Error('不是消費券紀錄匯出檔（缺少 balances/usage）。');
  const usage = d.usage
    .filter(r => r && r.date && r.person && Number(r.discount) > 0)
    .map(r => ({
      sourceId: r.sourceId || (r.id != null ? `muse-${r.id}` : null),
      date: String(r.date), person: String(r.person),
      channel: r.channel || null, discount: Number(r.discount),
    }));
  const balances = d.balances
    .filter(b => b && b.person && b.channel && DENOMS.includes(Number(b.denom)))
    .map(b => ({
      person: String(b.person), channel: String(b.channel),
      denom: Number(b.denom), count: Math.max(0, Number(b.count) || 0),
    }));
  return { balances, usage };
}

const recordTuple = r => `${r.date}|${r.person}|${r.channel || ''}|${r.discount}`;

// Idempotent import plan: records already present (by sourceId, else by
// tuple multiset) are skipped; balances are set to the imported counts.
export function importPlan(existingRecords, imported) {
  const seenIds = new Set((existingRecords || []).map(r => r.sourceId).filter(Boolean));
  const tupleCounts = new Map();
  for (const r of existingRecords || [])
    tupleCounts.set(recordTuple(r), (tupleCounts.get(recordTuple(r)) || 0) + 1);

  const addRecords = [];
  let skipped = 0;
  for (const r of imported.usage) {
    if (r.sourceId && seenIds.has(r.sourceId)) { skipped++; continue; }
    if (!r.sourceId) {
      const n = tupleCounts.get(recordTuple(r)) || 0;
      if (n > 0) { tupleCounts.set(recordTuple(r), n - 1); skipped++; continue; }
    }
    addRecords.push(r);
    if (r.sourceId) seenIds.add(r.sourceId);
  }
  return {
    addRecords,
    skipped,
    setBalances: imported.balances,
    summary: {
      records: imported.usage.length,
      newRecords: addRecords.length,
      skipped,
      totalDiscount: totalDiscountOf(imported.usage),
      balanceRows: imported.balances.length,
      balanceVouchers: imported.balances.reduce((s, b) => s + b.count, 0),
      balanceTotal: imported.balances.reduce((s, b) => s + b.count * b.denom, 0),
    },
  };
}

// Invite code: 8 chars, no look-alikes (0/O, 1/I/L). rng injectable for tests.
export function makeInviteCode(rng = Math.random) {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 8 }, () => alphabet[Math.floor(rng() * alphabet.length)]).join('');
}

export const normalizeInviteCode = s =>
  String(s ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
