// Firebase veb konfiqurasiyası.
// Bu, GİZLİ AÇAR DEYİL: hər veb/mobil tətbiqin içində açıq şəkildə yayılır.
// Məlumatın təhlükəsizliyini firebase/firestore.rules (Security Rules) təmin edir.
// Tövsiyə: Google Cloud Console-da bu açarı domen/paket adı ilə məhdudlaşdırın.
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCdaaiT_TBcLv9yItOrdqud_ZRCW1v6lL8',
  authDomain: 'block-puzzle-claude.firebaseapp.com',
  projectId: 'block-puzzle-claude',
  storageBucket: 'block-puzzle-claude.firebasestorage.app',
  messagingSenderId: '554732114297',
  appId: '1:554732114297:web:ba941aeb827dae9e41dfa8',
  // Google Analytics: "Prizma Web" axını (Firebase → Project settings → Integrations → Google Analytics).
  // Statistika birbaşa gtag.js ilə göndərilir — services/analytics.js
  measurementId: 'G-PV8WNXLK69',
};
