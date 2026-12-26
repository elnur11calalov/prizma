# Hüquqi səhifələri (məxfilik siyasəti, hesabın silinməsi) 4 dildə yaradır.
# İstifadə: python3 tools/gen-legal.py www   (www/privacy.html və www/delete-account.html yazılır — əllə dəyişməyin)
import html, pathlib, sys
OUT = pathlib.Path(sys.argv[1])
DATE = {'az': '23 dekabr 2026', 'en': 'December 23, 2026', 'tr': '23 Aralık 2026', 'ru': '23 декабря 2026'}
# Mağazadakı adlarla eyni olmalıdır (docs/PLAY_STORE.md, bölmə 4)
APP = {'az': 'Kuboland: Blok Partlatma', 'en': 'Kuboland: Block Puzzle', 'tr': 'Kuboland: Blok Patlatma Oyunu', 'ru': 'Kuboland: Блок Пазл и Кубики'}

PRIVACY = {
'az': ('Məxfilik siyasəti', 'Qüvvəyə minmə tarixi', [
 ('Ümumi', ['Bu siyasət “Kuboland: Blok Partlatma” oyununa (Android tətbiqi və veb versiya) aiddir və hansı məlumatların toplandığını, necə istifadə olunduğunu və necə silinə biləcəyini izah edir.']),
 ('Hesabsız (qonaq) oyun', ['Qonaq rejimində irəliləyişiniz (xallar, kristallar, ayarlar) yalnız cihazınızda saxlanılır və bizə göndərilmir (aşağıdakı anonim statistika istisna olmaqla).']),
 ('Google ilə giriş (könüllü)', ['Daxil olsanız, Google Firebase Authentication vasitəsilə bu məlumatlar alınır: Google hesab identifikatoru, ad, e-poçt ünvanı və profil şəkli ünvanı.', 'Oyun irəliləyişiniz (kristallar, rekordlar, statistika, alınmış görünüşlər, tapşırıqlar, ayarlar) cihazlar arasında sinxron üçün Google Cloud Firestore-da saxlanılır.']),
 ('Anonim istifadə statistikası', ['Oyunu yaxşılaşdırmaq üçün Google Analytics for Firebase vasitəsilə anonim statistika toplanır: oyun hadisələri (oyun başladı/bitdi, xal, Səyahət səviyyəsinin nəticəsi, gücləndirici və paylaşım istifadəsi), cihaz növü, əməliyyat sistemi, dil, tətbiqin versiyası, təxmini ölkə və təsadüfi tətbiq identifikatoru. Adınız, e-poçtunuz və Google hesabınız göndərilmir; reklam fərdiləşdirməsi və Google signals söndürülüb.', 'Statistikanı istənilən vaxt Ayarlar → “Anonim statistika” ilə söndürə bilərsiniz.']),
 ('Paylaşım linkləri', ['Nəticəni paylaşanda linkə yalnız xalınız, günün tarixi və oyun adınız yazılır; linki kimə göndərəcəyinizi siz seçirsiniz.']),
 ('Liderbord və dostlar', ['Liderborda düşəndə və ya dost kodu istifadə edəndə digər oyunçular sizin oyun adınızı, avatarınızı (və ya seçdiyiniz halda Google profil şəklinizi), səviyyənizi və xalınızı görə bilər. E-poçt ünvanınız heç vaxt göstərilmir.', 'Dostunuzun dəvət linki ilə gəlib Google ilə daxil olsanız, kimin dəvəti ilə gəldiyiniz (dəvət edənin hesab identifikatoru və dost kodu) bir dəfə qeyd olunur: dəvət edən buna görə mükafat alır və siz bir-birinizin dost siyahısına əlavə olunursunuz. Bu qeydi yalnız siz və dəvət edən görə bilər.']),
 ('Reklam (yalnız mobil tətbiq)', ['Tətbiq pulsuzdur və Google AdMob reklamları göstərir. AdMob reklam identifikatorunu, cihaz və tətbiq məlumatlarını, IP ünvanını (təxmini məkan) və reklamla qarşılıqlı əlaqəni istifadə edə bilər.', 'Avropa İqtisadi Zonası, Böyük Britaniya və İsveçrədə ilk açılışda Google-un razılıq pəncərəsi göstərilir; seçiminizi istənilən vaxt Ayarlar → “Məxfilik seçimləri”ndən dəyişə bilərsiniz.', 'Mükafatlı reklamlar həmişə könüllüdür: yalnız siz düyməni basanda göstərilir.', 'Ətraflı: <a href="https://policies.google.com/technologies/partner-sites">Google tərəfdaş saytlarında məlumatların istifadəsi</a>. Veb versiyada reklam yoxdur.']),
 ('Məlumatlardan istifadə', ['Məlumatlar yalnız oyunu təmin etmək, irəliləyişi cihazlar arasında sinxronlaşdırmaq, liderbordu göstərmək, reklam göstərmək və oyunu yaxşılaşdırmaq (anonim statistika) üçün istifadə olunur. Məlumatlarınızı satmırıq.']),
 ('Üçüncü tərəf xidmətləri', ['Google Firebase (giriş, verilənlər bazası və Google Analytics for Firebase — anonim statistika), Google AdMob (reklam), GitHub Pages (veb versiyanın yerləşdirilməsi — server sorğu jurnallarında IP ünvanı ola bilər). Bu xidmətlər öz məxfilik siyasətlərinə tabedir.']),
 ('Saxlama və silmə', ['Hesab məlumatları siz hesabı silənə qədər saxlanılır.', 'Hesabı silmək: tətbiqdə Profil → “Hesabı sil”. Bu zaman Firebase hesabınız, buluddakı irəliləyişiniz, açıq profiliniz, dost kodunuz, dost siyahınız, dəvət qeydiniz və bütün liderbord qeydləriniz silinir. Ətraflı: <a href="delete-account.html">Hesabın silinməsi</a>.', 'Qonaq rejimindəki məlumatlar tətbiqi silməklə və ya brauzer məlumatlarını təmizləməklə silinir.']),
 ('Uşaqlar', ['Oyun 13 yaşdan aşağı uşaqlara yönəlməyib və biz bilərəkdən uşaqlardan şəxsi məlumat toplamırıq.']),
 ('Təhlükəsizlik', ['Bütün əlaqə HTTPS ilə şifrələnir; buluddakı məlumatlara yalnız hesabın sahibi daxil ola bilər (Firestore təhlükəsizlik qaydaları).']),
 ('Dəyişikliklər və əlaqə', ['Bu siyasət dəyişərsə, yenilənmiş versiya bu səhifədə dərc olunur.', 'Suallar üçün yazın: <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a>.']),
]),
'en': ('Privacy Policy', 'Effective date', [
 ('Overview', ['This policy applies to the game “Kuboland: Block Puzzle” (Android app and web version) and explains what data is collected, how it is used and how it can be deleted.']),
 ('Playing without an account (guest)', ['In guest mode your progress (scores, gems, settings) is stored only on your device and is not sent to us (except the anonymous statistics described below).']),
 ('Sign in with Google (optional)', ['If you sign in, the following is received via Google Firebase Authentication: your Google account identifier, name, email address and profile photo URL.', 'Your game progress (gems, records, statistics, purchased cosmetics, missions, settings) is stored in Google Cloud Firestore to sync it between devices.']),
 ('Anonymous usage statistics', ['To improve the game, anonymous statistics are collected with Google Analytics for Firebase: game events (game started/ended, score, Adventure level result, booster and share use), device type, operating system, language, app version, approximate country and a random app instance identifier. Your name, email and Google account are not sent; ad personalisation and Google signals are turned off.', 'You can turn statistics off at any time in Settings → “Anonymous statistics”.']),
 ('Share links', ['When you share a result, the link contains only your score, the date and your player name; you choose who receives it.']),
 ('Leaderboards and friends', ['When you appear on a leaderboard or use a friend code, other players can see your player name, avatar (or your Google profile photo if you choose it), level and score. Your email address is never shown.', 'If you join through a friend’s invite link and sign in with Google, who invited you (the inviter’s account ID and friend code) is recorded once: the inviter receives a reward and you are added to each other’s friend lists. Only you and the inviter can see this record.']),
 ('Advertising (mobile app only)', ['The app is free and shows Google AdMob ads. AdMob may use the advertising ID, device and app information, IP address (approximate location) and interactions with ads.', 'In the European Economic Area, the UK and Switzerland, Google’s consent form is shown on first launch; you can change your choice at any time in Settings → “Privacy options”.', 'Rewarded ads are always optional: they are shown only when you tap the button.', 'More: <a href="https://policies.google.com/technologies/partner-sites">How Google uses information from partner sites</a>. The web version has no ads.']),
 ('How data is used', ['Data is used only to provide the game, sync progress between devices, show leaderboards, show ads and improve the game (anonymous statistics). We do not sell your data.']),
 ('Third-party services', ['Google Firebase (sign-in, database and Google Analytics for Firebase — anonymous statistics), Google AdMob (ads), GitHub Pages (hosting of the web version — server request logs may include IP addresses). These services follow their own privacy policies.']),
 ('Retention and deletion', ['Account data is kept until you delete your account.', 'To delete your account: in the app open Profile → “Delete account”. This deletes your Firebase account, cloud progress, public profile, friend code, friend list, invite record and all leaderboard entries. More: <a href="delete-account.html">Account deletion</a>.', 'Guest data is removed by uninstalling the app or clearing browser data.']),
 ('Children', ['The game is not directed at children under 13 and we do not knowingly collect personal data from children.']),
 ('Security', ['All connections are encrypted with HTTPS; cloud data can only be accessed by the account owner (Firestore security rules).']),
 ('Changes and contact', ['If this policy changes, the updated version will be published on this page.', 'For questions, write to: <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a>.']),
]),
'tr': ('Gizlilik Politikası', 'Yürürlük tarihi', [
 ('Genel', ['Bu politika “Kuboland: Blok Patlatma Oyunu” oyununa (Android uygulaması ve web sürümü) uygulanır; hangi verilerin toplandığını, nasıl kullanıldığını ve nasıl silinebileceğini açıklar.']),
 ('Hesapsız (misafir) oyun', ['Misafir modunda ilerlemeniz (puanlar, kristaller, ayarlar) yalnızca cihazınızda saklanır ve bize gönderilmez (aşağıdaki anonim istatistikler hariç).']),
 ('Google ile giriş (isteğe bağlı)', ['Giriş yaparsanız Google Firebase Authentication aracılığıyla şunlar alınır: Google hesap kimliği, ad, e-posta adresi ve profil fotoğrafı adresi.', 'Oyun ilerlemeniz (kristaller, rekorlar, istatistikler, satın alınan görünümler, görevler, ayarlar) cihazlar arası senkronizasyon için Google Cloud Firestore’da saklanır.']),
 ('Anonim kullanım istatistikleri', ['Oyunu geliştirmek için Google Analytics for Firebase ile anonim istatistikler toplanır: oyun olayları (oyun başladı/bitti, puan, Macera seviyesi sonucu, güçlendirici ve paylaşım kullanımı), cihaz türü, işletim sistemi, dil, uygulama sürümü, yaklaşık ülke ve rastgele bir uygulama kimliği. Adınız, e-postanız ve Google hesabınız gönderilmez; reklam kişiselleştirme ve Google signals kapalıdır.', 'İstatistikleri istediğiniz zaman Ayarlar → “Anonim istatistik” ile kapatabilirsiniz.']),
 ('Paylaşım bağlantıları', ['Bir sonucu paylaştığınızda bağlantıda yalnızca puanınız, tarih ve oyuncu adınız bulunur; kime göndereceğinizi siz seçersiniz.']),
 ('Lider tablosu ve arkadaşlar', ['Lider tablosuna girdiğinizde veya arkadaş kodu kullandığınızda diğer oyuncular oyuncu adınızı, avatarınızı (veya seçerseniz Google profil fotoğrafınızı), seviyenizi ve puanınızı görebilir. E-posta adresiniz asla gösterilmez.', 'Bir arkadaşınızın davet bağlantısıyla gelip Google ile giriş yaparsanız, kimin davetiyle geldiğiniz (davet edenin hesap kimliği ve arkadaş kodu) bir kez kaydedilir: davet eden bunun için ödül alır ve birbirinizin arkadaş listesine eklenirsiniz. Bu kaydı yalnızca siz ve davet eden görebilir.']),
 ('Reklam (yalnızca mobil uygulama)', ['Uygulama ücretsizdir ve Google AdMob reklamları gösterir. AdMob reklam kimliğini, cihaz ve uygulama bilgilerini, IP adresini (yaklaşık konum) ve reklam etkileşimlerini kullanabilir.', 'Avrupa Ekonomik Alanı, Birleşik Krallık ve İsviçre’de ilk açılışta Google’ın onay formu gösterilir; seçiminizi istediğiniz zaman Ayarlar → “Gizlilik seçenekleri”nden değiştirebilirsiniz.', 'Ödüllü reklamlar her zaman isteğe bağlıdır: yalnızca düğmeye bastığınızda gösterilir.', 'Ayrıntılar: <a href="https://policies.google.com/technologies/partner-sites">Google’ın iş ortağı sitelerden gelen bilgileri kullanımı</a>. Web sürümünde reklam yoktur.']),
 ('Verilerin kullanımı', ['Veriler yalnızca oyunu sunmak, ilerlemeyi cihazlar arasında senkronize etmek, lider tablosunu göstermek, reklam göstermek ve oyunu geliştirmek (anonim istatistik) için kullanılır. Verilerinizi satmıyoruz.']),
 ('Üçüncü taraf hizmetler', ['Google Firebase (giriş, veritabanı ve Google Analytics for Firebase — anonim istatistik), Google AdMob (reklam), GitHub Pages (web sürümünün barındırılması — sunucu günlüklerinde IP adresi bulunabilir). Bu hizmetler kendi gizlilik politikalarına tabidir.']),
 ('Saklama ve silme', ['Hesap verileri siz hesabı silene kadar saklanır.', 'Hesabı silmek için: uygulamada Profil → “Hesabı sil”. Bu işlem Firebase hesabınızı, buluttaki ilerlemenizi, herkese açık profilinizi, arkadaş kodunuzu, arkadaş listenizi, davet kaydınızı ve tüm lider tablosu kayıtlarınızı siler. Ayrıntılar: <a href="delete-account.html">Hesap silme</a>.', 'Misafir verileri uygulamayı kaldırarak veya tarayıcı verilerini temizleyerek silinir.']),
 ('Çocuklar', ['Oyun 13 yaşından küçük çocuklara yönelik değildir ve bilerek çocuklardan kişisel veri toplamıyoruz.']),
 ('Güvenlik', ['Tüm bağlantılar HTTPS ile şifrelenir; buluttaki verilere yalnızca hesap sahibi erişebilir (Firestore güvenlik kuralları).']),
 ('Değişiklikler ve iletişim', ['Bu politika değişirse güncel sürüm bu sayfada yayımlanır.', 'Sorularınız için yazın: <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a>.']),
]),
'ru': ('Политика конфиденциальности', 'Дата вступления в силу', [
 ('Общие положения', ['Эта политика относится к игре «Kuboland: Блок Пазл и Кубики» (приложение для Android и веб-версия) и объясняет, какие данные собираются, как они используются и как их можно удалить.']),
 ('Игра без аккаунта (гость)', ['В гостевом режиме ваш прогресс (очки, кристаллы, настройки) хранится только на вашем устройстве и нам не передаётся (кроме анонимной статистики, описанной ниже).']),
 ('Вход через Google (по желанию)', ['При входе через Google Firebase Authentication передаются: идентификатор аккаунта Google, имя, адрес электронной почты и адрес фото профиля.', 'Игровой прогресс (кристаллы, рекорды, статистика, купленные оформления, задания, настройки) хранится в Google Cloud Firestore для синхронизации между устройствами.']),
 ('Анонимная статистика использования', ['Чтобы улучшать игру, с помощью Google Analytics for Firebase собирается анонимная статистика: игровые события (начало/конец игры, счёт, результат уровня «Путешествия», использование бустеров и функции «Поделиться»), тип устройства, операционная система, язык, версия приложения, примерная страна и случайный идентификатор экземпляра приложения. Имя, почта и аккаунт Google не передаются; персонализация рекламы и Google signals отключены.', 'Статистику можно отключить в любой момент: Настройки → «Анонимная статистика».']),
 ('Ссылки «Поделиться»', ['Когда вы делитесь результатом, ссылка содержит только ваш счёт, дату и игровое имя; получателя выбираете вы.']),
 ('Рейтинги и друзья', ['Когда вы попадаете в рейтинг или используете код друга, другие игроки видят ваше игровое имя, аватар (или фото профиля Google, если вы его выбрали), уровень и счёт. Адрес почты никогда не показывается.', 'Если вы пришли по ссылке-приглашению друга и вошли через Google, один раз сохраняется, кто вас пригласил (идентификатор аккаунта и код друга пригласившего): пригласивший получает награду, а вы добавляетесь в списки друзей друг друга. Эту запись видите только вы и пригласивший.']),
 ('Реклама (только мобильное приложение)', ['Приложение бесплатное и показывает рекламу Google AdMob. AdMob может использовать рекламный идентификатор, сведения об устройстве и приложении, IP-адрес (приблизительное местоположение) и взаимодействие с рекламой.', 'В Европейской экономической зоне, Великобритании и Швейцарии при первом запуске показывается форма согласия Google; изменить выбор можно в любой момент: Настройки → «Настройки конфиденциальности».', 'Реклама с наградой всегда добровольна: она показывается только по нажатию кнопки.', 'Подробнее: <a href="https://policies.google.com/technologies/partner-sites">Как Google использует данные сайтов-партнёров</a>. В веб-версии рекламы нет.']),
 ('Использование данных', ['Данные используются только для работы игры, синхронизации прогресса между устройствами, показа рейтингов и рекламы, а также для улучшения игры (анонимная статистика). Мы не продаём ваши данные.']),
 ('Сторонние сервисы', ['Google Firebase (вход, база данных и Google Analytics for Firebase — анонимная статистика), Google AdMob (реклама), GitHub Pages (размещение веб-версии — журналы запросов сервера могут содержать IP-адреса). Эти сервисы следуют собственным политикам конфиденциальности.']),
 ('Хранение и удаление', ['Данные аккаунта хранятся, пока вы не удалите аккаунт.', 'Чтобы удалить аккаунт: в приложении Профиль → «Удалить аккаунт». Удаляются аккаунт Firebase, облачный прогресс, публичный профиль, код друга, список друзей, запись о приглашении и все записи в рейтингах. Подробнее: <a href="delete-account.html">Удаление аккаунта</a>.', 'Гостевые данные удаляются вместе с приложением или при очистке данных браузера.']),
 ('Дети', ['Игра не предназначена для детей младше 13 лет, и мы сознательно не собираем персональные данные детей.']),
 ('Безопасность', ['Все соединения шифруются (HTTPS); доступ к облачным данным имеет только владелец аккаунта (правила безопасности Firestore).']),
 ('Изменения и контакты', ['При изменении политики обновлённая версия публикуется на этой странице.', 'По вопросам пишите: <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a>.']),
]),
}

