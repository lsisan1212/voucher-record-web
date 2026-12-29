import {
  PERSONS, CHANNELS, DENOMS, faceOf, actualOf, matchCombination,
  deductCombination, combinationRecords, totalDiscountOf, totalsByPerson,
  periodsOf, parseImport, importPlan,
} from './logic.js';
import { isConfigured, initSharing } from './firebase.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const money = n => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US',
  { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const PERSON_COLORS = {
  Pman: '#14532d', Mum: '#d97706', Chuu: '#2563eb',
  'Chuu Mum': '#9333ea', 'Chuu Bro': '#0891b2', '未標示': '#6b7280',
};
const dot = person =>
  `<span class="dot" style="background:${PERSON_COLORS[person] || '#6b7280'}"></span>`;

const T = {
  zh: {
    totalDiscount: '總減額', face: '額', share: '分享',
    tabs: { calc: '計數', balance: '餘額', records: '紀錄', stats: '統計' },
    price: '消費價錢 (MOP)', priceHint: '入價錢，即刻配對最佳組合',
    allPeople: '全部人', allBanks: '全部銀行',
    enterPrice: '輸入消費價錢，睇最佳組合', currentTotal: '現有總減額',
    effective: '可組合使用有效價錢', voucherTotal: '優惠券總減額', topUp: '需要再補上',
    paidInVoucher: '券內實付', noDiscountRemainder: '無優惠餘額',
    comboDetail: '組合明細', discount: '減',
    noFit: '無合適優惠券可用 · 需付全數',
    confirmUse: '確認使用此組合', confirmDeduct: '確定扣除以下優惠券？',
    cancel: '取消', doDeduct: '確定扣除', deducted: '✓ 已扣除並加入紀錄', undo: '復原',
    step1: '1. 選人', step2: '2. 選銀行', step3: '3. 點面值加減',
    addRecord: '＋ 新增使用紀錄', editRecord: '編輯紀錄',
    historyTotal: '歷來總計', actual: '實消費', recordsUnit: '筆',
    noRecords: '未有紀錄，㩒「新增使用紀錄」開始。',
    date: '日期', who: '邊個', channel: '渠道', noChannel: '（未標渠道）',
    discountAmt: '減額 ($)', save: '儲存', del: '刪除',
    confirmDelete: '確定刪除呢筆紀錄？',
    errDiscount: '請輸入大過 0 嘅減額。',
    byPerson: '按人總計', byPeriod: '按期數', weekly: '每週減額',
    localMode: '本機模式：資料只存在此裝置。設定 Firebase 後可登入並與家人共用同一份紀錄。',
    signInShare: '登入分享', shareHint: '用邀請碼與家人共用同一份消費券紀錄；未登入時資料只存在此裝置。',
    name: '名稱（新帳戶）', email: '電郵', password: '密碼（6 位或以上）',
    login: '登入', register: '註冊新帳戶', logout: '登出',
    createGroupHint: '建立群組並分享邀請碼，或輸入收到嘅邀請碼加入。群組內所有人睇到同一份紀錄。',
    groupName: '群組名稱（例如：屋企）', createGroup: '建立群組',
    inviteCode: '邀請碼', joinGroup: '加入群組',
    shareCodeHint: '分享呢個邀請碼，其他人加入後就共用同一份紀錄：',
    copyCode: '複製邀請碼', shareCode: '分享邀請碼', codeCopied: '邀請碼已複製',
    members: '成員', signedInAs: '登入帳戶',
    importTitle: '匯入舊紀錄', importBtn: '匯入 JSON 檔',
    importHint: '匯入 Muse 版「消費券紀錄」匯出檔（balances + usage）。重複紀錄會自動略過，可安全重覆匯入。',
    exportBtn: '匯出目前資料 JSON',
    importConfirm: s => `檔案有 ${s.records} 筆紀錄（總減 ${money(s.totalDiscount)}），其中 ${s.newRecords} 筆係新嘅、${s.skipped} 筆重複會略過；餘額 ${s.balanceRows} 列（共 ${s.balanceVouchers} 張，減 ${money(s.balanceTotal)}）會設定為檔案數值。確定匯入？`,
    importDone: s => `匯入完成：新增 ${s.newRecords} 筆，略過 ${s.skipped} 筆重複。`,
    importFail: '匯入失敗：',
    sharingUnavailable: '分享功能暫時不可用：',
  },
  en: {
    totalDiscount: 'Total discount', face: 'Face', share: 'Share',
    tabs: { calc: 'Calc', balance: 'Balance', records: 'Records', stats: 'Stats' },
    price: 'Purchase price (MOP)', priceHint: 'Enter a price to match the best combination',
    allPeople: 'Everyone', allBanks: 'All banks',
    enterPrice: 'Enter a purchase price to see the best combination', currentTotal: 'Current total discount',
    effective: 'Usable effective price', voucherTotal: 'Voucher total discount', topUp: 'Still to pay',
    paidInVoucher: 'Paid within vouchers', noDiscountRemainder: 'No-discount remainder',
    comboDetail: 'Combination', discount: 'Off',
    noFit: 'No suitable voucher · pay in full',
    confirmUse: 'Use this combination', confirmDeduct: 'Deduct these vouchers?',
    cancel: 'Cancel', doDeduct: 'Deduct', deducted: '✓ Deducted and recorded', undo: 'Undo',
    step1: '1. Person', step2: '2. Bank', step3: '3. Tap denominations',
    addRecord: '＋ Add usage record', editRecord: 'Edit record',
    historyTotal: 'All-time total', actual: 'Actual spend', recordsUnit: 'records',
    noRecords: 'No records yet. Tap “Add usage record” to start.',
    date: 'Date', who: 'Person', channel: 'Channel', noChannel: '(no channel)',
    discountAmt: 'Discount ($)', save: 'Save', del: 'Delete',
    confirmDelete: 'Delete this record?',
    errDiscount: 'Enter a discount greater than 0.',
    byPerson: 'By person', byPeriod: 'By period', weekly: 'Weekly discount',
    localMode: 'Local mode: data stays on this device. Configure Firebase to sign in and share one record set with family.',
    signInShare: 'Sign in to share', shareHint: 'Share one voucher record set with family by invite code; signed out, data stays on this device.',
    name: 'Name (new account)', email: 'Email', password: 'Password (6+ characters)',
    login: 'Sign in', register: 'Create account', logout: 'Sign out',
    createGroupHint: 'Create a group and share its invite code, or join with a code you received. Everyone in the group sees the same records.',
    groupName: 'Group name (e.g. Family)', createGroup: 'Create group',
    inviteCode: 'Invite code', joinGroup: 'Join group',
    shareCodeHint: 'Share this invite code so others can join and use the same records:',
    copyCode: 'Copy invite code', shareCode: 'Share invite code', codeCopied: 'Invite code copied',
    members: 'Members', signedInAs: 'Signed in as',
    importTitle: 'Import old records', importBtn: 'Import JSON file',
    importHint: 'Import the Muse 消費券紀錄 export (balances + usage). Duplicates are skipped, so re-importing is safe.',
    exportBtn: 'Export current data as JSON',
    importConfirm: s => `File has ${s.records} records (total off ${money(s.totalDiscount)}): ${s.newRecords} new, ${s.skipped} duplicates skipped; ${s.balanceRows} balance rows (${s.balanceVouchers} vouchers, off ${money(s.balanceTotal)}) will be set from the file. Import?`,
    importDone: s => `Imported: ${s.newRecords} added, ${s.skipped} duplicates skipped.`,
    importFail: 'Import failed: ',
    sharingUnavailable: 'Sharing unavailable: ',
  },
};

// ---------- state ----------
const LOCAL_KEY = 'voucher-record-web-v1';
const loadLocal = () => {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || { balances: [], records: [] }; }
  catch { return { balances: [], records: [], }; }
};
const S = {
  lang: localStorage.getItem('voucher-lang') || 'zh',
  tab: 'calc',
  user: null, group: null, sharing: null,
  data: loadLocal(),          // {balances, records} — local or group-shared
  shared: false,              // true when data comes from Firestore group
  price: '', scopePerson: null, scopeChannel: null,
  balPerson: 'Mum', balChannel: 'CGB廣發',
  confirming: false, lastUsed: null, // {items, recordIds, totalDiscount}
};
const t = () => T[S.lang];
const saveLocal = () => { if (!S.shared) localStorage.setItem(LOCAL_KEY, JSON.stringify(S.data)); };

