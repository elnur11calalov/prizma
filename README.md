# 💎 KUBOLAND — Blok Partlatma Oyunu

**Kuboland is a free block puzzle game played on an 8×8 board.** Drag three pieces at a time, fill rows and
columns, and they burst. No timer, works offline, in English, Azerbaijani, Turkish and Russian.
[Play in browser](https://elnur11calalov.github.io/kuboland/) ·
[About the game](https://elnur11calalov.github.io/kuboland/en/) ·
[Oyun haqqında](https://elnur11calalov.github.io/kuboland/az/)

Parıltılı, axıcı və "bir oyun da oynayım" hissi yaradan **8×8 blok partlatma** mobil oyunu.
Fiqurları taxtaya sürüşdür, sıraları və sütunları doldur — partlasınlar! Seriya qur, rekord vur.

> Android tətbiqi (APK), iOS layihəsi və oflayn işləyən veb-tətbiq (PWA) — hamısı eyni koddan.

---

## ✨ Xüsusiyyətlər

### Oynanış
- **8×8 taxta, hər dəfə 3 fiqur** — 39 müxtəlif fiqur (xətlər, kvadratlar, L, T, S, böyük künclər…)
- **Ağıllı generator** — hər dəstin həll yolu olduğunu yoxlayır (ədalətli oyun), taxta dolduqca "xilasedici" kiçik fiqurlar verir, xətt təmizləmə fürsətləri yaradır, xal artdıqca çətinliyi yavaş-yavaş artırır
- **Seriya (kombo) sistemi** — ard-arda təmizləmələr vurğu ilə artır (x1.5, x2, x2.5…); seriya 3 boş gedişə dözür (HUD-da 3 nöqtə)
- **Çoxxətli bonuslar**, **"Təmiz taxta"** (+1500), canlı **"Yeni rekord!"** bildirişi
- **Önizləmə** — fiqur sürüşdürülərkən harada düşəcəyi və hansı xətlərin partlayacağı parıldayır
- **Bağışlayan yerləşdirmə** — barmaq dəqiq olmasa da, ən yaxın uyğun xanaya "maqnit kimi" yapışır
- Fiqur barmağın **üstündə** görünür (barmaq onu örtmür)
- **Gücləndiricilər:** Geri al, Bomba (3×3 partlayış), Yenilə
- **İkinci şans** — oyun bitəndə bir dəfə davam (gündə 1 pulsuz)
- **Avtomatik yaddaş** — tətbiqdən çıxsan belə oyun qaldığı yerdən davam edir

### Görüntü və hiss
- Canvas mühərriki, əvvəlcədən hazırlanmış (keşlənmiş) spritlar — 60 FPS
- Parıltı, işıq şüaları, şok dalğaları, **sıçrayan muncuqlar**, qığılcımlar, ulduzlar, konfeti
- Təmizlənmə dalğası fiqurun düşdüyü yerdən ətrafa yayılır
- Ekran silkələnməsi (böyük partlayışlarda), xal sayğacının "sıçraması"
- **14 tema / 14 blok üslubu — hər temanın öz bloku və palitrası:** daş, muncuq, neon, konfet, damcı (Okean), retro zolaq (Gün batımı), cəvahir (Kral), yarpaq (Meşə), şüşə (Şimal işığı), piksel (Arkada), maqma (Vulkan), ləçək (Sakura), buz (Şaxta), kosmos (Qalaktika); `tests/themes.test.mjs` təkrarı qadağan edir

### Səs və titrəşim
- Bütün səslər **real vaxtda sintez olunur** (Web Audio) — heç bir səs faylı yoxdur
- Seriya artdıqca tonu yüksələn ahəngdar (pentatonik) zəng səsləri
- Sakit, generativ fon musiqisi (hər dəfə fərqli)
- **Haptik titrəşim:** götürmə, yerləşdirmə, partlama, seriya, bomba — hər biri öz "hissi" ilə
  (mobil tətbiqdə Capacitor Haptics, brauzerdə Vibration API)

### Davamlı oynamaq motivasiyası
- **Gündəlik hədiyyə** (7 günlük artan mükafat zənciri)
- **3 gündəlik tapşırıq** (ana menyuda irəliləyiş göstərilir)
- **Səviyyə / XP sistemi**, səviyyə artdıqca kristal mükafatı
- **Kristallar** — tema, gücləndirici və ikinci şans üçün
- Oyun sonunda "Rekorda cəmi X xal qaldı!" motivasiyası, böyük **"YENİDƏN OYNA"** düyməsi
- Ətraflı statistika

### Performans (uzun oyunda donmama)
- Hissəciklər üçün **sıfır-zibil** (struct-of-arrays, obyekt hovuzu) sistemi
- Render dövrü yalnız animasiya olanda işləyir → batareyaya qənaət
- Zəif cihazlarda avtomatik keyfiyyət endirmə (FPS monitoru)
- Arxa plana keçəndə səs dayanır, oyun yaddaşa yazılır
- Test: 1500 gedişlik avtomatik oyun — xəta yoxdur, yaddaş sabit (~5 MB), hər gediş < 4 ms

### Hesab və bulud (Firebase)
- **Google ilə giriş** (məcburi deyil) və ya **qonaq** kimi oynamaq — oyun internetsiz tam işləyir
- **Bulud sinxronu** fonda: rekord, kristallar, temalar, XP/səviyyə, statistika, gündəlik hədiyyə və tapşırıqlar
- Çox cihaz: hər cihazın qazancı/xərci itmədən birləşir (qaydalar: [docs/SYNC.md](docs/SYNC.md))
- Qonaq irəliləyişi girişdə itmir; hesabda da irəliləyiş varsa seçim: hesabdakı / cihazdakı / birləşdir
- **Profil:** ad, 34 oyun daxili avatar (`avatars.js`: Qəhrəmanlar, Şəhər, Gələcək, Vəhşi, Güc və idman; əfsanəvilər 5/8/10/15/20-ci səviyyədə açılır) və ya Google şəkli, səviyyə/XP, statistika, çıxış, **hesabı silmə**
- Firestore Security Rules + liderbord üçün anti-fırıldaq yoxlamaları (`firebase/firestore.rules`)
- Quraşdırma: [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md)

### Liderbord və statistika
- **Liderbord:** "Bu ay" (UTC), "Hər zaman" və **Dostlar** — ilk 50, sənin yerin (siyahıdan kənardasansa da)
- **Dost kodu** (7 simvol): kopyala / paylaş, dostunun kodunu əlavə et; dostlar siyahısında rekordlar müqayisə olunur
- Rekord oyun bitəndə avtomatik göndərilir (internet yoxdursa növbədə qalır); ad/avatar dəyişəndə liderbordda da yenilənir
- Qonaqlar liderbordu görür, yazmaq üçün Google hesabı lazımdır
- Sadə anti-fırıldaq: gediş başına xal, oyun müddəti və xətt sayı limitləri Security Rules-da (seriya vurğusu x5-də dayanır)
- **Geniş statistika** (Profil → Statistika): son 30 oyunun qrafiki, ümumi / rekordlar / oyun tərzi göstəriciləri
- Aşağı menyu: Tapşırıqlar · Temalar · Liderbord · Profil (Statistika və Ayarlar Profildən açılır)
- Ana menyu hər ekran hündürlüyünə sığır: məzmun daşırsa, mərhələ-mərhələ yığcamlaşır (`ui.fitHome`)

### Gündəlik çağırış və uğurlar
- **Gündəlik çağırış:** tarixə (UTC) görə toxum — bu gün **hamı eyni fiqur ardıcıllığını** alır
  (generator lövhədən asılı deyil, deterministikdir); ayrıca "Bu gün" liderbordu; gücləndirici və
  dirçəliş yoxdur (bərabər şərait); bitirəndə +20 kristal bonus
- **Gündə yalnız 1 cəhd (hesab üzrə):** cəhd başlayan an qeyd olunur və buluda gedir — yenidən başlamaq,
  başqa cihazda ikinci dəfə oynamaq olmur; yarımçıq oyun davam etdirilir; sonra düymə nəticəni və növbəti
  çağırışa qalan vaxtı göstərir. Liderborda da gündə bir nəticə yazılır (Security Rules)
- **Uğurlar** (Profil → Uğurlar): 15 qrup, 54 səviyyə (bürünc → gümüş → qızıl → almaz), təyinatlar
  `config.js`-də (`ACHIEVEMENT_GROUPS`; Mərhələ 4 ilə 15 qrup, 54 səviyyə); hər qrupun öz rəngi və ikonu, medallar, "Hamısını al",
  yeni uğur açılanda yuxarıdan medal lövhəsi; kristal + XP mükafatı; cihazlar arasında sinxron

### Yeni məzmun (Mərhələ 4) — Kolleksiya: Temalar · Lövhə · Effekt · Səslər
- **14 tema, 14 blok üslubu:** yeni — Meşə, Şimal işığı (şüşə), Arkada (piksel / 8-bit), Vulkan, Sakura,
  Buz (şüşə), Qalaktika (neon); kristalla açılır, hesaba sinxronlaşır
- **Canlı atmosfer:** hər temanın fonunda öz animasiyası — qar, sakura ləçəkləri, közlər, atəşböcəkləri,
  aurora lentləri, neon üfüq şəbəkəsi, piksellər, qabarcıqlar, qızıl toz, axan ulduzlar (yalnız GPU
  transform/opacity; pəncərə açıqkən dayanır, "Az animasiya" rejimində söndürülür)
- **9 lövhə görünüşü** (istənilən tema ilə birləşir): Tema, Şüşə, Taxta, Neon şəbəkə, Mərmər, Buz, Polad,
  Kosmos, Kral qızılı — hamısı prosedural çəkilir (fayl yoxdur), bir dəfə keşlənir
- **9 xətt təmizləmə effekti** (`effects.js`): Klassik, Konfeti, Qabarcıqlar, Ləçəklər, Piksellər, Ürəklər,
  Alov, Ulduz tozu, Fişəng — 5 yeni hissəcik növü (ürək, alov, qabarcıq, ləçək, piksel)
- **8 səs paketi**: Kuboland, Kristal, Musiqi qutusu (vals), Tropik (marimba), Arkada 8-bit, Zen (koto + taiko),
  Kosmos (FM sintez), Retro dalğa — hər paketin öz aləti, gamması, yerləşdirmə səsi, təmizləmə naxışı,
  parıltı/zərbə səsi, seriya səsi və **fon musiqisi** var (paketlər bir-birinə bənzəməsin — spektr ölçüsü ilə yoxlanıb);
  hamısı Web Audio ilə sintez olunur; paketlər arası həcm OfflineAudioContext ilə ölçülüb balanslaşdırılıb
- **Almadan əvvəl önizləmə:** böyük səhnə (tema + lövhə + bloklar), effektlər canlı oynayır, səslər "Dinlə"
- **Həftəlik tapşırıqlar** (Tapşırıqlar → Həftəlik): hər bazar ertəsi 5 yeni tapşırıq, böyük mükafatlar;
  hamısı alınanda **həftəlik sandıq** (100 kristal + gücləndiricilər); gündəlik tapşırıqlarla qarışmır
- Fasilə menyusunda **Qrafika** — oyun zamanı görünüşü (temanı) dəyişmək

### Səyahət (səviyyələr xəritəsi)
- **8 dünya × 15 səviyyə = 120 səviyyə**, hər dünyanın öz teması: Kuboland vadisi, Mirvari sahili, Buz zirvəsi,
  Sakura bağı, Neon şəhər, Vulkan, Şimal işığı, Qalaktika; 5 və 10-cu səviyyələr **çətin**, 15-ci **boss**
- **Hədəflər:** xal, xətt, rəngli **kristal** (bəzi fiqurlar kristalla gəlir), **buz** (2 zərbə: çatlayır → sınır),
  **daş**, geri sayan **bomba** (sıfıra çatmamış xəttini təmizlə); boss səviyyələrində 2-3 hədəf birlikdə
- **Gediş limiti və 3 ulduz:** ulduzlar qənaət olunan gedişlərə görədir; qələbədə qalan gedişlər fişənglə bonus xala çevrilir
- Yeni mexanika ilk dəfə gələndə səviyyə onu tək başına və ipucu ilə öyrədir
- **Mükafatlar:** səviyyə kristalı, hər 20 ulduzda **ulduz sandığı**, dünya bitəndə kolleksiya elementi
  (lövhə görünüşü və ya effekt) + kristal
- **Xilasetmə:** +5 gediş / yeni fiqurlar / bombanı söndür (kristalla); gücləndiricilər işləyir; yarımçıq səviyyə yadda qalır
- **Ədalətli çətinlik:** səviyyələr deterministik generatorla yaranır (`levels.js`), gediş limitləri **bot ilə kalibrlənib**:
  `node tools/calibrate-levels.mjs` hər səviyyəni 28 dəfə oynayır, çətin çıxanı yüngülləşdirir və `levels-data.js`-i yazır;
  test hər səviyyənin limit daxilində keçilə bildiyini yoxlayır
- Ulduzlar, sandıqlar və dünya mükafatları cihazlar arasında sinxronlaşır; uğur "Səyyah", gündəlik/həftəlik tapşırıqlarda Səyahət

### Gələcək üçün hazırlıq
- `www/js/services/rewards.js` — bütün kristal/gücləndirici axını bir qatdan keçir;
  mükafatlı reklam (AdMob) və tətbiqdaxili alış üçün qoşulma yerləri qeyd olunub
- **Kristal iqtisadiyyatı:** oyun sonunda hər 1000 xal = 1 kristal; ümumən kristal az-az qazanılır ki, reklam, kristal paketi və abunəlik gələndə dəyərini
  saxlasın. Rəqəmlər `config.js`, `levels.js` və `adventure.js`-dədir; dəyişəndə `node tools/gem-economy.mjs`
  gündəlik qazancı göstərir, `tests/economy.test.mjs` həddi aşmağa qoymur

### Digər
- 4 dil: **Azərbaycan**, English, Türkçe, Русский (avtomatik təyin olunur)
- Kəsik/çentik (notch) dəstəyi, portret rejimi, planşet/üfüqi rejim
- Android "Geri" düyməsi dəstəyi, "Az animasiya" rejimi
- PWA — brauzerdən "Ana ekrana əlavə et" və tam oflayn işləmə

---

## 📱 Telefonda necə quraşdırmaq olar

### 1) Hazır APK (ən asan yol)
Hər `push`-dan sonra GitHub Actions avtomatik APK yığır:
1. Repozitoriyada **Actions → Android APK** bölməsinə keç
2. Son uğurlu işə (✅) daxil ol → aşağıda **Artifacts → `kuboland-apk`** faylını yüklə
3. Zip-i aç, `kuboland-debug.apk` faylını telefona köçür və quraşdır
   (lazım olsa "Naməlum mənbələrdən quraşdırma"ya icazə ver)

`v1.0.0` kimi teq (`git tag v1.0.0 && git push --tags`) yaratsan, APK avtomatik **Releases** bölməsinə də əlavə olunur.

### 2) Veb versiya (PWA)
`main` budağına birləşdirdikdən sonra: **Settings → Pages → Source: GitHub Actions** seç.
Oyun `https://<istifadəçi>.github.io/<repo>/` ünvanında açılacaq; telefonda **"Ana ekrana əlavə et"** — tətbiq kimi, oflayn işləyir.

### 3) Özün yığmaq

Tələblər: Node.js 22+, Android üçün Android Studio (JDK 21), iOS üçün Mac + Xcode.

```bash
npm install          # asılılıqlar
npm test             # məntiq testləri (sinxron, profil, adlar, i18n, gündəlik cəhd, həftəlik, səs paketləri)
npm run test:rules   # Firestore Security Rules testləri (emulyator, Java 21)
npm run test:e2e     # iki cihazlı uçdan-uca sinxron testi (emulyator + Chromium)
npm start            # brauzerdə: http://localhost:8765

# Android
npm run android      # Android Studio-da açır (oradan ▶ Run)
npm run apk          # və ya birbaşa APK: android/app/build/outputs/apk/debug/

# iOS (yalnız Mac-da)
npm run ios:init     # iOS layihəsini yarat (bir dəfə)
npm run ios          # Xcode-da açır
```

Google Play üçün imzalı reliz: Android Studio → **Build → Generate Signed App Bundle**.

---

## 🗂 Layihə quruluşu

```
www/                    ← oyunun özü (veb-tətbiq)
  index.html
  css/style.css
  js/
    main.js             giriş nöqtəsi, həyat dövrü, Capacitor inteqrasiyası
    game.js             oyun nəzarətçisi: toxunuş, xal, seriya, effektlər, yaddaş
    renderer.js         Canvas render mühərriki, blok üslubları, lövhə görünüşləri, sprit keşi
    effects.js          xətt təmizləmə effektlərinin hissəcik reseptləri
    levels.js           Səyahət: dünyalar və deterministik səviyyə generatoru
    levels-data.js      bot ilə kalibrlənmiş gediş limitləri (tools/calibrate-levels.mjs yaradır)
    adventure.js        Səyahət qaydaları: kristal, buz, daş, bomba, ulduzlar (saf funksiyalar)
    game-adv.js         Səyahət rejiminin oyun axını (qələbə, məğlubiyyət, xilasetmə, yaddaş)
    ui-journey.js       xəritə, səviyyə girişi, HUD, qələbə/məğlubiyyət pəncərələri
    preview.js          kolleksiya önizləmələri (səhnə, effektin canlı nümayişi)
    particles.js        yüksək performanslı hissəcik sistemi
    board.js            taxta məntiqi (bit-maskalar)
    generator.js        ağıllı fiqur generatoru (həll yoxlaması ilə)
    audio.js            səs sintezi + generativ musiqi
    haptics.js          titrəşim
    ui.js, icons.js     menyular, modallar, ikonlar (pəncərələr üst-üstə: alttakı heç vaxt sönmür — titrəmə yoxdur)
    avatars.js          34 avatar (SVG portretlər, qradiyentlər sənəddə bir dəfə)
    progress.js         kristallar, səviyyə, tapşırıqlar, gündəlik hədiyyə, statistika
    i18n.js             tərcümələr (az / en / tr / ru)
    config.js           fiqurlar, temalar, xal cədvəli
    profile-model.js    profil modeli (bu cihazın replikası + digər cihazlar)
    sync-merge.js       sinxron birləşdirmə qaydaları (CRDT)
    ui-profile.js       profil, avatar, giriş/çıxış, toqquşma pəncərəsi
    ui-social.js        liderbord, dostlar, geniş statistika (qrafik)
    social.js           liderbord/dost kodu köməkçiləri
    achievements.js     uğurların hesablanması (saf funksiyalar)
    auth-errors.js      giriş xətalarının kodları və məsləhətlər
    names.js            oyunçu adının yoxlanması
    firebase-config.js  Firebase veb konfiqurasiyası (gizli deyil)
    services/
      firebase.js       Firebase SDK-nın tənbəl yüklənməsi
      auth.js           Google ilə giriş (native + veb)
      cloud-sync.js     fon sinxronu, toqquşma, hesabın silinməsi
      rewards.js        mükafat/gəlir qatı (reklam və alış üçün hazır)
      leaderboard.js    liderbord, açıq profil, dost kodları, dostlar
      achievements.js   uğurların izlənməsi, bildiriş, mükafat
  vendor/firebase.js    yerli Firebase SDK (npm run vendor ilə yığılır)
  sw.js, manifest.webmanifest   ← PWA / oflayn
android/                ← Android layihəsi (Capacitor)
assets/                 ← ikon və açılış ekranı mənbələri
firebase/               ← Firestore Security Rules
docs/                   ← SYNC.md (sinxron qaydaları), FIREBASE_SETUP.md
tests/                  ← məntiq testləri (npm test), tests/rules — emulyator testləri (npm run test:rules)
.github/workflows/      ← APK yığma və GitHub Pages
```

## 🎮 Xal cədvəli

| Hərəkət | Xal |
|---|---|
| Hər yerləşdirilən blok | +1 |
| 1 / 2 / 3 / 4 / 5 xətt | 100 / 250 / 450 / 700 / 1000 |
| Təmiz taxta | +1500 |
| Seriya vurğusu | x1 → x1.5 → x2 → x2.5 … → x5 (ən çox) |

Şrift: [Nunito](https://github.com/googlefonts/nunito) (SIL Open Font License).

## Axtarış və süni intellekt üçün səhifələr

`tools/gen-site.mjs` 4 dildə "Kuboland haqqında" səhifəsi (`/az/`, `/en/`, `/tr/`, `/ru/`), `sitemap.xml` və ana səhifənin
JavaScript-siz təsvirini yaradır. `pages.yml` bunu yerləşdirmədən əvvəl işlədir; APK/AAB-yə düşmür.
- Mətnlər: `tools/site-content.mjs`. Tema, səviyyə, xal kimi saylar oyunun kodundan götürülür; mətn dəyişəndə `UPDATED` tarixini yenilə.
- Oyun Play-də hamıya açılanda `gen-site.mjs`-də `PLAY_LIVE = true` et: yükləmə düyməsi və cavablar özü dəyişir.
- Search Console / Bing kodu `VERIFY`-a yazılır. Saxta reytinq və rəy əlavə etmə.

## Mərhələ 5 — Google Play və reklam

Ətraflı bələdçi: **[docs/PLAY_STORE.md](docs/PLAY_STORE.md)** (Play Console, Data safety cavabları,
AdMob addımları, 4 dildə mağaza mətnləri).

- **Reklam (yalnız mobil tətbiq, AdMob):** `www/js/services/ads.js` + `www/js/ads-config.js` (hazırda TEST ID-ləri).
  Mükafatlı reklam — oyunçunun seçimi: oyun sonunda "davam et" və "x2 kristal", gündəlik hədiyyə x2,
  Səyahətdə +5 gediş, pulsuz gücləndirici. Tam ekran reklam yalnız oyunlar arası və nadir
  (ilk 5 oyunda yox, hər 3 oyundan biri, ən azı 3 dəq ara). Avropa üçün Google UMP razılığı.
  Vebdə reklam yoxdur.
- **Məxfilik siyasəti / hesabın silinməsi:** `www/privacy.html`, `www/delete-account.html` (4 dil;
  `python3 tools/gen-legal.py www` yaradır).
- **AAB:** CI imza açarı ilə `bundleRelease` yığır (artefakt `kuboland-aab-play`); versionName — `config.js`
  VERSION, versionCode — 100 + yığma nömrəsi.
