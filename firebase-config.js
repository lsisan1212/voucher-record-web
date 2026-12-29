// Firebase web config for project voucher-record-web (Spark plan).
// This config is a public identifier, not a secret; data access is
// controlled by Firebase Authentication + firestore.rules (group members only).
export const firebaseConfig = {
  apiKey: 'AIzaSyCOUF2p67LiOOX9oDgKD1-1rRrjypyaUrE',
  authDomain: 'voucher-record-web.firebaseapp.com',
  projectId: 'voucher-record-web',
  storageBucket: 'voucher-record-web.firebasestorage.app',
  messagingSenderId: '915624978749',
  appId: '1:915624978749:web:883c2fd734c378f6413d54',
};
export const isConfigured = !firebaseConfig.apiKey.includes('PLACEHOLDER');
