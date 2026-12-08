# Bulud sinxronu — məlumat modeli və konflikt qaydaları

Oyun **oflayn-birinci** (offline-first) qurulub: bütün irəliləyiş əvvəlcə cihazda
(localStorage) saxlanılır, bulud sinxronu isə fonda işləyir və oyunu heç vaxt bloklamır.

Kod: `www/js/sync-merge.js` (qaydalar, saf funksiyalar), `www/js/profile-model.js`
(model), `www/js/services/cloud-sync.js` (Firestore ilə əlaqə).
Testlər: `tests/sync.test.mjs`, `tests/rules/firestore.rules.test.mjs`.

## Əsas ideya: hər cihaz yalnız öz "replikasını" yazır

Firestore sənədi `users/{uid}`:

```json
{
  "v": 2,
  "epoch": 0,
  "devices": {
    "r8f3k2...": { "ep": 0, "t": 1764250000000, "c": { "e": 420, "s": 150 }, "xp": 3100, "...": "..." },
    "rq19zz...": { "ep": 0, "t": 1764250100000, "c": { "e": 35,  "s": 0 },   "xp": 400,  "...": "..." }
  },
  "updatedAt": "<server time>"
}
```

* Hər quraşdırma/giriş təsadüfi **replika ID** alır (`r` + 11 simvol).
* Cihaz yazanda yalnız `devices.<öz ID-si>` sahəsini **tam əvəz edir**
  (`setDoc(..., { mergeFields: ['v','epoch','updatedAt','devices.<id>'] })`).
  Ona görə iki cihaz eyni anda yazsa belə bir-birinin məlumatını silmir.
* Hesabın görünən vəziyyəti = bütün replikaların aşağıdakı qaydalarla birləşməsi.
  Birləşmə deterministikdir: hansı ardıcıllıqla oxunsa da nəticə eynidir, təkrar sinxron dəyəri dəyişmir.

## Konflikt qaydaları (sahələr üzrə)

| Sahə | Replikada | Birləşmə qaydası | Niyə |
|---|---|---|---|
| Kristallar | `c.e` qazanılan, `c.s` xərclənən | balans = 150 + Σe − Σs (≥ 0) | PN-sayğac: iki cihazdakı qazanc da, xərc də itmir, ikiqat sayılmır |
| Gücləndiricilər | `b.<id>.e/s` | başlanğıc + Σe − Σs | eyni |
| XP | `xp` (ümumi qazanılan) | cəm; səviyyə ümumi XP-dən hesablanır | G-sayğac |
| Səviyyə mükafatı | `lr` (mükafatı verilmiş ən yüksək səviyyə) | maksimum | başqa cihazda verilmiş mükafat təkrarlanmır |
| Toplanan statistika (oyunlar, ümumi xal, xətlər, bloklar, vaxt, təmiz taxta, gedişlər, təmizləyən gedişlər, dostlar, alınan həftəlik tapşırıqlar) | `st.*` | cəm | G-sayğac |
| Rekord, ən uzun seriya, bir gedişdə / bir oyunda ən çox xətt, ən uzun oyun | `mx.*` | maksimum | |
| Gündəlik çağırış: bugünkü rekord | `dy = {d, b}` | ən son gün qalib; eyni gündə maksimum | |
| Gündəlik çağırış: oynanılan günlər | `dd` (UTC tarixləri, ən çox 400) | birləşmə (union) | gündəlik bonus gündə bir dəfə |
| Gündəlik çağırış: cəhdlər | `da` (UTC tarixləri, ən çox 60) | birləşmə (union) | **hesab üzrə gündə 1 cəhd**: cəhd başlayan an tarix yazılır; `da` və ya `dd`-də varsa — həmin gün yeni cəhd yoxdur (yarımçıq oyun yalnız başladığı cihazda davam edir) |
| Seriya qoruyucusu | `fr.e` qazanılan, `fr.s` işlədilən | say = Σe − Σs (≥ 0, ən çox 2 — artırarkən yoxlanır) | PN-sayğac, kristallar kimi |
| Qoruyucunun xilas etdiyi günlər | `fz` (UTC tarixləri, ən çox 60) | birləşmə (union) | gündəlik çağırış seriyası `dd ∪ da` (oynanılan) + `fz` (qorunan) günlərindən hesablanır, ayrıca saxlanmır |
| Dəvət hədiyyəsi (dəvət olunan) | `ig` | OR (bir dəfə `true` olur) | hədiyyə hesab üzrə bir dəfə verilir |
| Dəvət mükafatı (dəvət edən) | `ir` (mükafatı alınmış dəvət olunanların uid-ləri, ən çox 20) | birləşmə (union) | eyni dost üçün mükafat başqa cihazda təkrarlanmır; qoşulanlar Firestore-da `referrals/{uid}` sənədlərindən oxunur |
| Uğurlar: açılanlar / mükafatı alınanlar | `au` / `ac` | birləşmə (union) | açılan uğur göstərici azalsa da qalır; alınan başqa cihazda təkrar alınmır |
| Son oyunlar (qrafik üçün) | `rg = [{t, s, l, d, m}]` (ən çox 30) | başlama vaxtına (`t`) görə birləşmə, eyni oyunda böyük xal qalır, ən son 30 | obyektlər siyahısı — Firestore iç-içə massiv qəbul etmir |
| Açılmış temalar | `th` | birləşmə (union) | açılan heç vaxt itmir |
| Açılmış səs paketləri, lövhə görünüşləri, effektlər | `sp`, `bs`, `ef` | birləşmə (union) | açılan heç vaxt itmir; naməlum id sayılmır |
| Seçilmiş tema, səs paketi, lövhə, effekt, ad, avatar | `lw.<key> = [dəyər, vaxt]` (`theme`, `sound`, `board`, `effect`, `name`, `avatar`) | **son yazan qalib** (vaxt möhürü; bərabərlikdə dəyərin sətir müqayisəsi) | istifadəçi seçimi |
| Gündəlik hədiyyə | `dl = { last, streak }` | ən son `last` tarixi qalib; bərabərlikdə böyük `streak` | bir gündə iki dəfə alınmır |
| Gündəlik tapşırıqlar | `ms = { day, g, list, p, cl }` | ən son gün; kanonik siyahı ən tez yaradılandan (`g`); irəliləyiş: cəm (`score`, `combo` — maksimum); "alındı" — hər hansı cihazda alınıbsa | |
| Səyahət | `av = { s: {səviyyə: ulduz}, c: [sandıq], w: [dünya] }` | ulduzlar — hər səviyyə üçün maksimum; sandıq/dünya — birləşmə | açılmış səviyyə = ən yüksək keçilən + 1 |
| Həftəlik tapşırıqlar | `wk = { day, g, list, p, cl, ch }` (`day` — həftənin bazar ertəsi, yerli vaxt) | gündəlik tapşırıqlarla eyni qaydalar; sandıq (`ch`) — hər hansı cihazda açılıbsa açılıb | alınan həftəlik tapşırıqlar `st.weekly` sayğacında (uğur üçün) |
| Pulsuz dirçəliş günü | `rv` | ən son tarix | |
| Təlimat keçilib | `tu` | VƏ YA (OR) | |
| Ayarlar (səs, dil, titrəşim) | — | **sinxronlanmır**, cihaza aiddir | |