DELETE = {
'az': ('Hesabın və məlumatların silinməsi', [
 ('Tətbiqdən silmək (ən sürətli)', ['<ol><li>Oyunu açın və Google hesabınızla daxil olun.</li><li>Aşağı menyuda <b>Profil</b> bölməsinə keçin.</li><li><b>Hesabı sil</b> düyməsini basın və iki dəfə təsdiqləyin.</li></ol>', 'Silmə dərhal həyata keçirilir.']),
 ('Nə silinir', ['Firebase hesabınız (Google ilə giriş), buluddakı bütün oyun irəliləyişi (kristallar, rekordlar, statistika, görünüşlər, tapşırıqlar, ayarlar), açıq profiliniz, dost kodunuz, dost siyahınız, dəvət qeydiniz və bütün liderbord qeydləriniz.', 'Heç bir məlumat saxlanılmır. Google AdMob-un reklam məlumatları Google-un öz siyasətinə tabedir.']),
 ('Tətbiq olmadan silmə sorğusu', ['Tətbiqə daxil ola bilmirsinizsə, <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a> ünvanına “Hesabı silin” mövzusu ilə yazın və Google hesabınızın e-poçt ünvanını göstərin. Sorğu 30 gün ərzində icra olunur.']),
 ('Qonaq rejimi', ['Hesabsız oynayırsınızsa, məlumatlar yalnız cihazınızdadır: tətbiqi silin və ya brauzer məlumatlarını təmizləyin.']),
]),
'en': ('Delete your account and data', [
 ('Delete in the app (fastest)', ['<ol><li>Open the game and sign in with your Google account.</li><li>Go to <b>Profile</b> in the bottom menu.</li><li>Tap <b>Delete account</b> and confirm twice.</li></ol>', 'Deletion happens immediately.']),
 ('What is deleted', ['Your Firebase account (Google sign-in), all cloud game progress (gems, records, statistics, cosmetics, missions, settings), your public profile, friend code, friend list, invite record and all leaderboard entries.', 'No data is retained. Google AdMob advertising data is governed by Google’s own policy.']),
 ('Request deletion without the app', ['If you cannot sign in to the app, write to <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a> with the subject “Delete my account” and include the email of your Google account. The request is completed within 30 days.']),
 ('Guest mode', ['If you play without an account, data exists only on your device: uninstall the app or clear browser data.']),
]),
'tr': ('Hesabın ve verilerin silinmesi', [
 ('Uygulamadan silme (en hızlı)', ['<ol><li>Oyunu açın ve Google hesabınızla giriş yapın.</li><li>Alt menüde <b>Profil</b> bölümüne gidin.</li><li><b>Hesabı sil</b> düğmesine basın ve iki kez onaylayın.</li></ol>', 'Silme işlemi hemen gerçekleşir.']),
 ('Neler silinir', ['Firebase hesabınız (Google ile giriş), buluttaki tüm oyun ilerlemesi (kristaller, rekorlar, istatistikler, görünümler, görevler, ayarlar), herkese açık profiliniz, arkadaş kodunuz, arkadaş listeniz, davet kaydınız ve tüm lider tablosu kayıtlarınız.', 'Hiçbir veri saklanmaz. Google AdMob reklam verileri Google’ın kendi politikasına tabidir.']),
 ('Uygulama olmadan silme talebi', ['Uygulamaya giriş yapamıyorsanız, <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a> adresine “Hesabımı silin” konusuyla yazın ve Google hesabınızın e-posta adresini belirtin. Talep 30 gün içinde yerine getirilir.']),
 ('Misafir modu', ['Hesapsız oynuyorsanız veriler yalnızca cihazınızdadır: uygulamayı kaldırın veya tarayıcı verilerini temizleyin.']),
]),
'ru': ('Удаление аккаунта и данных', [
 ('Удаление в приложении (быстрее всего)', ['<ol><li>Откройте игру и войдите через аккаунт Google.</li><li>Перейдите в раздел <b>Профиль</b> в нижнем меню.</li><li>Нажмите <b>Удалить аккаунт</b> и подтвердите дважды.</li></ol>', 'Удаление происходит сразу.']),
 ('Что удаляется', ['Аккаунт Firebase (вход через Google), весь облачный прогресс (кристаллы, рекорды, статистика, оформления, задания, настройки), публичный профиль, код друга, список друзей, запись о приглашении и все записи в рейтингах.', 'Данные не сохраняются. Рекламные данные Google AdMob регулируются собственной политикой Google.']),
 ('Запрос на удаление без приложения', ['Если вы не можете войти в приложение, напишите на <a href="mailto:elnur1calalov@gmail.com">elnur1calalov@gmail.com</a> с темой «Удалить мой аккаунт» и укажите адрес почты вашего аккаунта Google. Запрос выполняется в течение 30 дней.']),
 ('Гостевой режим', ['Если вы играете без аккаунта, данные есть только на вашем устройстве: удалите приложение или очистите данные браузера.']),
]),
}

