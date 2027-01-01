# Shiftle pazarlama sitesi — tasarım planı v5 (sinematik)

`marketing/` üzerinde çalışmadan önce bunu oku. Yöntem: Anthropic `frontend-design` skill'i
(`/.claude/skills/frontend-design/SKILL.md`, Apache 2.0) — önce plan, plana karşı eleştiri, sonra kod.

## 1. Brief

- **Kime:** Vardiyayla çalışan işletmelerin sahibi ve yöneticisi (mağaza, yeme içme, konaklama, üretim, bakım). Metinde tek sektörün adı ve malzemesi geçmez: "işletme", "şube", "ekip". İstisna: `/sektorler` sayfaları ve ana sayfadaki `SectorStart` (§Sektörler).
- **Sitenin işi:** "Vardiya WhatsApp'ta, hijyen kâğıtta, mesai hesap makinesinde" düzeninden çıkmak
  isteyene ürünü GÖSTERMEK ve ücretsiz kayda (`REGISTER_URL`) götürmek.
- **Konunun dünyası:** duvardaki haftalık vardiya panosu, açılış/kapanış listesi, giriş-çıkış,
  vardiya devri notu, ay sonu mesai hesabı. Görsel kararlar buradan çıkar, süsten değil.

## 2. Fikir

**Ürünün kendisi vitrin.** Sitedeki tek cesur öğe kahramandaki canlı haftalık çizelge: gerçek
panelin (`web/`) birebir minyatürü. Açılışta vardiyalar güne güne yerine oturur — sayfadaki TEK
orkestre hareket. Geri kalan her şey sakin: güçlü tipografi, beyaz alan, sola hizalı düzen.

## 3. Token'lar (`app/globals.css`)

| Ad | Hex | Rol |
|---|---|---|
| `milk` | #FFFFFF | sayfa zemini |
| `espresso` | #24170F | metin, birincil düğme, tek koyu bant (kapanış + footer) |
| `foam` | #F4F2EF | ürün "masası": mockup'ların durduğu ikincil zemin |
| `line` | #E6E1DA | çizgiler, çerçeveler |
| `muted` | #554D46 | ikincil metin (milk 8.3:1, foam 7.4:1) |
| `crema` | #F59E0B | aksan: logo noktası, "bugün". **Metin ve odak rengi değil** (beyazda 2.1:1). |
| `pos-barista` / `pos-garson` / `pos-kasiyer` / `pos-komi` / `pos-mudur` | #0F4C81 / #A43555 / #227450 / #D69C2F / #5F4B8B | vardiya kutuları, panelle aynı; bilgi taşır (pozisyon), süs değil. Komi üstünde koyu, ötekilerde beyaz yazı. `toneStyle(pos)` + `bg-tone` ile verilir. |

