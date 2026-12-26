# Mərhələ 5 — Google Play və reklam (bələdçi)

Bu sənəd Kuboland-ı Google Play-ə çıxarmaq üçün lazım olan hər şeyi bir yerdə toplayır.
Kod tərəfi hazırdır (reklam, AAB, məxfilik səhifələri); aşağıdakı ✋ işarəli addımları
hesab sahibi özü edir.

> Google-un qaydaları vaxtaşırı dəyişir — rəqəmlər (qiymət, testçi sayı, müddət) Play Console-da
> göstəriləndən fərqlənərsə, Console-dakı doğrudur.

---

## 1. Kodda nə hazırdır

| Hissə | Harada | Vəziyyət |
|---|---|---|
| AdMob plagini (`@capacitor-community/admob` 8.x) | `package.json`, `android/` | ✅ |
| Reklam adapteri: razılıq (UMP), mükafatlı və tam ekran reklam | `www/js/services/ads.js` | ✅ |
| Reklam ID-ləri və tezlik qaydaları | `www/js/ads-config.js` | ✅ **TEST ID-ləri** |
| AdMob App ID | `android/app/src/main/res/values/strings.xml` → `admob_app_id` | ✅ **TEST ID** |
| Reklam yerləri | oyun sonu (davam et, x2 kristal), gündəlik hədiyyə x2, Səyahət (+5 gediş), pulsuz gücləndirici | ✅ |
| Tam ekran reklam | yalnız oyunlar arası; ilk 5 oyunda yox; hər 3 oyundan biri; ən azı 3 dəq ara | ✅ |
| Ayarlar → "Məxfilik seçimləri" (Avropa üçün) və "Məxfilik siyasəti" keçidi | `ui.js` | ✅ |
| Məxfilik siyasəti (4 dil) | https://elnur11calalov.github.io/prizma/privacy.html | ✅ |
| Hesabın silinməsi səhifəsi (4 dil) | https://elnur11calalov.github.io/prizma/delete-account.html | ✅ |
| İmzalı **AAB** (Play üçün) | GitHub → Actions → Android APK → artefakt `kuboland-aab-play` | ✅ (imza açarı secret-i olanda) |
| Avtomatik versiya | `versionName` = `config.js` VERSION, `versionCode` = 100 + yığma nömrəsi | ✅ |

Vebdə reklam yoxdur (AdMob yalnız mobil tətbiqdə işləyir) — veb versiya reklamsız qalır.

Səhifələri dəyişmək: `tools/gen-legal.py` faylındakı mətni dəyiş → `python3 tools/gen-legal.py www`.

> Repozitoriya 2026-12-07-də `Block-Blast-Claude` → `prizma` adlandırıldı (başqa oyunun adı URL-də
> olmasın). Köhnə `…/Block-Blast-Claude/` ünvanı artıq açılmır: Play Console-a, AdMob-a və ya başqa
> yerə köhnə ünvan yazılıbsa, yenisi (`…/prizma/…`) ilə əvəz et.

---

## 2. ✋ Play Console

1. **Hesab:** <https://play.google.com/console> → tərtibatçı hesabı (birdəfəlik ödəniş, hazırda 25 $),
   şəxsiyyət təsdiqi.
2. **Yeni şəxsi hesablar üçün qapalı test:** istehsala (hamıya) çıxmazdan əvvəl ən azı **12 testçi
   14 gün ardıcıl** qapalı testdə olmalıdır. Testçilərin Gmail ünvanlarını siyahıya əlavə et, onlara
   test linkini göndər.
3. **Tətbiq yarat:** əsas dil — English (en-US), ad — "Kuboland: Block Puzzle", növ — Oyun, Pulsuz. Azərbaycan, türk
   və rus adları mağaza səhifəsinin tərcümələrində yazılır (bölmə 4).
4. **Play App Signing:** Google-un tövsiyəsi ilə açıq qalır. Bizim açar (GitHub Secrets) **yükləmə
   açarı** olur. Google tətbiqi "kvanta davamlı" imzada **üç** öz açarı ilə imzalayır (ikisi Android 17+,
   biri köhnə versiyalar üçün). Üçünün də SHA-1 və SHA-256-sını (cəmi 6 kod) Firebase → Project settings →
   Your apps → Add fingerprint ilə əlavə et, yoxsa Play-dən yüklənən tətbiqdə Google girişi işləməz.
   Yükləmə açarının kodları (`F4:02:2C:54…`, `21:E2:9C:6F…`) da orada qalır.
   > İmza açarının (`prizma-upload.jks`) və şifrələrinin **ayrıca nüsxəsini saxla**: GitHub Secrets-ə yazılan
   > dəyəri geri oxumaq olmur. Yığma iş axınını (`android.yml`) silib yenidən yaratma və başqa repoya
   > köçürəndə `versionCode`-u yoxla — nömrə sıfırdan başlayar, Play isə yalnız daha böyüyünü qəbul edir.