CSS = """:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#ece8ff;background:linear-gradient(180deg,#2b1466,#130a3a 40%,#07051a) fixed}
main{max-width:760px;margin:0 auto;padding:28px 20px 60px}h1{font-size:28px;margin:8px 0 4px}h2{font-size:19px;margin:28px 0 6px;color:#d9c8ff}
.meta{opacity:.7;font-size:14px}a{color:#8fd8ff}.langs{display:flex;gap:6px;flex-wrap:wrap}.langs button{font:inherit;font-size:14px;font-weight:700;padding:6px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;cursor:pointer}
.langs button.on{background:#7b3cff;border-color:#b77bff}[data-l]{display:none}section[data-l].on{display:block}.app span.on{display:inline}.app{display:flex;align-items:center;gap:10px;font-weight:800;opacity:.9}
.app i{width:28px;height:28px;border-radius:8px;background:linear-gradient(135deg,#ff3d6e,#ffd23f 40%,#27d3f5 70%,#b65cff)}ol{padding-left:22px}footer{margin-top:40px;font-size:13px;opacity:.6}"""

def page(title_all, body_by_lang, fname):
    secs = []
    for L in ['az', 'en', 'tr', 'ru']:
        t, parts = body_by_lang[L]
        h = [f'<section data-l="{L}" lang="{L}"><h1>{html.escape(t)}</h1>']
        for (hd, ps) in parts:
            h.append((f'<h2>{html.escape(hd)}</h2>' if hd else '') + ''.join(p if p.startswith('<ol>') else f'<p>{p}</p>' for p in ps))
        h.append('</section>')
        secs.append('\n'.join(h))
    names = ''.join(f'<span data-l="{L}" lang="{L}">{html.escape(APP[L])}</span>' for L in APP)
    doc = f"""<!DOCTYPE html>
<html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title_all)} — Kuboland</title><meta name="robots" content="index"><style>{CSS}</style></head>
<body><main>
<div class="app"><i></i>{names}</div>
<div class="langs" role="tablist"><button data-set="az">AZ</button><button data-set="en">EN</button><button data-set="tr">TR</button><button data-set="ru">RU</button></div>
{chr(10).join(secs)}
<footer><a href="privacy.html">Privacy</a> · <a href="delete-account.html">Account deletion</a> · <a href="./">Kuboland</a></footer>
</main>
<script>
(function(){{var q=new URLSearchParams(location.search).get('lang');var n=(navigator.language||'en').slice(0,2);var L=['az','en','tr','ru'];var cur=L.indexOf(q)>=0?q:(L.indexOf(n)>=0?n:'en');
function set(l){{cur=l;document.documentElement.lang=l;document.querySelectorAll('[data-l]').forEach(function(s){{s.classList.toggle('on',s.dataset.l===l)}});document.querySelectorAll('[data-set]').forEach(function(b){{b.classList.toggle('on',b.dataset.set===l)}});}}
document.querySelectorAll('[data-set]').forEach(function(b){{b.onclick=function(){{set(b.dataset.set)}}}});set(cur);}})();
</script></body></html>
"""
    (OUT / fname).write_text(doc, encoding='utf-8')

priv = {L: (v[0], [(f'{v[1]}: {DATE[L]}', [])] + v[2]) for L, v in PRIVACY.items()}
# tarix başlıq yox, meta kimi: ilk "bölmə"ni meta sətrinə çevir
for L in priv:
    t, parts = priv[L]
    parts[0] = ('', [f'<span class="meta">{PRIVACY[L][1]}: {DATE[L]}</span>'])
page('Privacy Policy', priv, 'privacy.html')
page('Account deletion', DELETE, 'delete-account.html')
print('ok')
