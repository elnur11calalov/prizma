# Firebase quraşdırması (addım-addım)

Layihə: **block-puzzle-claude** · Android paket adı: **az.prizma.blockpuzzle**

> Qayda: `google-services.json`, keystore (`*.jks`) və şifrələr **heç vaxt** repoya düşmür
> (`.gitignore`-dadır). CI onları GitHub Secrets-dən götürür.
> Veb konfiqurasiyası (`www/js/firebase-config.js`) isə gizli deyil — hər tətbiqin içində açıq gedir;
> təhlükəsizliyi Security Rules təmin edir.

## 1. Authentication

1. Firebase konsolu → **Build → Authentication → Get started**
2. **Sign-in method → Google → Enable** → "Project support email" seç → **Save**
3. **Settings → Authorized domains → Add domain**: `elnur11calalov.github.io`
   (veb versiya üçün; `localhost` artıq siyahıdadır)

## 2. Firestore

1. **Build → Firestore Database → Create database**
2. **Production mode** seç
3. Region: `eur3 (europe-west)` və ya `europe-west3 (Frankfurt)` — **sonra dəyişdirilə bilməz**
4. **Rules** tabı → `firebase/firestore.rules` faylının bütün məzmununu yapışdır → **Publish**
   (və ya terminalda: `npx firebase-tools login` → `npx firebase-tools deploy --only firestore:rules`)

### Qaydalar yeniləndikdə

`firebase/firestore.rules` dəyişəndə (məs. Mərhələ 2: liderbord, profillər, dost kodları)
konsolda **Firestore → Rules** bölməsinə faylın **yeni** məzmununu yapışdırıb **Publish** edin.
Köhnə qaydalarla liderbord/dostlar işləməz (`permission-denied`).

## 3. İmza açarı (keystore) və SHA barmaq izləri

Google girişi Android-də tətbiqin imza açarını (SHA-1) yoxlayır. GitHub Actions hər dəfə
yeni test açarı yaratdığı üçün **öz sabit açarımız** lazımdır.

`keytool` Android Studio ilə gəlir (`<Android Studio>/jbr/bin/keytool`).

```bash
# 1) Açar yarat (şifrələri yadda saxla! itsə, Play-də tətbiqi yeniləmək çətinləşir)
keytool -genkeypair -v -keystore kuboland-upload.jks -alias kuboland \
        -keyalg RSA -keysize 2048 -validity 10000

# 2) SHA-1 və SHA-256-nı göstər
keytool -list -v -keystore kuboland-upload.jks -alias kuboland
```

Android Studio-da lokal debug build edəcəksənsə, onun açarını da əlavə et:

```bash
# macOS / Linux
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android -keypass android
# Windows (PowerShell)
keytool -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android
```

Firebase konsolu → ⚙️ **Project settings → Your apps → Android (az.prizma.blockpuzzle) →
Add fingerprint** → SHA-1-i, sonra SHA-256-nı əlavə et.

> Play Market-ə yükləyəndə (Mərhələ 5) **Play App Signing** açarının SHA-1/SHA-256-nı da
> buraya əlavə etmək lazım olacaq (Play Console → Setup → App signing).

## 4. google-services.json-u yenidən yüklə

SHA əlavə etdikdən **sonra** həmin səhifədən `google-services.json`-u yenidən yüklə.
Yoxla: faylda `"client_type": 1` olan (içində `certificate_hash` olan) bir `oauth_client` olmalıdır.
Yalnız `"client_type": 3` varsa — SHA hələ əlavə olunmayıb və Google girişi işləməyəcək.

* Lokal build üçün: faylı `android/app/google-services.json` kimi qoy (git onu görməzdən gəlir).

## 5. GitHub Secrets

Repozitoriya → **Settings → Secrets and variables → Actions → New repository secret**:

| Ad | Dəyər |
|---|---|
| `GOOGLE_SERVICES_JSON_BASE64` | `google-services.json` faylının base64-ü |
| `ANDROID_KEYSTORE_BASE64` | `kuboland-upload.jks` faylının base64-ü |
| `ANDROID_KEYSTORE_PASSWORD` | keystore şifrəsi |
| `ANDROID_KEY_ALIAS` | açarın ləqəbi: açar yaradılanda `-alias`-dan sonra yazılan söz (mövcud açar köhnə adla yaradılıb, bu secret-i dəyişmə) |
| `ANDROID_KEY_PASSWORD` | açar şifrəsi (adətən keystore şifrəsi ilə eyni) |

Faylı base64-ə çevirmək:

```bash
# macOS
base64 -i kuboland-upload.jks | pbcopy
# Linux
base64 -w0 kuboland-upload.jks
# Windows (PowerShell) — panoya kopyalayır
[Convert]::ToBase64String([IO.File]::ReadAllBytes("kuboland-upload.jks")) | Set-Clipboard
```