const balanceOf = (person, channel, denom) =>
  S.data.balances.find(b => b.person === person && b.channel === channel && b.denom === denom)?.count || 0;
const personTotal = person =>
  S.data.balances.filter(b => b.person === person).reduce((s, b) => s + b.denom * b.count, 0);
const grandTotal = () => S.data.balances.reduce((s, b) => s + b.denom * b.count, 0);

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._h);
  toast._h = setTimeout(() => el.classList.add('hidden'), 2600);
}
function notice(msg) {
  const el = $('#notice');
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
}

// ---------- data ops (local or shared) ----------
async function opSetBalance(person, channel, denom, count) {
  const row = { person, channel, denom, count: Math.max(0, count) };
  if (S.shared) return S.sharing.setBalance(row);
  const i = S.data.balances.findIndex(b =>
    b.person === person && b.channel === channel && b.denom === denom);
  if (i >= 0) S.data.balances[i] = row; else S.data.balances.push(row);
  saveLocal(); render();
}
async function opSaveRecord(rec) {
  const { _new, ...clean } = rec;
  if (S.shared) return _new ? S.sharing.addRecord(clean) : S.sharing.updateRecord(clean);
  const i = S.data.records.findIndex(r => r.id === clean.id);
  if (i >= 0) S.data.records[i] = clean; else S.data.records.push(clean);
  saveLocal(); render();
}
async function opDeleteRecord(id) {
  if (S.shared) return S.sharing.deleteRecord(id);
  S.data.records = S.data.records.filter(r => r.id !== id);
  saveLocal(); render();
}
async function opUseCombination(items) {
  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local
  const records = combinationRecords(items, today).map(r => ({ ...r, id: uid() }));
  const after = deductCombination(S.data.balances, items)
    .filter(b => items.some(i => i.person === b.person && i.channel === b.channel && i.denom === b.denom));
  if (S.shared) {
    await S.sharing.useCombination(after, records);
  } else {
    S.data.balances = deductCombination(S.data.balances, items);
    S.data.records.push(...records);
    saveLocal();
  }
  S.lastUsed = { items, recordIds: records.map(r => r.id),
    totalDiscount: items.reduce((s, i) => s + i.denom * i.count, 0) };
  S.confirming = false;
  S.price = '';
  render();
}
async function opUndoCombination() {
  const last = S.lastUsed;
  if (!last) return;
  const restored = last.items.map(i => ({
    person: i.person, channel: i.channel, denom: i.denom,
    count: balanceOf(i.person, i.channel, i.denom) + i.count,
  }));
  if (S.shared) {
    await S.sharing.revertCombination(restored, last.recordIds);
  } else {
    for (const b of restored) {
      const i = S.data.balances.findIndex(x =>
        x.person === b.person && x.channel === b.channel && x.denom === b.denom);
      if (i >= 0) S.data.balances[i] = b; else S.data.balances.push(b);
    }
    S.data.records = S.data.records.filter(r => !last.recordIds.includes(r.id));
    saveLocal();
  }
  S.lastUsed = null;
  render();
}