5. **AAB yüklə:** GitHub → Actions → "Android APK" → son uğurlu yığma → `kuboland-aab-play`
   artefaktı → içindəki `.aab` faylını Console → Testing → Closed testing → Create release.
   Yalnız **1.10.3 (129)** və daha yeni yığmalar yararlıdır: əvvəlkilər köhnə açarla imzalanıb.

### Data safety (Məlumat təhlükəsizliyi) formu — cavablar

| Sual | Cavab |
|---|---|
| Məlumat toplanır/paylaşılır? | Bəli |
| Ötürmədə şifrələnir? | Bəli (HTTPS) |
| İstifadəçi silinməni istəyə bilər? | Bəli — `delete-account.html` linki |
| **Şəxsi məlumat:** ad, e-poçt, istifadəçi ID-si | Toplanır (Google girişi), məqsəd: hesabın idarəsi, tətbiqin funksionallığı; isteğe bağlı |
| **Şəkil:** profil şəkli (URL) | Toplanır, isteğe bağlı, funksionallıq |
| **Tətbiq fəaliyyəti:** oyun irəliləyişi, xallar | Toplanır, funksionallıq (sinxron, liderbord) |
| **Tətbiq fəaliyyəti:** tətbiqlə qarşılıqlı əlaqə (App interactions) | Toplanır və **paylaşılır** (AdMob: reklam, analitika, saxtakarlığın qarşısı); Google Analytics-də isteğe bağlı — Ayarlar → "Anonim statistika" |
| **Cihaz və ya digər ID-lər:** reklam ID-si | Toplanır və **paylaşılır** (Google AdMob), məqsəd: reklam |
| **Cihaz və ya digər ID-lər:** təsadüfi Analytics identifikatoru | Toplanır, analitika |
| **Təxmini məkan** (IP-dən) | AdMob (reklam) və Google Analytics (ölkə səviyyəsində, analitika) |
| **Diaqnostika** | AdMob SDK-sı toplaya bilər — reklam/analitika |

### Digər formlar

- **App access:** "Bütün funksiyalar xüsusi giriş olmadan açıqdır" (Google girişi könüllüdür, qonaq kimi tam oynanılır).
- **Ads:** "Tətbiqdə reklam var" — **Bəli**.
- **Advertising ID:** **Bəli**, məqsəd — reklam (AdMob SDK-sı `AD_ID` icazəsini özü əlavə edir).
- **Target audience:** **13+** (13–15, 16–17, 18+). 13-dən aşağı seçilsə, Families qaydaları və
  xüsusi reklam məhdudiyyətləri tətbiq olunur — tövsiyə olunmur.
- **Content rating (IARC):** zorakılıq yox, qumar yox (oyun valyutası real pula satılmır),
  istifadəçilər arası ünsiyyət yox (yalnız ad liderbordda görünür) → adətən "Everyone / 3+".
- **Account deletion:** URL — `https://elnur11calalov.github.io/prizma/delete-account.html`
- **Privacy policy:** URL — `https://elnur11calalov.github.io/prizma/privacy.html`

### Mağaza materialları

Hazırdır — `store/` qovluğu (`node tools/store-assets.mjs` oyunun özündən yenidən yaradır):

| Fayl | Play Console-da yeri |
|---|---|
| `store/icon-512.png` | App icon (512×512) |
| `store/<dil>/feature-graphic.jpg` | Feature graphic (1024×500) |
| `store/<dil>/phone-1…6.jpg` | Phone screenshots (1080×1920) |

Dillər: `az`, `en`, `tr`, `ru` — Console-da hər dilin öz mağaza səhifəsinə (Store listing → Manage translations).

---

## 3. ✋ AdMob