## Epoxa (epoch): sıfırlama və əvəzetmə

Bəzi əməliyyatlar hesabın vəziyyətini *əvəz etməlidir* (birləşdirmə yox):

* "Proqresi sıfırla" (Ayarlar);
* girişdə toqquşma pəncərəsində **"Bu cihazdakını saxla"**.

Bu zaman cihaz `epoch`-u 1 artırır və sənədi **tam üzərinə yazır**. Birləşmə yalnız
`ep == epoch` olan replikaları nəzərə alır. Security Rules `epoch`-un azalmasını qadağan
edir — köhnə epoxadakı cihaz yazmağa çalışanda rədd cavabı alır, buludu yenidən oxuyur,
yeni vəziyyəti qəbul edir (yerli replikası atılır) və təzə replika ilə davam edir.

## Qonaq → hesab (girişdə)

| Vəziyyət | Nə olur |
|---|---|
| Hesabda irəliləyiş yoxdur | Cihazdakı qonaq irəliləyişi hesaba köçür (**upload**) |
| Cihazda əhəmiyyətli irəliləyiş yoxdur | Hesabdakı götürülür (**account**) |
| Hər ikisində var | İstifadəçiyə seçim: **Hesabdakını saxla** / **Bu cihazdakını saxla** (yeni epoxa) / **İkisini birləşdir** (cihaz replikası hesaba əlavə olunur — kristal/XP/statistika toplanır, rekord maksimum) / **Ləğv et** (qonaq qalır) |
| Profil başqa hesaba bağlı idi (sessiya bitmişdi) | Hesabdakı götürülür — bir hesabın məlumatı digərinə kopyalanmır |

**Çıxış:** göndərilməmiş dəyişiklik varsa xəbərdarlıq edilir; sonra cihaz yeni, boş
qonaq profilinə keçir (hesab məlumatı buludda qalır, yenidən girişdə qayıdır).

**Hesabın silinməsi:** yenidən təsdiq (Google) → `users/{uid}` silinir → Auth hesabı silinir
→ cihaz qonaq rejiminə keçir.

## Nə vaxt yazılır / oxunur

* Yazma: dəyişiklikdən 5 s sonra (toplanaraq), tətbiq arxa plana keçəndə, internet qayıdanda.
* Oxuma: tətbiq açılanda, 1 dəqiqədən çox arxa planda qaldıqdan sonra, hər 5 dəqiqədə bir.
* İnternet yoxdursa: dəyişikliklər cihazda qalır, status "Oflayn", 15 s → 5 dəq artan
  fasilələrlə yenidən cəhd edilir.
* Firestore pulsuz limitləri (gündə 20 000 yazma / 50 000 oxuma) yüzlərlə aktiv oyunçu üçün kifayətdir.

## Bilinən məhdudiyyətlər

* İki cihaz **eyni vaxtda oflayn** olub eyni gündəlik hədiyyəni/tapşırığı alsa, mükafat iki dəfə
  verilə bilər (sinxrondan sonra təkrar olmur). Bu, nadir və zərərsiz hesab edilir.
* İki cihaz oflayn ikən balansdan çox xərcləsə, birləşmiş balans 0-a qədər kəsilir.
* Müştəri tərəfli oyunda kristal/xal tam qorunmur (istifadəçi öz sənədini yaza bilir) —
  liderbord üçün əlavə yoxlamalar Security Rules-dadır, tam qoruma isə serverdə gedişlərin
  təkrar oynadılması ilə mümkündür (gələcək).

## Gündəlik liderbord: gündə 1 nəticə

`leaderboards/d-YYYY-MM-DD/entries/{uid}` sənədi yalnız **bir dəfə** xal ilə yazılır: Security Rules
gündəlik lövhədə xalın sonradan artırılmasına icazə vermir (yalnız ad/avatar yenilənə bilər).
Klientdə də cəhd başladığı an `da`-ya yazılır, ona görə yenidən başlamaq və ya başqa cihazda
ikinci dəfə oynamaq mümkün deyil.