Koyu bantta metin: `text-milk` başlık, `text-foam-ink` (#CFC6BC) ikincil.

**Tip:** `font-display` = Bricolage Grotesque (başlıklar, 700–800, sıkı aralık) ·
`font-sans` = Inter (gövde, düğme, ürün ekranları — panel de Inter; mockup'lar gerçek ürünle aynı sesi verir).

| Sınıf | Kullanım |
|---|---|
| `text-display` | yalnız sayfa H1 (kahraman) |
| `text-h2` | bölüm başlığı |
| `text-h3` | alt başlık |
| `text-lead` | başlık altı açıklama (≤ 62ch) |
| gövde | `text-base` (1rem/1.65) |

## 4. Düzen

- Kap: `Container` (max 1200px, `px-5 sm:px-8`). Metin satırı ≤ 62ch (`max-w-[62ch]`).
- **Sola hizalı** her şey; ortalama yalnız kapanış bandında bile yok — o da sola.
- Bölüm ritmi: `Section` (`py-20 sm:py-28`). Bölümler zemin rengiyle değil başlık ritmiyle ayrılır;
  ürün görseli olan yerde `foam` masa.
- Başlık bloğu: `SectionHeading` (H2 + lead). Üstüne etiket/eyebrow KONMAZ.

```
[Nav: logo  Modüller▾  Neden Shiftle  Fiyat iste  Kaynaklar▾ .......... Giriş yap (Ücretsiz başla)]

H1  "Haftanın vardiyası, ekibin işleri,            (Ücretsiz başla) (Nasıl çalışır?)
     ay sonu mesai. Hepsi tek yerde."              küçük not: 10 dakikada kurulum, kart gerekmez
┌─ foam masa ─ panel çerçevesi: canlı haftalık çizelge (tam genişlik) ─────────────────────────┐
│ Pzt 7  Sal 8  Çar 9  Per 10  [Cum 11]  Cmt 12  Paz 13   → vardiyalar güne güne düşer          │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
Bir iş günü      07:30 açılış listesi → 08:00 giriş → 11:00 görev → 15:30 devir notu → 16:00 havuz → ay sonu bordro
Modül gezgini    solda modül listesi (sekme) | sağda o modülün ekranı (foam masa)
Kurallar sistemde  mesai hesabı "fişi" (Elif, Aralık) + İş Kanunu / KVKK maddeleri
Ekibin cebinde   telefon çerçevesinde personel "Bugün" ekranı + 3 kısa madde
Fiyat            "Fiyat iste" düğmesi + koyu panelde herkese açık özellik listesi (rakam ve paket yok)
[espresso bant]  büyük kapanış başlığı + CTA → footer aynı bantta devam
```

## 5. Yasaklar (skill'in "şablon işareti" listesi + marka kararları)

- El yazısı / tek kelime vurgu YOK (Caveat, `ScriptWord`, `Scribble` emekli). Başlıkta tek kelimeyi
  renk/italik/kalınla ayırmak YOK.
- BÜYÜK HARF etiket, başlık üstü eyebrow YOK. (Ürün mockup'ı içindeki gerçek panel etiketleri hariç.)
- "A · B · C" orta noktalı meta dizisi, "KELİME — parça" etiketi, düğme/link metnine "→" eklemek YOK
  (ok gerekiyorsa lucide `ArrowRight` ikonu, düğmenin içinde, yalnız birincil eylemde).
- Mono font YOK. Krem/terracotta/adaçayı/grain YOK. Stok fotoğraf YOK. Rakip marka adı YOK.
- Aynı yuvarlak kart ızgarası + aynı gri gölge kalıbı YOK: paralel öğeler tek çerçeve içinde
  sütun/satır olarak, ayırıcı çizgiyle. Gölge yalnız ürün çerçevesinde (yükseklik anlatır).
- **Hareket (v5, "sinematik kaydırma"; v4'ün "sayfada tek imza anı" kuralı kullanıcı isteğiyle kalktı).**
  Koyu sahne (`night` zemin, `.stage`), kelime kelime yükselen dev başlık (`text-mega`), kaydırdıkça
  doğrulan ürün, sabit kalan "bir iş günü", üst üste binen modül kartları, akan yazı şeridi,
  `data-rise` ile bölüm girişleri, canlı ışık zemini. Koyu zeminde `crema` başlık vurgusu olabilir.
  Şartlar: her hareket reduced-motion'da durur ve içerik bitmiş hâlde görünür; JS yoksa hiçbir şey
  gizli kalmaz; sürekli akan şeridin durdurma düğmesi vardır; yalnız transform/opacity; bounce yok.

- **Sayfa görselleri** ürünün gerçek davranışından çıkar (`components/product/*`, `components/visuals/*`).
  Yayında olmayan modülde (stok, hijyen) sahte arayüz yerine Hairline çizgi figürü (`@lucasmarkes/hairline`, MIT).
  Etkileşimli denemeler "örnek veri, kaydedilmez" diye etiketlenir.
- **İddia kuralı:** kopyaya özellik yazmadan önce `src/` ve `web/` içinde doğrula; yoksa "Yakında" de.
- 01/02/03 numaralandırma yalnız gerçek sıra/zaman varsa (kurulum adımları, gün akışı).

## 6. Kalite tabanı

375px'e kadar duyarlı · görünür klavye odağı (`focus` #B45309 halka — crema beyazda 2.1:1 kalır, kullanma) · `prefers-reduced-motion`'da hareket yok ·
AA kontrast · hydration güvenli (render'da `Date`/`Math.random` yok; hareket mount sonrası) ·
Türkçe "sen" dili, cümle düzeninde büyük harf, düğme ne yapacağını söyler ("Ücretsiz başla").
Görsel kontrol: Browser paneli ekran dışı bölümleri basmayabilir → bölümü görünür alana kaydırıp bak.

## 7. Ortak dosyalar (yalnız Müdür değiştirir)

`app/globals.css`, `app/layout.tsx`, `components/ui.tsx`, `TASARIM.md`, `lib/config.ts`.
Ürün minyatürleri `components/product/*` (tek ajan sahibi). İçerik `lib/content.ts`, `lib/modules.ts`
(kopya yeniden yazılabilir; veri yapısı bozulmaz).

## Sayfa açılışları ve butonlar (v5.1)
- Her menü sayfasının açılışı farklıdır: modüller dağıtılan karo masası; modül detayı kendi rengi ve canlı sahnesi; Neden Shiftle dağınık mesajlar; Fiyat iste ekip sayısı sürgüsü ve form; Rehber dergi kapağı. Ana sayfa sahnesi alt sayfalarda tekrarlanmaz.
- Butonlar yalnız `buttonClass` / `.btn`: hap biçimi, zemin alttan dolar, ok döner.
- Üst menü yüzen koyu kapsül; altında kaydırma ilerlemesi. Kapanış crema, footer koyu.
- Canlandırmalar bir kez oynar ("Tekrar oynat" ile yeniden); hareket kapalıyken bitmiş hâl görünür.

## Akış (v5.2)
- Ana sayfa bölümleri `Thread` (çizilen ip + soru) ile bağlanır; alt sayfalar `NextUp` ile zincirlenir.
- Bölüm başlıkları yalnız `SectionHeading` ölçeğinde.
- Footer alışılmış düzendedir: marka, üç sütun, alt satır. Dev yazı veya dev satır konmaz.
  Alt satırda görünen yalnız telif, "İletişim" ve e-postadır (v5.8). Ad, yer, telefon ve sunucu firması "İletişim"e basınca aynı yerde açılır;
  yönetmelik bu bilgileri ana sayfada ve bu başlık altında istediği için silinmez.

## Ürün örnekleri ve küçük işler (v5.3)

- **Örnek ekranlar panelin bugünkü hâlidir.** Ortak kişiler ve hafta `product/parts.tsx` (`PEOPLE`) ile
  `planner.ts` (`INITIAL`) içinde; bir ekranda "Mert cumartesi 16:00" ise hepsinde öyledir. Panel değişince önce bunlar güncellenir.
  Ekranlar kendi genişliğine göre düzen alır (`@container`), ekran genişliğine göre değil. Ad ve saat kısaltılmaz.
- **Sahne içi hareket: `.act`.** Ekran parçaları olay sırasıyla yerine gelir (`at(ms)`); türleri `act-left`, `act-pop`,
  `act-grow-x/y`, `act-sheet`, `act-now`, `act-out`. Sahnede (`.story-screen`) sıra o adıma gelince, başka yerde kapsayıcı
  `data-play` ile ekrana girince bir kez oynar. JS yoksa ve azaltılmış harekette bitmiş hâli görünür.
- **Kahraman hikâyesi (v5.6):** imleç dört bölüm oynar: açık vardiyayı ver → fazla saati gör → haftayı yayınla → gelemeyenin yerine bul. Bölümler `hero/StoryRail`'den tek tek de oynatılır; çizelgeye dokunulunca durur, ekrandan çıkınca bekler. İmleç gerçek düğmelere basar, ziyaretçi aynı işleri kendisi yapabilir. Yapılanın karşılığı çalışanın telefonunda görünür (`hero/StaffPhone`; dar ekranda bildirim). Sıra ürüne uyar: taslak vardiya ekibe sorulmaz, önce yayın.
- **Sahne imleci (`product/Hand`):** bir sonucun sebebi görünsün diye düğmeye gelir ve basar; basış `at + 1100 ms`, sonuç ondan sonra gelir. Sahnede tek imleç olur.
- **Küçük işler (`cine/DetailBoard`):** ana modüllerin dışındaki işler (pilotta 11, açıkken 13), her karo üründen tek anı büyütür.
  Masaüstünde 4+2 / 2+4 / 4+2 / 2+4 / 2+2+2 (açıkken altına 4+2), telefonda yana kayan şerit. Yeni özellik eklenince yeni bölüm değil, buraya karo; `Strip count` da artar.
- **Şube ekranı (`product/BranchScreen`, v5.8):** açık yüzde kod, koyu yüzde şube adı, gün, dönen saat ve kodun ömrünü gösteren çubuk. Ölçüler kabın genişliğinden (`cqi`) gelir;
  sahnede bir kez dakika döner (`.drum`, `.code-in`, `.minute-*`). Saat kadranı çizilmez. Metinde "şube cihazı" denir; "tezgâhtaki tablet" yazılmaz, her işletmede tablet yoktur. Kod örnektir, hiçbir yere bağlanmaz.
- **Denetime hazırlık (`cine/AuditReady`, v5.7):** kendi listen → bulunan eksik → imzalı döküm; altında denetçinin baktığı dört yer ve önceden nasıl hazır tutulduğu.
  Denetçi soru sorup kayıt beklemez, kendi kontrol eder; metin böyle yazılır.
  Denetimin sonucu için söz verilmez ("sorun çıkmaz", "garanti" yazılmaz); mevzuat maddesi veya hazır denetim listesi varmış gibi anlatılmaz.
- **Yeni modül eklemek:** `lib/modules.ts` kaydı + `ModuleIcon` + `ModuleOpening` THEME + `ModuleScene` sahnesi + `MiniVisual`
  + `[slug]/page.tsx` `Visual` ve `CLOSING`. Metindeki her iddia önce kodda doğrulanır.

## Telefon (v5.4)

- **Alt alta yığma.** Sıralı adımlar ve karolar telefonda `cine/Strip` ile yana kayar: parmakla, altındaki/üstündeki
  dilim çubuğuyla veya iki okla. Modül kartları ve footer iki sütundur. Uzun örnek ekran `product/Peek` ile üstten gösterilir, altı yumuşak biter.
- **İlk ekran:** başlık, cümle, birincil düğme ve örnek panelin başı kaydırmadan görünür. İkincil düğme telefonda çerçevesizdir.
  Yan tutulan telefon için `short:` (yükseklik ≤ 30rem) boşlukları kısar.
- **Dokunma:** her hedef en az 44 px; form alanı yazısı en az 16 px (yoksa iOS yakınlaştırır). Sürüklenen alan (`BeforeAfter`)
  yatay harekete yanıt verir, dikey hareket sayfayı kaydırır.
- **Örnek ekranların yazısı** dar kapta büyür (`@container panel`, `globals.css`). Sığmayan sütun çıkarılır; ad ve saat kısaltılmaz, üstünden çizgi geçmez.
- **Karşılaştırma tablosu** telefonda özellik adı üstte, iki değer altta; sütun adları yukarıda sabit kalır. Yana kaydırma yok.
- **Yazı tipleri:** Inter yalnız ağırlık ekseniyle, Bricolage ağırlık + `opsz` ile iner (toplam 237 KB). Yeni eksen ekleme;
  Inter'in büyük boy harf aralığı `--text-*--letter-spacing` ile ayarlıdır.
- **Bitti demeden:** 320, 390, 430, 844×390 ve masaüstü 1440'ta taşma ve kesik yazı yok; masaüstü değişmemiş.

### v5.5 küçük düzeltmeler (2026-12-23)
- Zeminli (`bg-foam`) bölüm ip cümlesine yapışmaz: boşluk kutunun dışındadır (`.flow .thread + div:has(> section.bg-foam)`).
- Sitede ve panelde fiyat rakamı YAZMAZ (2026-12-28). Fiyat `/fiyatlar` formuyla istenir: üç adım (işletme, ihtiyaç, iletişim) → site sunucusu → API → yönetimdeki İstekler.
- SSS geniş ekranda iki sütun: başlık solda sabit, sorular sağda. Modül sayfasında özellikler kart değil, çizgili listedir.
- Footer'da modül listesi geniş ekranda iki sütuna bölünür.

## Ay sonu (v5.9)

- **Örnek veri tek yerde:** `product/month.ts` (Aralık 2026; Elif ödenecek ₺37.140, toplam ödenecek ₺261.440). Bordro, cetvel ve hesap pusulası (`product/PaySlip`) buradaki rakamları gösterir; "bugün" 11 Aralık olan telefon ekranlarında biten ay Kasım'dır.
- **`cine/MonthEnd`:** crema masada Puantaj Cetveli, üstüne binen onay telefonu, altında gerçek sırayla dört numaralı adım. Tek imleç.
- **Modül** sayısı 12 (pilotta 10).
- **İddia kuralı:** resmî bordro, vergi ya da SGK hesabı yapılıyormuş gibi yazılmaz; bunlar mali müşavirde kalır.

## Arama ve paylaşım (v5.10, 2026-12-30)

- **Sayfa bilgisi** `lib/seo.ts` › `pageMeta({ title, description, path })` ile yazılır; başlık ve açıklama her sayfada farklıdır. Modüllerinki `lib/modules.ts` › `seo`.
- **Yeni sayfa:** `app/sitemap.ts`'e ekle, `npm run build && npm run check:seo` çalıştır (pilot bayrağıyla da).
- **Henüz olmayan modül** her yerde "Planlanıyor" yazar ("Yakında" denmez), sayfasında "Ücretsiz başla" çağrısı olmaz (`CtaBand planned`).
- **JSON-LD** yalnız ana sayfada site adı, modül sayfasında görünen sayfa yolu. SSS, yazılım ya da puan şeması eklenmez.
- **Vardiya çizelgesi:** örnek hafta `lib/schedule-example.json`; değişince `node scripts/make-schedule-xlsx.mjs` ile dosyalar yeniden üretilir. Kurgusal olduğu yazılı kalır.

## Yeni özellik anlatmak (v5.11, 2026-12-30)

- **`openings/Moments`:** modül sayfasında ürün masasının altında iki ya da üç panel; her biri bir cümle ve o anın minyatürü. Burada anlatılan iş "Neler var?" listesinde bir daha yazılmaz.
- **Minyatürler** (`product/PublishCheck`, `DayClose`, `InviteCode`, `ClockHistory`, `StaffScreens` içinde `StaffShiftScreen`, `BreakCard`, `OfflineClock`) paneldeki pencerelerin sözlerini taşır; panel değişince bunlar da güncellenir.
- **Personel telefonu (`StaffApp`)** hep beş başlıktır: pilotta "Saat" yerine "Vardiya" gelir.
- **Varsayılanı söyle:** baştan açık gelen kural (yalnız QR, internetsiz kaydın onaya düşmesi) metinde açıkça yazar.

## Sektörler (v5.12, 2026-12-31)

- **Tek sektörün adı** yalnız `/sektorler` sayfalarında, ana sayfadaki `cine/SectorStart` bölümünde ve onlara giden menü bağlantılarında geçer. Metnin geri kalanı yine "işletme", "şube", "ekip" der.
- **İçerik** `lib/sectors.json` panelde kurulan paketin aynısıdır; üretilir, elle yazılmaz (`tests/Shift.Tests/SectorSiteFileTests.cs`). Sitenin kendi metni `lib/sectors.ts` › `COPY`; yeni sektör eklenince oraya kayıt açılır.
- **İstemciye json inmez:** `SectorStart`, menü ve diğer istemci bileşenleri yalnız gereken alanları sunucudan prop olarak alır.
- **Sayfa:** bütün maddeler HTML'de durur; dar ekranda listeler katlanır (`sectors/FoldOnPhone`), JS yoksa açık kalır. Listeler "örnek" diye yazılır, resmî form gibi anlatılmaz.

### Sektör sayfalarının görünümü (v5.13, 2027-01-01)

- **Görsel, alanın kendi verisidir.** Hazır ikon çizimi, eş kart ızgarası, eğik kart, krem zemin yok (denendi, yapay durdu).
- **Dizin** koyu açılışta 24 saatlik eksen: her alan bir satır, çubuğu paketteki çalışma saati (`sectors/SectorRow`, `openSpan`). Aynı satır detayda "Benzer alanlar"da açık zeminde kullanılır.
- **Detay açılışı** `COPY.tone` rengi + `SectorScene`: `COPY.scene` ile seçilen kendi listesi işaretlenir. Ölçülü maddede örnek değer yazar, "Örnek veriyle canlandırma" notu kalır. Art arda gelen iki alan aynı renkte olmaz.
- **Listeler** kutusuz: kalın çizgili bölüm, solda günün anı, sağda liste. Denenebilir (`.tick-list`), "kaydedilmez" yazısı kalır.
- **Çizelge** `PanelFrame` içinde `SectorWeek`: pozisyon ve saatler paketten, kişiler örnek.
- **Menü** solda gruplu adlar, sağda üzerine gelinen ya da odaklanan alanın listesinden ilk üç madde.