1. <https://admob.google.com> → hesab yarat (eyni Google hesabı), ödəniş və vergi məlumatları.
2. **Apps → Add app → Android**. Tətbiq hələ Play-də deyilsə "No" seç; ad — "Kuboland: Block Puzzle"
   (mağazadakı ilə eyni). Play-də hamıya açılandan sonra App settings → App store details bölməsində bağla:
   AdMob yoxlaması (2–3 gün) yalnız onda başlayır, o vaxta qədər reklamlar məhduddur.
3. Yaradılan **App ID**-ni (`ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`) götür.
4. **Ad units** yarat:
   - **Rewarded** — ad: "kuboland_rewarded";
   - **Interstitial** — ad: "kuboland_interstitial".
5. Bu üç ID-ni Claude-a yaz (gizli deyil) və ya özün dəyiş:
   - `android/app/src/main/res/values/strings.xml` → `admob_app_id`;
   - `www/js/ads-config.js` → `android.rewarded`, `android.interstitial`, `testing: false`.
6. **Privacy & messaging → GDPR** mesajını yarat və dərc et (Avropa üçün razılıq pəncərəsi).
7. **app-ads.txt:** Play-dəki "Website" sahəsinə yazılan saytın **kök** ünvanında olmalıdır.
   Ən sadə yol: GitHub-da `elnur11calalov.github.io` adlı repo yarat, ora `app-ads.txt` faylı qoy:
   `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0` (pub-ID AdMob → Settings-də),
   Play-də Website: `https://elnur11calalov.github.io`.

### Nə vaxt real ID-lərə keçmək

Qapalı test zamanı **TEST ID-ləri qalsın** — testçilərin real reklama toxunması "etibarsız trafik" sayıla bilər.
Real ID-lər istehsala (production) göndəriləcək AAB-də qoyulur.

### Qadağalar (hesabın bağlanmaması üçün)

- Öz reklamına klikləmə; inkişaf zamanı yalnız TEST ID-ləri (indi belədir).
- Oyunçunu reklama klikləməyə təşviq etmə.
- Mükafatı reklama sona qədər baxmadan vermə (kodda belədir).
- Tətbiq açılanda / bağlananda gözlənilməz tam ekran reklam göstərmə (kodda yoxdur).

Ödəniş: balans 100 $-a çatanda (10 $-da poçtla PIN gəlir — təsdiqlənməlidir).

---

## 4. Mağaza mətnləri

Google təkrar edilən açar sözlərə görə tətbiqi rədd edə bilər: mətnlərə söz siyahısı əlavə etmə. Başqa
oyunların adını ("Block Blast" və s.) heç bir mətndə işlətmə.

### Azərbaycan dili

**Ad (≤30):** Kuboland: Blok Partlatma
**Qısa təsvir (≤80):** Blokları yerləşdir, xətləri partlat! İnternetsiz oynanılan blok puzzle oyunu.
**Tam təsvir:**

> Kuboland — rahatladan və eyni zamanda düşündürən blok partlatma oyunudur. Rəngli kubları 8×8 taxtaya sürüşdür,
> sıra və ya sütunu doldur — partlasın! Bir gedişdə bir neçə xətt və ardıcıl seriyalar böyük xal gətirir.
>
> Tapmaca və məntiq oyunlarını sevənlər üçün: qaydası sadədir, vaxt məhdudiyyəti yoxdur, hər gediş isə
> beyni işlədir. Beş dəqiqəlik fasilədə də, uzun yolda da oynamaq olar.
>
> ★ Klassik rejim — sonsuz blok puzzle, öz rekordunu qır
> ★ Səyahət — 120 səviyyə, 8 dünya: buz, daş, kristal və bomba tapşırıqları
> ★ Gündəlik çağırış — hamı üçün eyni fiqurlar, gündə bir cəhd, günün liderbordu
> ★ 14 tema, hər birinin öz bloku: cəvahir, maqma, buz, kosmos, ləçək və s.
> ★ 9 lövhə görünüşü, 9 partlama effekti, 8 səs paketi və fon musiqisi
> ★ 34 avatar, uğurlar, gündəlik və həftəlik tapşırıqlar, hədiyyələr
> ★ Google ilə giriş — irəliləyiş bütün cihazlarda; dostlar və liderbord
> ★ İnternetsiz oyun — yolda, metroda, təyyarədə oynanılır
>
> Azərbaycan, İngilis, Türk və Rus dillərində.

### English

**Title:** Kuboland: Block Puzzle
**Short description:** Place blocks, blast lines and beat your record! A block puzzle game, offline.
**Full description:**