// ---------- views ----------
function chipsHtml(items, current, act) {
  return `<div class="chips">${items.map(([value, label, amt]) =>
    `<button type="button" class="chip ${current === value ? 'on' : ''}"
      data-act="${act}" data-value="${esc(value ?? '')}">${esc(label)}${
      amt ? ` <span class="amt num">${money(amt)}</span>` : ''}</button>`).join('')}</div>`;
}

function calcView() {
  const L = t();
  const price = parseFloat(S.price);
  const hasPrice = Number.isFinite(price) && price > 0;
  const m = hasPrice
    ? matchCombination(S.data.balances, price,
        { person: S.scopePerson, channel: S.scopeChannel })
    : null;

  let result = '';
  if (!hasPrice) {
    result = `<div class="empty">${L.enterPrice}<br>
      ${L.currentTotal} <span class="num">${money(grandTotal())}</span> ·
      ${L.face} <span class="num">${money(faceOf(grandTotal()))}</span></div>`;
  } else if (!m.items.length) {
    result = `<div class="card empty" style="margin-top:16px">${L.noFit}
      <span class="num">${money(price)}</span></div>`;
  } else {
    const groups = new Map();
    for (const i of m.items) {
      const k = `${i.person}|${i.channel}`;
      if (!groups.has(k)) groups.set(k, { person: i.person, channel: i.channel, items: [], sum: 0 });
      const g = groups.get(k);
      g.items.push(i); g.sum += i.denom * i.count;
    }
    result = `
    <div class="result-grid num">
      <div class="result-card"><div class="k">${L.effective}</div><div class="v">${money(m.effectivePrice)}</div></div>
      <div class="result-card gold"><div class="k">${L.voucherTotal}</div><div class="v">${money(m.totalDiscount)}</div></div>
      <div class="result-card green"><div class="k">${L.topUp}</div><div class="v">${money(m.topUp)}</div></div>
    </div>
    <p class="remainder-line num">${L.paidInVoucher} ${money(actualOf(m.totalDiscount))} +
      ${L.noDiscountRemainder} ${money(m.remainder)}</p>
    <h2 class="section">${L.comboDetail}</h2>
    ${[...groups.values()].map(g => `
      <div class="card combo-group">
        <div class="combo-head">
          <span class="who">${dot(g.person)}${esc(g.person)} · ${esc(g.channel)}</span>
          <span class="sum num">${L.discount} ${money(g.sum)} · ${L.face} ${money(faceOf(g.sum))}</span>
        </div>
        <div class="badges num">${g.items.map(i =>
          `<span class="badge">${money(i.denom)} × ${i.count}</span>`).join('')}</div>
      </div>`).join('')}
    ${S.confirming ? `
      <div class="card confirm-box">
        <b>${L.confirmDeduct}</b>
        <ul class="num">${m.items.map(i =>
          `<li>${esc(i.person)} · ${esc(i.channel)} · ${money(i.denom)} × ${i.count}</li>`).join('')}</ul>
        <div class="btn-row">
          <button type="button" class="btn-outline" data-act="cancelUse">${L.cancel}</button>
          <button type="button" class="danger" data-act="doUse">${L.doDeduct}</button>
        </div>
      </div>`
    : `<button type="button" class="primary" data-act="confirmUse" style="margin-top:8px">${L.confirmUse}</button>`}`;
  }

  const done = S.lastUsed && !hasPrice ? `
    <div class="card done-box" style="margin-top:16px">
      <span>${L.deducted}（${L.discount} <span class="num">${money(S.lastUsed.totalDiscount)}</span>）</span>
      <button type="button" class="undo-btn" data-act="undoUse">${L.undo}</button>
    </div>` : '';

  return `
  <div class="label">${L.price}</div>
  <div class="price-box">
    <span class="dollar">$</span>
    <input id="priceInput" class="num" type="number" inputmode="decimal" min="0"
      placeholder="0" value="${esc(S.price)}" autocomplete="off">
    ${S.price ? '<button type="button" class="clear-btn" data-act="clearPrice" aria-label="Clear">✕</button>' : ''}
  </div>
  <p class="hint">${L.priceHint}</p>
  <div class="label"></div>
  ${chipsHtml([[null, L.allPeople, grandTotal()],
    ...PERSONS.map(p => [p, p, personTotal(p)])], S.scopePerson, 'scopePerson')}
  <div class="label"></div>
  ${chipsHtml([[null, L.allBanks], ...CHANNELS.map(c => [c, c])], S.scopeChannel, 'scopeChannel')}
  ${done}${result}`;
}

