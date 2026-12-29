import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  matchCombination, deductCombination, combinationRecords,
  parseImport, importPlan, periodsOf, totalsByPerson,
  makeInviteCode, normalizeInviteCode, faceOf, actualOf,
} from '../logic.js';

const B = (person, channel, denom, count) => ({ person, channel, denom, count });

test('face/actual multipliers', () => {
  assert.equal(faceOf(30), 90);
  assert.equal(actualOf(30), 60);
});

test('matcher: exact cover, no remainder', () => {
  const m = matchCombination([B('Mum', 'CGB廣發', 10, 3)], 90);
  assert.equal(m.totalDiscount, 30);
  assert.equal(m.effectivePrice, 90);
  assert.equal(m.topUp, 60);
  assert.equal(m.remainder, 0);
  assert.deepEqual(m.items, [{ person: 'Mum', channel: 'CGB廣發', denom: 10, count: 3 }]);
});

test('matcher: remainder below denomination pays cash, no discount', () => {
  // $310 with 50+20+20+10 available: best 減 100 covers $300, $10 remainder.
  const balances = [
    B('Pman', 'BOC中銀', 50, 1), B('Chuu', 'Mpay', 20, 2), B('Mum', 'CGB廣發', 10, 3),
  ];
  const m = matchCombination(balances, 310);
  assert.equal(m.totalDiscount, 100);
  assert.equal(m.effectivePrice, 300);
  assert.equal(m.remainder, 10);
  assert.equal(m.topUp, 210); // 310 − 100
});

test('matcher: cannot overshoot — a $50 voucher needs $150 spend', () => {
  const m = matchCombination([B('Pman', 'BOC中銀', 50, 1)], 100);
  assert.equal(m.totalDiscount, 0);
  assert.deepEqual(m.items, []);
  assert.equal(m.topUp, 100);
});

test('matcher: no fit / empty / bad price', () => {
  assert.equal(matchCombination([], 500).topUp, 500);
  assert.equal(matchCombination([B('Mum', 'Mpay', 10, 1)], 20).totalDiscount, 0);
  assert.equal(matchCombination([B('Mum', 'Mpay', 10, 1)], 0).totalDiscount, 0);
  assert.equal(matchCombination([B('Mum', 'Mpay', 10, 1)], NaN).totalDiscount, 0);
});

test('matcher: tie-break fewer vouchers, then larger denominations', () => {
  // 減 100 via 1×100 vs 2×50 vs 5×20 → one $100.
  const m = matchCombination([
    B('Pman', 'BOC中銀', 100, 1), B('Mum', 'Mpay', 50, 2), B('Chuu', 'Uepay', 20, 5),
  ], 300);
  assert.deepEqual(m.items, [{ person: 'Pman', channel: 'BOC中銀', denom: 100, count: 1 }]);
  // 減 60 via 50+10 vs 20×3 → fewer vouchers wins.
  const m2 = matchCombination([
    B('Pman', 'BOC中銀', 50, 1), B('Pman', 'BOC中銀', 10, 1), B('Mum', 'Mpay', 20, 3),
  ], 180);
  assert.equal(m2.voucherCount, 2);
  assert.equal(m2.totalDiscount, 60);
});

test('matcher: scope filter by person and channel', () => {
  const balances = [B('Pman', 'BOC中銀', 50, 1), B('Mum', 'Mpay', 50, 1)];
  assert.equal(matchCombination(balances, 300).totalDiscount, 100);
  const onlyMum = matchCombination(balances, 300, { person: 'Mum' });
  assert.equal(onlyMum.totalDiscount, 50);
  assert.equal(onlyMum.items[0].person, 'Mum');
  const onlyBoc = matchCombination(balances, 300, { channel: 'BOC中銀' });
  assert.equal(onlyBoc.items[0].channel, 'BOC中銀');
  assert.equal(matchCombination(balances, 300, { person: 'Chuu Bro' }).totalDiscount, 0);
});

test('matcher: decimal price', () => {
  const m = matchCombination([B('Mum', 'Mpay', 10, 5)], 95.5);
  assert.equal(m.totalDiscount, 30); // 3×30=90 ≤ 95.5; 3×40=120 > 95.5
  assert.equal(m.topUp, 65.5);
  assert.equal(m.remainder, 5.5);
});

test('deduct + combination records grouped by person/channel', () => {
  const balances = [B('Mum', 'CGB廣發', 10, 3), B('Pman', 'BOC中銀', 50, 1)];
  const items = [
    { person: 'Mum', channel: 'CGB廣發', denom: 10, count: 2 },
    { person: 'Pman', channel: 'BOC中銀', denom: 50, count: 1 },
  ];
  const after = deductCombination(balances, items);
  assert.equal(after.find(b => b.person === 'Mum').count, 1);
  assert.equal(after.find(b => b.person === 'Pman').count, 0);
  assert.equal(balances[0].count, 3); // input untouched
  assert.deepEqual(combinationRecords(items, '2026-12-29'), [
    { date: '2026-12-29', person: 'Mum', channel: 'CGB廣發', discount: 20 },
    { date: '2026-12-29', person: 'Pman', channel: 'BOC中銀', discount: 50 },
  ]);
});

test('import: parse + idempotent dedup by sourceId', () => {
  const file = {
    balances: [B('Mum', 'CGB廣發', 10, 3)],
    usage: [
      { id: 1, date: '2026-10-09', person: 'Pman', channel: null, discount: 380 },
      { id: 2, date: '2026-10-09', person: 'Mum', channel: null, discount: 410 },
    ],
  };
  const parsed = parseImport(file);
  assert.equal(parsed.usage[0].sourceId, 'muse-1');
  const first = importPlan([], parsed);
  assert.equal(first.addRecords.length, 2);
  assert.equal(first.summary.totalDiscount, 790);
  assert.equal(first.summary.balanceTotal, 30);
  const existing = first.addRecords.map((r, i) => ({ ...r, id: `x${i}` }));
  const second = importPlan(existing, parsed);
  assert.equal(second.addRecords.length, 0);
  assert.equal(second.skipped, 2);
});

test('import: dedup without sourceId uses tuple multiset', () => {
  const parsed = parseImport({
    balances: [],
    usage: [
      { date: '2026-10-09', person: 'Pman', discount: 100 },
      { date: '2026-10-09', person: 'Pman', discount: 100 },
    ],
  });
  const plan = importPlan(
    [{ date: '2026-10-09', person: 'Pman', channel: null, discount: 100 }], parsed);
  assert.equal(plan.addRecords.length, 1); // one duplicate skipped, one kept
  assert.equal(plan.skipped, 1);
});

test('import: rejects wrong file shape', () => {
  assert.throws(() => parseImport({ records: [] }));
  assert.throws(() => parseImport(null));
});

test('periods + per-person totals', () => {
  const recs = [
    { date: '2025-09-01', person: 'Pman', discount: 510 },
    { date: '2025-09-08', person: 'Mum', discount: 280 },
    { date: '2026-04-10', person: 'Pman', discount: 250 },
  ];
  const p = periodsOf(recs);
  assert.equal(p.length, 2);
  assert.equal(p[0].total, 790);
  assert.equal(p[1].start, '2026-04-10');
  assert.deepEqual(totalsByPerson(recs), { Pman: 760, Mum: 280 });
});

test('invite codes', () => {
  assert.equal(makeInviteCode(() => 0), 'AAAAAAAA');
  assert.match(makeInviteCode(), /^[A-HJ-KM-NP-Z2-9]{8}$/);
  assert.equal(normalizeInviteCode(' ab-cd 2345 '), 'ABCD2345');
});
