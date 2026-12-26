# Kuboland — Claude Code üçün qeydlər

Oyunun təsviri və quruluşu: `README.md`. Sinxron qaydaları: `docs/SYNC.md`.
İstifadəçi ilə Azərbaycan dilində danış.

Oyunun adı **Kuboland**-dır (2026-12-dək "Prizma" idi: Play-də eyni adlı oyun çıxdı). Köhnə ad yalnız texniki
yerlərdə qalır və **dəyişdirilməməlidir**: paket `az.prizma.blockpuzzle`, sayt ünvanı `/prizma/`, `prizma.*` yaddaş
açarları, `prizma:daily:v1:` toxumu, `PRIZMA_*` dəyişənləri, `prizma-upload.jks`. Dəyişsə, saxlanan oyunlar, linklər
və ya Play yeniləmələri sınar. "Prizma" həm də bir temanın, səs paketinin və Səyahət dünyasının adıdır.

## Budaqlar və veb versiya (vacib)

- Hər sessiya öz budağına (`ccr-...`, `claude/...`) push edə bilər — bu normaldır.
- `.github/workflows/sync-main.yml` hər push-dan sonra **unit testləri işlədir və budağı avtomatik `main`-ə
  birləşdirir**, repozitoriyanın əsas budağını da `main`-ə çatdırır və veb versiyanı
  (https://elnur11calalov.github.io/prizma/) yenidən yerləşdirir. Əllə `main`-ə birləşdirmək lazım deyil.
- **Sessiyanın əvvəlində** işə başlamazdan qabaq ən yeni kodu götür:
  `git fetch origin main && git merge --no-edit origin/main`
  (başqa sessiyaların işi itməsin və avtomatik birləşdirmədə toqquşma olmasın).
- Avtomatik birləşdirmə toqquşma (konflikt) səbəbindən dayanarsa: budağa `origin/main`-i birləşdir,
  toqquşmanı həll et, testləri işlət, yenidən push et.

## Testlər

- `npm test` — unit testlər (push-dan əvvəl mütləq; uğursuzdursa `main`-ə heç nə düşmür).
- `npm run test:rules` — Firestore qaydaları (emulyator, Java 21); `firebase/firestore.rules` dəyişəndə.
- `npm run test:e2e` — iki cihazlı uçdan-uca test (emulyator + Chromium); sinxron/hesab dəyişəndə.
- Səyahət səviyyələri (`www/js/levels.js`, `adventure.js`, `generator.js`) dəyişəndə gediş limitlərini yenidən
  kalibrlə: `node tools/calibrate-levels.mjs` (`www/js/levels-data.js`-i yazır, əllə dəyişmə).

## Qaydalar

- Bütün yeni mətnlər `www/js/i18n.js`-ə 4 dildə (az, en, tr, ru) eyni açarlarla əlavə olunur (test yoxlayır).
- Yeni JS faylı əlavə edəndə `www/sw.js`-dəki `ASSETS` siyahısına da əlavə et (oflayn rejim).
- Firestore qaydaları dəyişəndə istifadəçiyə konsolda **Publish** etməyi xatırlat.
- Gizli açar, keystore, `google-services.json` repoya düşməməlidir.