function balanceView() {
  const L = t();
  const chanTotal = S.data.balances
    .filter(b => b.person === S.balPerson && b.channel === S.balChannel)
    .reduce((s, b) => s + b.denom * b.count, 0);
  return `
  <div class="label">${L.step1}</div>
  ${chipsHtml(PERSONS.map(p => [p, p, personTotal(p)]), S.balPerson, 'balPerson')}
  <div class="label">${L.step2}</div>
  ${chipsHtml(CHANNELS.map(c => {
    const sum = S.data.balances
      .filter(b => b.person === S.balPerson && b.channel === c)
      .reduce((s, b) => s + b.denom * b.count, 0);
    return [c, c, sum || null];
  }), S.balChannel, 'balChannel')}
  <div class="label">${L.step3} · ${esc(S.balPerson)} · ${esc(S.balChannel)}</div>
  <div class="card">
    <div class="balance-head">
      <span class="name">${esc(S.balChannel)}</span>
      <span class="sum num">${L.discount} <b>${money(chanTotal)}</b> · ${L.face} ${money(faceOf(chanTotal))}</span>
    </div>
    ${DENOMS.map(d => {
      const n = balanceOf(S.balPerson, S.balChannel, d);
      return `<div class="denom-row">
        <span class="denom-badge num ${n ? 'has' : ''}">${money(d)}</span>
        <span class="stepper">
          <button type="button" class="step-btn" data-act="dec" data-denom="${d}" ${n ? '' : 'disabled'} aria-label="−">−</button>
          <span class="step-count num">${n}</span>
          <button type="button" class="step-btn plus" data-act="inc" data-denom="${d}" aria-label="+">+</button>
        </span>
      </div>`;
    }).join('')}
  </div>`;
}