## 6. Yoxlama

1. **Actions → Android APK** işini yenidən işə sal (Run workflow).
2. Logda **"APK-nı adlandır və SHA-1-i göstər"** addımında çıxan SHA-1 Firebase-dəki ilə eyni olmalıdır.
3. Xəbərdarlıq (`::warning::... secret-i yoxdur`) olmamalıdır.
4. APK-nı telefona qur → Profil → **Google ilə daxil ol**.

## 7. (Tövsiyə) API açarlarını məhdudlaşdır

[Google Cloud Console](https://console.cloud.google.com/apis/credentials?project=block-puzzle-claude) → Credentials:

* **Android key** → Application restrictions: *Android apps* → paket adı + SHA-1
* **Browser key** (veb **və Android tətbiqinin içindəki oyun**) → *Websites*:
  `https://localhost/*` (**vacib:** Android tətbiqi daxildə `https://localhost`-dan işləyir),
  `http://localhost/*`, `https://elnur11calalov.github.io/*`
* Browser key → *API restrictions*: ən azı **Identity Toolkit API**, **Token Service API** və **Cloud Firestore API** seçilməlidir.

> Bu məhdudiyyəti qoyub `https://localhost/*`-u əlavə etməsəniz, Android-də giriş
> `auth/requests-from-referer-https://localhost-are-blocked.` xətası ilə alınmaz.

## Problemlərin həlli

Giriş alınmayanda tətbiq **"Giriş alınmadı"** pəncərəsində dəqiq **xəta kodunu**, hansı
**mərhələdə** baş verdiyini və **nə etməli** olduğunu göstərir. **Kopyala** düyməsi texniki
məlumatı panoya köçürür. Son xəta Profil ekranında da qalır ("Son giriş xətası").

Android-də Credential Manager uğursuz olarsa, tətbiq avtomatik **klassik Google Sign-In** ilə
ikinci dəfə cəhd edir. Hər iki cəhdin kodu pəncərədə görünür.

### Logcat (kompüterdə, USB ilə)

```bash
adb logcat | grep -iE "KubolandAuth|FirebaseAuthentication|GoogleAuth|Credential"
```

`[KubolandAuth] {"kind":...,"stage":...,"code":...,"message":...}` sətri tətbiqin gördüyü xətadır;
`Capacitor/FirebaseAuthentication` sətirləri Android tərəfindəki orijinal istisnadır (exception).

### Kodlar

| Kod | Mərhələ | Səbəb / həll |
|---|---|---|
| `DEVELOPER_ERROR (10)`, `DEVELOPER_CONSOLE_NOT_SET_UP [28444]`, `ACCOUNT_REAUTH_FAILED [16]`, `SIGN_IN_FAILED (12500)` | Android | APK-nı imzalayan açarın SHA-1/SHA-256-sı Firebase-dəki Android tətbiqində yoxdur, `google-services.json` köhnədir, və ya Google Cloud → **OAuth consent screen** "Testing" rejimindədir və hesabınız **Test users** siyahısında deyil (ya əlavə edin, ya **Publish app**) |
| `NO_CREDENTIAL`, `NO_AUTH_ACCOUNTS [28434]` | Android | Cihazda Google hesabı yoxdur |
| `PLAY_SERVICES` | Android | Google Play Services yoxdur/köhnədir |
| `MISSING_WEB_CLIENT_ID` | Android | `google-services.json`-da `client_type: 3` yoxdur → Google girişini aktiv edib faylı yenidən yükləyin |
| `auth/requests-from-referer-…-are-blocked.`, `auth/api-key-…` | Firebase | API açarı məhdudiyyəti: yuxarıdakı 7-ci addım (`https://localhost/*`) |
| `auth/operation-not-allowed` | Firebase | Authentication → Sign-in method → Google aktiv deyil |
| `auth/invalid-credential` | Firebase | Google tokeni başqa layihənin OAuth client-i üçündür → `google-services.json` bu layihədən olmalıdır |
| `firestore/permission-denied` | Firestore | Qaydalar dərc olunmayıb (2.4) |
| `firestore/not-found` | Firestore | Firestore Database yaradılmayıb (2-ci addım) |
| "Giriş bu versiyada hələ aktiv deyil" | — | APK saxta konfiqurasiya ilə yığılıb → `GOOGLE_SERVICES_JSON_BASE64` secret-i |
| Veb: `auth/unauthorized-domain` | Firebase | 1.3: domeni Authorized domains-ə əlavə edin |

## Lokal test (emulyator)

```bash
npm run emulators            # Auth + Firestore emulyatoru (Java 21 lazımdır)
npm start                    # başqa terminalda; sonra brauzerdə: http://localhost:8765/?emu=1
npm run test:rules           # Security Rules testləri
```
