// Firebase auth + invite-code group sharing (same pattern as qr-barcode-web /
// baby-record-web). Loaded lazily; when firebase-config.js is still a
// placeholder, nothing here runs and the app stays in local mode.
import { firebaseConfig, isConfigured } from './firebase-config.js';
import { makeInviteCode, normalizeInviteCode, balanceKey } from './logic.js';

export { isConfigured };

let fb = null;
async function load() {
  if (fb) return fb;
  const base = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const [appM, authM, fsM] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-auth.js'),
    import(base + 'firebase-firestore.js'),
  ]);
  const app = appM.initializeApp(firebaseConfig);
  fb = { ...authM, ...fsM, auth: authM.getAuth(app), db: fsM.getFirestore(app) };
  return fb;
}

// state: { user:{uid,name,email}|null, group:{id,name,inviteCode,memberIds,members}|null }
// onChange(state) fires on auth/group changes; shared data via
// onData({balances, records}) or onData(null) when not in a group.
export async function initSharing(onChange, onData) {
  const f = await load();
  let unsub = [];
  const state = { user: null, group: null };
  const emit = () => onChange({ ...state });
  const stopData = () => { unsub.forEach(u => u()); unsub = []; };

  f.onAuthStateChanged(f.auth, async u => {
    stopData();
    state.group = null;
    if (!u) { state.user = null; onData(null); emit(); return; }
    state.user = { uid: u.uid, name: u.displayName || u.email.split('@')[0], email: u.email };
    emit();
    const profile = await f.getDoc(f.doc(f.db, 'users', u.uid)).catch(() => null);
    const groupId = profile?.exists() ? profile.data().groupId : null;
    if (!groupId) { onData(null); emit(); return; }
    subscribe(groupId);
  });

  function subscribe(groupId) {
    stopData();
    const data = { balances: [], records: [] };
    unsub.push(f.onSnapshot(f.doc(f.db, 'groups', groupId), s => {
      state.group = s.exists() ? { id: s.id, ...s.data() } : null;
      emit();
    }, () => { state.group = null; emit(); }));
    unsub.push(f.onSnapshot(
      f.collection(f.db, 'groups', groupId, 'balances'),
      snap => { data.balances = snap.docs.map(d => d.data()); onData({ ...data }); },
      () => onData(null),
    ));
    unsub.push(f.onSnapshot(
      f.collection(f.db, 'groups', groupId, 'records'),
      snap => { data.records = snap.docs.map(d => ({ id: d.id, ...d.data() })); onData({ ...data }); },
      () => onData(null),
    ));
  }

  const groupRef = () => {
    if (!state.user || !state.group) throw new Error('Sign in and join a group first.');
    return state.group.id;
  };
  const balanceDoc = (gid, b) =>
    f.doc(f.db, 'groups', gid, 'balances', balanceKey(b.person, b.channel, b.denom));
  const recordDoc = (gid, id) => f.doc(f.db, 'groups', gid, 'records', id);

  return {
    get state() { return state; },
    async register(name, email, password) {
      const cred = await f.createUserWithEmailAndPassword(f.auth, email, password);
      if (name) await f.updateProfile(cred.user, { displayName: name });
      await f.setDoc(f.doc(f.db, 'users', cred.user.uid),
        { name: name || email.split('@')[0], email, groupId: null }, { merge: true });
    },
    async login(email, password) {
      await f.signInWithEmailAndPassword(f.auth, email, password);
    },
    async logout() { await f.signOut(f.auth); },
    async createGroup(name) {
      const u = state.user;
      const code = makeInviteCode();
      const ref = await f.addDoc(f.collection(f.db, 'groups'), {
        name: name || '消費券紀錄', inviteCode: code,
        memberIds: [u.uid], members: { [u.uid]: u.name },
        createdBy: u.uid, createdAt: f.serverTimestamp(),
      });
      await f.setDoc(f.doc(f.db, 'inviteCodes', code), { groupId: ref.id });
      await f.setDoc(f.doc(f.db, 'users', u.uid), { groupId: ref.id }, { merge: true });
      subscribe(ref.id);
    },
    async joinGroup(rawCode) {
      const u = state.user;
      const code = normalizeInviteCode(rawCode);
      if (!code) throw new Error('Enter an invite code.');
      const inv = await f.getDoc(f.doc(f.db, 'inviteCodes', code));
      if (!inv.exists()) throw new Error('Invite code not found. Check and try again.');
      const groupId = inv.data().groupId;
      await f.updateDoc(f.doc(f.db, 'groups', groupId), {
        memberIds: f.arrayUnion(u.uid), [`members.${u.uid}`]: u.name,
      });
      await f.setDoc(f.doc(f.db, 'users', u.uid), { groupId }, { merge: true });
      subscribe(groupId);
    },
    // ---- shared data ops ----
    async setBalance(b) {
      await f.setDoc(balanceDoc(groupRef(), b), b);
    },
    async addRecord(rec) {
      const { id, ...data } = rec;
      await f.setDoc(recordDoc(groupRef(), id), data);
    },
    async updateRecord(rec) {
      const { id, ...data } = rec;
      await f.setDoc(recordDoc(groupRef(), id), data);
    },
    async deleteRecord(id) {
      await f.deleteDoc(recordDoc(groupRef(), id));
    },
    // Deduct combination + add its records in one batch.
    async useCombination(newBalances, records) {
      const gid = groupRef();
      const batch = f.writeBatch(f.db);
      for (const b of newBalances) batch.set(balanceDoc(gid, b), b);
      for (const rec of records) {
        const { id, ...data } = rec;
        batch.set(recordDoc(gid, id), data);
      }
      await batch.commit();
    },
    async revertCombination(restoredBalances, recordIds) {
      const gid = groupRef();
      const batch = f.writeBatch(f.db);
      for (const b of restoredBalances) batch.set(balanceDoc(gid, b), b);
      for (const id of recordIds) batch.delete(recordDoc(gid, id));
      await batch.commit();
    },
    // Import plan from logic.importPlan: set balances, add new records.
    async importData(plan) {
      const gid = groupRef();
      // Firestore batches cap at 500 writes; chunk to stay safe.
      const writes = [
        ...plan.setBalances.map(b => ['set', balanceDoc(gid, b), b]),
        ...plan.addRecords.map(rec => {
          const { id, ...data } = rec;
          return ['set', recordDoc(gid, id), data];
        }),
      ];
      for (let i = 0; i < writes.length; i += 400) {
        const batch = f.writeBatch(f.db);
        for (const [, ref, data] of writes.slice(i, i + 400)) batch.set(ref, data);
        await batch.commit();
      }
    },
  };
}
