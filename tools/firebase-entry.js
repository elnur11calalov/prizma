// Firebase JS SDK-dan yalnız lazım olan funksiyalar — esbuild ilə www/vendor/firebase.js-ə yığılır.
// Yeniləmək üçün: npm run vendor
export { initializeApp, getApps } from 'firebase/app';
export {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  onAuthStateChanged,
  signOut,
  deleteUser,
  connectAuthEmulator,
} from 'firebase/auth';
// Firestore Lite: REST əsaslı, kiçik; oflayn növbəni öz sinxron mühərrikimiz idarə edir
export {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  runTransaction,
  serverTimestamp,
  deleteField,
  documentId,
  getCount,
} from 'firebase/firestore/lite';
// Anonim istifadə statistikası (Google Analytics for Firebase) — www/js/services/analytics.js
export {
  isSupported as analyticsSupported,
  initializeAnalytics,
  logEvent,
  setUserProperties,
  setAnalyticsCollectionEnabled,
} from 'firebase/analytics';