> Kuboland is a relaxing yet clever block puzzle game. Drag colorful cubes onto the 8×8 board and fill a row or a
> column to blast it! Multiple lines at once and combo streaks bring big scores.
>
> Made for fans of brain teasers and logic games: the rules are simple, there is no time limit, and every move
> makes you think. Play a quick round on a break or settle in for a long one.
>
> ★ Classic — endless block game, beat your best
> ★ Journey — 120 levels across 8 worlds with ice, stone, gem and bomb goals
> ★ Daily Challenge — the same pieces for everyone, one try a day, daily leaderboard
> ★ 14 themes, each with its own blocks: jewel, magma, ice, cosmic, petal and more
> ★ 9 board skins, 9 blast effects, 8 sound packs with music
> ★ 34 avatars, achievements, daily and weekly missions, gifts
> ★ Sign in with Google — progress on all devices; friends and leaderboards
> ★ Offline game — no Wi-Fi needed, play on the bus, metro or plane
>
> Available in English, Azerbaijani, Turkish and Russian.

### Türkçe

**Başlık:** Kuboland: Blok Patlatma Oyunu
**Kısa açıklama:** Blokları yerleştir, satırları patlat! İnternetsiz oynanan blok bulmaca oyunu.
**Tam açıklama:**

> Kuboland hem rahatlatan hem düşündüren bir blok patlatma oyunudur. Renkli küpleri 8×8 tahtaya sürükle, bir satır
> veya sütunu doldur — patlasın! Aynı anda birkaç satır ve seriler büyük puan getirir.
>
> Bulmaca ve zeka oyunlarını sevenler için: kuralları basit, süre sınırı yok, her hamle düşündürür.
> Kısa bir molada da uzun bir yolculukta da oynayabilirsin.
>
> ★ Klasik — sonsuz blok bulmaca, rekorunu kır
> ★ Yolculuk — 8 dünyada 120 seviye: buz, taş, kristal ve bomba görevleri
> ★ Günlük meydan okuma — herkese aynı parçalar, günde bir deneme, günün lider tablosu
> ★ Her birinin kendi bloğu olan 14 tema: mücevher, magma, buz, kozmik, çiçek ve daha fazlası
> ★ 9 tahta görünümü, 9 patlama efekti, müzikli 8 ses paketi
> ★ 34 avatar, başarımlar, günlük ve haftalık görevler, hediyeler
> ★ Google ile giriş — ilerleme tüm cihazlarda; arkadaşlar ve lider tablosu
> ★ İnternetsiz oyun — otobüste, metroda, uçakta oynanır
>
> Türkçe, Azerbaycanca, İngilizce ve Rusça.

### Русский

**Название:** Kuboland: Блок Пазл и Кубики
**Краткое описание:** Ставь кубики, взрывай линии и бей рекорды! Блок пазл без интернета.
**Полное описание:**

> Kuboland — расслабляющий и умный блок пазл. Перетаскивай цветные кубики на поле 8×8, заполняй ряд
> или столбец — и он взрывается! Несколько линий сразу и серии приносят много очков.
>
> Для тех, кто любит головоломки и логические игры: правила простые, ограничения по времени нет,
> а подумать придётся над каждым ходом. Подойдёт и для короткого перерыва, и для долгой дороги.
>
> ★ Классика — бесконечная игра, побей свой рекорд
> ★ Путешествие — 120 уровней в 8 мирах: лёд, камень, кристаллы и бомбы
> ★ Ежедневный вызов — одинаковые фигуры для всех, одна попытка в день, рейтинг дня
> ★ 14 тем, у каждой свои блоки: самоцветы, магма, лёд, космос, лепестки и другие
> ★ 9 оформлений поля, 9 эффектов взрыва, 8 звуковых пакетов с музыкой
> ★ 34 аватара, достижения, ежедневные и еженедельные задания, подарки
> ★ Вход через Google — прогресс на всех устройствах; друзья и рейтинги
> ★ Игра без интернета — в автобусе, метро и самолёте
>
> На русском, азербайджанском, турецком и английском языках.

---

## 5. Növbəti (istəyə görə)

- **"Reklamsız" alış** (Google Play Billing) — Play Console-da ödəniş profili (merchant) lazımdır;
  `services/rewards.js` → `PRODUCT.NO_ADS` yeri hazırdır.
- **Kristal paketləri** — eyni yol.