function recordsView() {
  const L = t();
  const recs = [...S.data.records].sort((a, b) =>
    b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
  const total = totalDiscountOf(recs);
  const byDate = new Map();
  for (const r of recs) {
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);
  }
  return `
  <button type="button" class="primary" data-act="addRecord" style="margin-top:16px;padding:14px">${L.addRecord}</button>
  <p class="hint num">${L.historyTotal}：${L.discount} ${money(total)} · ${L.face} ${money(faceOf(total))} ·
    ${L.actual} ${money(actualOf(total))}（${recs.length} ${L.recordsUnit}）</p>
  ${recs.length ? [...byDate.entries()].map(([date, rows]) => `
    <div class="day-head"><h3 class="num">${esc(date)}</h3>
      <span class="sum num">${L.discount} ${money(totalDiscountOf(rows))}</span></div>
    <div class="record-list">${rows.map(r => `
      <button type="button" class="record-row" data-act="editRecord" data-id="${esc(r.id)}">
        <span class="record-who">${dot(r.person)}${esc(r.person)}
          ${r.channel ? `<span class="record-chan">${esc(r.channel)}</span>` : ''}</span>
        <span class="record-amt num">
          <span class="main">${money(r.discount)}</span><br>
          <span class="sub">${L.face} ${money(faceOf(r.discount))} · ${L.actual} ${money(actualOf(r.discount))}</span>
        </span>
      </button>`).join('')}
    </div>`).join('')
  : `<div class="empty">${L.noRecords}</div>`}`;
}

function statsView() {
  const L = t();
  const recs = S.data.records;
  const total = totalDiscountOf(recs);
  const byPerson = Object.entries(totalsByPerson(recs)).sort((a, b) => b[1] - a[1]);
  const maxPerson = Math.max(1, ...byPerson.map(([, v]) => v));
  const periods = periodsOf(recs).reverse();
  const maxPeriod = Math.max(1, ...periods.map(p => p.total));
  const byDate = new Map();
  for (const r of recs) byDate.set(r.date, (byDate.get(r.date) || 0) + (Number(r.discount) || 0));
  const weeks = [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const maxWeek = Math.max(1, ...weeks.map(([, v]) => v));
  const bar = (value, max, color) =>
    `<span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.max(2, value / max * 100)}%;background:${color}"></span></span>`;
  return `
  <div class="card" style="margin-top:16px">
    <b>${L.historyTotal}</b>
    <div class="stat-total num">${money(total)}</div>
    <div class="hint num" style="margin:0">${L.face} ${money(faceOf(total))} · ${L.actual} ${money(actualOf(total))}</div>
  </div>
  <h2 class="section">${L.byPerson}</h2>
  <div class="card">${byPerson.map(([p, v]) => `
    <div class="bar-row"><span class="name">${esc(p)}</span>
      ${bar(v, maxPerson, PERSON_COLORS[p] || '#6b7280')}
      <span class="amt num">${money(v)}</span></div>`).join('') || `<div class="empty">${L.noRecords}</div>`}
  </div>
  <h2 class="section">${L.byPeriod}</h2>
  ${periods.map(p => {
    const inPeriod = recs.filter(r => r.date >= p.start && r.date <= p.end);
    const people = Object.entries(totalsByPerson(inPeriod)).sort((a, b) => b[1] - a[1]);
    return `<div class="card" style="margin-bottom:8px">
      <div class="combo-head">
        <span class="num" style="font-size:14px;font-weight:600">${p.start} – ${p.end}</span>
        <b class="num">${money(p.total)}</b>
      </div>
      <div class="bar-row">${bar(p.total, maxPeriod, 'var(--accent)')}
        <span class="amt num" style="color:var(--dim);font-size:12px">${L.face} ${money(faceOf(p.total))}</span></div>
      <div class="period-people num">${people.map(([person, v]) =>
        `<span>${dot(person)}${esc(person)} ${money(v)}</span>`).join('')}</div>
    </div>`;
  }).join('')}
  <h2 class="section">${L.weekly}</h2>
  <div class="card">${weeks.map(([date, v]) => `
    <div class="week-row"><span class="date num">${esc(date)}</span>
      ${bar(v, maxWeek, 'var(--gold)')}<span class="amt num">${money(v)}</span></div>`).join('')}
  </div>`;
}

function render() {
  const L = t();
  document.documentElement.lang = S.lang === 'en' ? 'en' : 'zh-Hant';
  $('#topSub').textContent = `${L.totalDiscount} · ${L.face} ${money(faceOf(grandTotal()))}`;
  $('#topTotal').textContent = money(grandTotal());
  $('#shareBtn').textContent = `👤 ${S.group ? S.group.name : L.share}`;
  $('#langZh').classList.toggle('on', S.lang === 'zh');
  $('#langEn').classList.toggle('on', S.lang === 'en');
  $('#tabBar').innerHTML = ['calc', 'balance', 'records', 'stats'].map(tab =>
    `<button type="button" class="${S.tab === tab ? 'on' : ''}" data-act="tab" data-value="${tab}">${L.tabs[tab]}</button>`).join('');
  const view = $('#view');
  const priceFocused = document.activeElement?.id === 'priceInput';
  view.innerHTML = { calc: calcView, balance: balanceView, records: recordsView, stats: statsView }[S.tab]();
  const input = $('#priceInput');
  if (input) {
    input.addEventListener('input', () => {
      S.price = input.value;
      S.confirming = false;
      render();
    });
    if (priceFocused) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
}

// ---------- modal: record form / sharing / import ----------
function openModal(html) {
  $('#modalBody').innerHTML = html;
  $('#modal').classList.remove('hidden');
}
const closeModal = () => $('#modal').classList.add('hidden');
$('#modalClose').onclick = closeModal;
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

function recordForm(rec) {
  const L = t();
  const isNew = !rec;
  const r = rec || { date: new Date().toLocaleDateString('en-CA'), person: 'Pman', channel: null, discount: '' };
  openModal(`
    <h2>${isNew ? L.addRecord.replace('＋ ', '') : L.editRecord}</h2>
    <div class="field"><label>${L.date}</label>
      <input id="f-date" type="date" value="${esc(r.date)}"></div>
    <div class="field"><label>${L.who}</label>
      <select id="f-person">${[...PERSONS, '未標示'].map(p =>
        `<option ${p === r.person ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
    <div class="field"><label>${L.channel}</label>
      <select id="f-channel"><option value="">${L.noChannel}</option>${CHANNELS.map(c =>
        `<option ${c === r.channel ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
    <div class="field"><label>${L.discountAmt}</label>
      <input id="f-discount" class="num" type="number" inputmode="decimal" min="0"
        placeholder="100" value="${esc(r.discount)}">
      <p class="hint num" id="f-preview"></p></div>
    <p class="error hidden" id="f-error"></p>
    <div class="btn-row">
      <button type="button" class="btn-outline" id="f-cancel">${L.cancel}</button>
      <button type="button" class="primary" id="f-save" style="margin:0">${L.save}</button>
    </div>
    ${isNew ? '' : `<div id="f-delete-zone">
      <button type="button" class="delete-link" id="f-delete">${L.del}</button></div>`}`);
  const preview = () => {
    const v = parseFloat($('#f-discount').value);
    $('#f-preview').textContent = v > 0
      ? `${L.face} ${money(faceOf(v))} · ${L.actual} ${money(actualOf(v))}` : '';
  };
  $('#f-discount').addEventListener('input', preview);
  preview();
  $('#f-cancel').onclick = closeModal;
  $('#f-save').onclick = async () => {
    const discount = parseFloat($('#f-discount').value);
    if (!(discount > 0)) {
      const e = $('#f-error');
      e.textContent = L.errDiscount;
      e.classList.remove('hidden');
      return;
    }
    await opSaveRecord({
      id: r.id || uid(), _new: isNew,
      date: $('#f-date').value || r.date,
      person: $('#f-person').value,
      channel: $('#f-channel').value || null,
      discount,
      ...(r.sourceId ? { sourceId: r.sourceId } : {}),
    });
    closeModal();
    render();
  };
  if (!isNew) {
    $('#f-delete').onclick = () => {
      $('#f-delete-zone').innerHTML = `
        <p class="error">${L.confirmDelete}</p>
        <div class="btn-row">
          <button type="button" class="btn-outline" id="f-del-cancel">${L.cancel}</button>
          <button type="button" class="danger" id="f-del-yes">${L.del}</button>
        </div>`;
      $('#f-del-cancel').onclick = () => recordForm(rec);
      $('#f-del-yes').onclick = async () => {
        await opDeleteRecord(r.id);
        closeModal();
        render();
      };
    };
  }
}

const friendlyAuthError = e => ({
  'auth/invalid-credential': 'Wrong email or password. 電郵或密碼不正確。',
  'auth/email-already-in-use': 'That email already has an account — sign in instead. 此電郵已註冊，請直接登入。',
  'auth/weak-password': 'Password needs at least 6 characters. 密碼最少 6 位。',
  'auth/invalid-email': 'That email looks invalid. 電郵格式不正確。',
}[e.code] || e.message);

function importSectionHtml() {
  const L = t();
  return `<h2 style="margin-top:24px">${L.importTitle}</h2>
    <p class="hint">${L.importHint}</p>
    <button type="button" class="secondary" id="importBtn">${L.importBtn}</button>
    <button type="button" class="secondary" id="exportBtn">${L.exportBtn}</button>
    <p class="error hidden" id="importError"></p>`;
}
function wireImportSection() {
  $('#importBtn').onclick = () => $('#importFile').click();
  $('#exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(
      { balances: S.data.balances, usage: S.data.records }, null, 2)],
      { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'voucher-record-export.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
}

function shareModal() {
  const L = t();
  if (!isConfigured) {
    openModal(`<h2>${L.share}</h2><p class="hint">${L.localMode}</p>${importSectionHtml()}`);
    wireImportSection();
    return;
  }
  if (!S.user) {
    openModal(`<h2>${L.signInShare}</h2><p class="hint">${L.shareHint}</p>
      <div class="field"><input id="a-name" type="text" placeholder="${L.name}" autocomplete="name"></div>
      <div class="field"><input id="a-email" type="email" placeholder="${L.email}" autocomplete="email"></div>
      <div class="field"><input id="a-pw" type="password" placeholder="${L.password}" autocomplete="current-password"></div>
      <p class="error hidden" id="a-error"></p>
      <button type="button" class="primary" id="a-login">${L.login}</button>
      <button type="button" class="secondary" id="a-register">${L.register}</button>
      ${importSectionHtml()}`);
    const run = fn => async () => {
      try {
        await fn($('#a-name').value.trim(), $('#a-email').value.trim(), $('#a-pw').value);
      } catch (e) {
        const el = $('#a-error');
        el.textContent = friendlyAuthError(e);
        el.classList.remove('hidden');
      }
    };
    $('#a-login').onclick = run((n, e, p) => S.sharing.login(e, p));
    $('#a-register').onclick = run((n, e, p) => S.sharing.register(n, e, p));
    wireImportSection();
    return;
  }
  if (!S.group) {
    openModal(`<h2>${esc(S.user.name)}</h2><p class="hint">${L.createGroupHint}</p>
      <div class="field"><input id="g-name" type="text" placeholder="${L.groupName}"></div>
      <button type="button" class="primary" id="g-create">${L.createGroup}</button>
      <div class="field" style="margin-top:16px">
        <input id="g-code" type="text" placeholder="${L.inviteCode}" autocomplete="off"></div>
      <button type="button" class="secondary" id="g-join">${L.joinGroup}</button>
      <p class="error hidden" id="g-error"></p>
      <button type="button" class="secondary" id="a-logout">${L.logout}</button>
      ${importSectionHtml()}`);
    const fail = e => {
      const el = $('#g-error');
      el.textContent = e.message;
      el.classList.remove('hidden');
    };
    $('#g-create').onclick = () => S.sharing.createGroup($('#g-name').value.trim()).catch(fail);
    $('#g-join').onclick = () => S.sharing.joinGroup($('#g-code').value).catch(fail);
    $('#a-logout').onclick = () => S.sharing.logout();
    wireImportSection();
    return;
  }
  const members = Object.values(S.group.members || {}).join(', ');
  openModal(`<h2>${esc(S.group.name)}</h2>
    <p class="hint">${L.shareCodeHint}</p>
    <div class="invite-code num">${esc(S.group.inviteCode || '')}</div>
    <button type="button" class="primary" id="g-copy">${L.copyCode}</button>
    <button type="button" class="secondary" id="g-share">${L.shareCode}</button>
    <p class="hint">${L.members}：${esc(members || S.user.name)}</p>
    <p class="hint">${L.signedInAs}：${esc(S.user.email)}</p>
    <button type="button" class="secondary" id="a-logout">${L.logout}</button>
    ${importSectionHtml()}`);
  $('#g-copy').onclick = () =>
    navigator.clipboard.writeText(S.group.inviteCode).then(() => toast(L.codeCopied));
  $('#g-share').onclick = async () => {
    const text = `${L.inviteCode}: ${S.group.inviteCode} · ${location.href}`;
    if (navigator.share) await navigator.share({ title: '消費券紀錄', text }).catch(() => {});
    else navigator.clipboard.writeText(text).then(() => toast(L.codeCopied));
  };
  $('#a-logout').onclick = () => S.sharing.logout();
  wireImportSection();
}

$('#importFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  const L = t();
  try {
    const parsed = parseImport(JSON.parse(await file.text()));
    const plan = importPlan(S.data.records, parsed);
    if (!confirm(L.importConfirm(plan.summary))) return;
    const addRecords = plan.addRecords.map(r => ({ ...r, id: r.sourceId || uid() }));
    if (S.shared) {
      await S.sharing.importData({ setBalances: plan.setBalances, addRecords });
    } else {
      for (const b of plan.setBalances) {
        const i = S.data.balances.findIndex(x =>
          x.person === b.person && x.channel === b.channel && x.denom === b.denom);
        if (i >= 0) S.data.balances[i] = b; else S.data.balances.push(b);
      }
      S.data.records.push(...addRecords);
      saveLocal();
    }
    closeModal();
    toast(L.importDone(plan.summary));
    render();
  } catch (err) {
    const el = $('#importError');
    if (el) {
      el.textContent = L.importFail + err.message;
      el.classList.remove('hidden');
    } else toast(L.importFail + err.message);
  }
});

// ---------- events ----------
document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const { act, value, denom, id } = btn.dataset;
  const v = value === '' ? null : value;
  try {
    if (act === 'tab') { S.tab = value; S.confirming = false; render(); }
    else if (act === 'scopePerson') { S.scopePerson = v; S.confirming = false; render(); }
    else if (act === 'scopeChannel') { S.scopeChannel = v; S.confirming = false; render(); }
    else if (act === 'balPerson') { S.balPerson = value; render(); }
    else if (act === 'balChannel') { S.balChannel = value; render(); }
    else if (act === 'clearPrice') { S.price = ''; S.confirming = false; render(); }
    else if (act === 'inc' || act === 'dec') {
      const d = Number(denom);
      await opSetBalance(S.balPerson, S.balChannel, d,
        balanceOf(S.balPerson, S.balChannel, d) + (act === 'inc' ? 1 : -1));
      render();
    }
    else if (act === 'confirmUse') { S.confirming = true; render(); }
    else if (act === 'cancelUse') { S.confirming = false; render(); }
    else if (act === 'doUse') {
      const m = matchCombination(S.data.balances, parseFloat(S.price),
        { person: S.scopePerson, channel: S.scopeChannel });
      if (m.items.length) await opUseCombination(m.items);
    }
    else if (act === 'undoUse') await opUndoCombination();
    else if (act === 'addRecord') recordForm(null);
    else if (act === 'editRecord') {
      const rec = S.data.records.find(r => String(r.id) === id);
      if (rec) recordForm(rec);
    }
  } catch (err) {
    notice(err.message);
  }
});
$('#shareBtn').onclick = shareModal;
const setLang = lang => {
  S.lang = lang;
  localStorage.setItem('voucher-lang', lang);
  render();
};
$('#langZh').onclick = () => setLang('zh');
$('#langEn').onclick = () => setLang('en');

// ---------- init ----------
render();
if (isConfigured) {
  initSharing(
    state => {
      S.user = state.user;
      S.group = state.group;
      if (!state.group && S.shared) {
        S.shared = false;
        S.data = loadLocal();
      }
      render();
      if (!$('#modal').classList.contains('hidden')) shareModal();
    },
    data => {
      if (data) {
        S.shared = true;
        S.data = { balances: data.balances, records: data.records };
      } else if (S.shared) {
        S.shared = false;
        S.data = loadLocal();
      }
      render();
    },
  ).then(s => { S.sharing = s; })
    .catch(e => notice(t().sharingUnavailable + e.message));
}
