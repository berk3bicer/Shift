# Shiftle Panel — Tasarım Şartnamesi (v2.1)

> Panelde (`web/`) arayüz kodu yazan herkes (insan ya da ajan) bu dosyaya uyar.
> Token'lar `app/globals.css`, bileşenler `components/ui/`, durum eşlemeleri `lib/status.ts`.
> Bu dosyayla çelişen eski kod "henüz taşınmamış" demektir, örnek alınmaz.

## 1. İlke

**Sakin, okunaklı, minimalist bir iş aracı.** Kafe/restoran yöneticisi günde onlarca kez açar;
her ekran tek bakışta okunmalı. Süs yok, gürültü yok, her öğenin bir işi var.

- Sıcaklık **kimlikte** kalır (kırık beyaz zemin, sıcak gri çizgiler, espresso, amber vurgu), ama bağırmaz.
- **Birincil eylem espresso** (`Button variant="primary"`). Amber artık buton zemini DEĞİL.
- **Amber = marka aksanı:** aktif gösterge, odak halkası, "bugün", okunmamış nokta. Az kullan.
- Renk anlam taşır: yeşil = olumlu/tamam, sarı-turuncu = bekliyor/dikkat, kırmızı = red/acil/hata, mavi = sürüyor/bilgi.
- Hiyerarşi önce **boyut + ağırlık + boşlukla**, sonra renkle kurulur.

## 2. Token'lar (Tailwind sınıfı olarak)

| Rol | Sınıf | Not |
|---|---|---|
| Ana metin | `text-ink` | başlık, değer |
| Güçlü ikincil | `text-ink-soft` | form etiketi, menü öğesi |
| İkincil metin | `text-muted` | açıklama, meta (AA 5.9) |
| Üçüncül | `text-faint` | placeholder, ikon, zaman damgası |
| İçerik zemini | `bg-canvas` | sayfa zemini (kabuk verir) |
| Kart/modal/input | `bg-surface` | beyaz |
| İkincil dolgu | `bg-subtle` | hover, tablo başlığı, pasif alan |
| Çizgi | `border-line` / `border-line-strong` | hairline / input kenarı |
| Birincil eylem | `bg-primary text-on-primary` | sadece Button içinde |
| Aksan | `bg-accent`, `bg-accent-soft`, `text-accent-ink` | vurgu |
| Durum | `success / warning / danger / info` + `-soft` + `-ink` | rozet/uyarı |

**Yasak:** Tailwind'in ham paleti (`red-*`, `green-*`, `emerald-*`, `amber-*`, `gray-*`, `slate-*`,
`blue-*`, `indigo-*`), bileşen içinde sabit hex (istisna: `Avatar` paleti, API'den gelen pozisyon
`colorCode`), `text-white/..` alfa beyazlar. Eski adlar (`paper`, `cream`, `signal`, `sage`, `terra`,
`paper-deep`, `signal-deep`) yalnız geçiş uyumluluğu için duruyor — **yeni kodda kullanma.**

## 3. Tipografi

Tek aile: **Inter** (opsz ekseni açık). Gövde 14px, satır 20px. Tek istisna vardiya kartı: dar sütunda saat kısaltılmadan sığsın diye **Geist** (`lib/card-font.ts`); başka yerde kullanma.

| Kullanım | Sınıf |
|---|---|
| Karşılama başlığı (Ana Sayfa) | `text-display` (28px/600) |
| Sayfa başlığı h1 | `text-title` (22px/600) — `PageHeader` verir |
| Kart/bölüm başlığı h2 | `text-heading` (15px/600) — `CardHeader` verir |
| Gövde | `text-sm` (14px) · yoğun satırlarda `text-[13px]` |
| Meta | `text-xs` (12px) |
| Grup etiketi (kenar menü) | `text-label` (11px/500), cümle düzeni. BÜYÜK HARF etiket ve başlık üstü küçük yazı yok |

- **En küçük punto 11px.** `text-[10px]` yasak.
- Rakamlar (saat, tutar, sayaç, tablo): `tabular-nums`. `font-mono` ve `font-display` **kullanma.**
- Başlıklar kısa ve Türkçe; parantez içinde İngilizce karşılık yok ("Puantaj", "Puantaj (Time Clock)" değil).
- Emoji yok. Ok/çarpı karakteri (`→ ← ✕ ×`) ikon yerine kullanılmaz → lucide `ArrowRight`, `ChevronRight`, `X`.

## 4. Metin dili

- **"Sen" dili**, kısa ve net: "Görev ekle", "Henüz görev yok", "İlk görevi ekleyerek başla."
- Hata mesajı suçlamaz, ne yapılacağını söyler: "Saat aralığı çakışıyor. Başka bir saat seç."
- Buton metni fiille başlar: "Kaydet", "Davet gönder", "Onayla", "Reddet". "Tamam/Evet" yerine eylemin adı.
- Tarih: `lib/date.ts` → `formatDayLong` ("11 Aralık Cuma"), `formatDayShort` ("11 Ara"), `formatDayRange`,
  `formatMonthYear`. Ekranda ISO (`2026-12-11`) gösterme. "Bugün" = `todayIso()` (İstanbul).
- Saat: vardiya/puantaj ISO'ları "duvar saati" → `formatTime(iso)` (lib/date). **`toLocaleTimeString` kullanma** (3 saat kaydırır).
- Tutar/süre: `lib/format.ts` → `formatMoney`, `formatDuration`, `formatHours`.

## 5. Bileşenler (`import { … } from "@/components/ui"`)

| İhtiyaç | Bileşen |
|---|---|
| Buton | `Button` (variant: primary · secondary · ghost · danger · danger-soft · success; size: sm · md · lg; `loading`, `leftIcon`, `rightIcon`, `fullWidth`) |
| Buton görünümlü link | `ButtonLink` |
| Sadece ikon | `IconButton label="…"` (label zorunlu) |
| Metin/sayı/tarih girişi | `Input` (mobil/auth'ta `controlSize="lg"`) |
| Çok satır | `Textarea` |
| Seçim | `Select` (genişlik `wrapperClassName`) |
| Onay kutusu | `Checkbox` (bir `<label>` ile sar) |
| Etiket + hata | `Field label htmlFor error hint optional` — kontrole aynı `id` |
| Kart | `Card` + `CardHeader` (title, description, icon, actions, divider) + `CardBody` + `CardFooter` |
| Durum rozeti | `Badge tone dot` — ton `lib/status.ts`'ten. Beklenen, olağan durum (Aktif, Tamamlandı, Hesaplanmadı) `quiet`: nokta + düz yazı. Renkli kutu dikkat isteyene kalır |
| Modal | `Modal` + `ModalBody` + `ModalFooter` (koşullu render; form'u Modal'ın içine koy) |
| Onay sorusu | `useConfirm()` → `await confirm({ title, description, confirmLabel, tone: "danger" })` |
| Sayfa başı | `PageHeader title description actions` |
| Boş durum | `EmptyState icon title description action` (sayfada tek başınaysa `bordered`) |
| Geri bildirim bandı | `Alert tone title onDismiss` |
| Kişi | `Avatar name size` |
| Tablo | `Table` + `THead` + `TBody` + `TR` + `TH` + `TD` (sayılar `align="right"`) |
| Özet sayılar | `StatGroup` içinde `StatCard label value hint href attention` — tek kart, hücreleri ince çizgi ayırır; ayrı ayrı kutu dizme |
| Ayar bölümü | `FormSection title description` — solda ad ve açıklama, sağda kart. Kaydet için `settings/SaveButton` (form değişince koyulaşır) |
| Hafta/gün/ay gezgini | `PeriodNav label` + `PeriodLabel`, okları ghost |
| Kayan menü | `shell/NavScroll` — kenarlar solar, açık sayfa görünür alana gelir |
| Filtre/sekme | `SegmentedControl options value onChange label` |
| Yükleniyor | `Spinner`, `Skeleton` |

**Kural:** buton/input/modal/rozeti ham sınıf dizisiyle yeniden yazma. Bileşen bir şeyi
desteklemiyorsa önce bileşene prop ekle (Müdür onayıyla), sayfada kopya üretme.

## 6. Sayfa iskeleti

```tsx
<PageHeader title="İzinler" description="Ekibin izin taleplerini incele ve yanıtla." actions={<Button leftIcon={<Plus />}>İzin ekle</Button>} />
<div className="space-y-6"> …kartlar… </div>
```

- Kabuk (`app/(app)/layout.tsx`) kenar menüyü, zemini ve dış boşluğu verir. Sayfa kendi `max-w` / `p-*` sarmalayıcısını eklemez.
- Bölümler arası `space-y-6`; ızgara aralığı `gap-4` (kartlar) / `gap-6` (ana sütunlar).
- Ana Sayfa iki soruya cevap verir. Solda "bugün ne oluyor": `DayTimeline` (başta şu an kaç kişi var, sırada kim geliyor ve çıkıyor; altında saat çizgisi, en altta yarının özeti), "Bugünün işleri" ve vardiya notları. Sağda "benden ne bekleniyor": "Dikkat isteyenler", izinler, havuz ve takas onayları. Bir şey beklemiyorsa sağ sütun hiç çıkmaz. Dar ekranda beklenenler üstte.
  - Saat çizgisi ince kalır: siyah çizgi şu an, geçen kısım soluk (`bg-tone-past`), kalan dolu, açık vardiya çerçeveli. Görev adı grupta bir kez, saat sağda yazar; çubuğun üstüne yazı konmaz.
  - "Dikkat isteyenler" önem sırasındadır: şu an olan (giriş yapmayan, sınır dışı ölçüm), birinin beklediği (talepler), sonra plan. Yeni satır eklerken yerini düşün. İlk beşi görünür, kalanı "konu daha" ile açılır.
  - Başlığın yanında beş kısayol (`Shortcuts`): sık yapılan iş, tek dokunuş. `?yeni=1` ile gidilen ekranda pencere açık gelir. Altıncısını ekleyeceksen birini çıkar.
  - Yerinde sonuçlanan talep (izin, havuz, takas) kendi kartında durur, "Dikkat isteyenler"de bir daha yazmaz. "Bugünün işleri" de öyle: geciken görev ve liste yalnız orada, "Gecikti" etiketiyle.
  - Vardiya notları kartı hep görünür; son yedi günün en yeni üç notu, okunmayanda turuncu nokta.
  - Sayı kutusu ve "bekleyen yok" diyen boş kart koyma; bir bilgi tek yerde dursun.
- Kart içi: başlık `CardHeader`, liste satırları `divide-y divide-line`, satır `px-5 py-3.5`.
- Tablo kartı: `<Card className="overflow-hidden"><Table>…</Table></Card>`.
- Filtre çubuğu PageHeader'ın `children`'ında ya da ilk kartın üstünde: `flex flex-wrap items-center gap-2`.
- Tablo ve liste satırındaki eylemler geri planda durur (`text-faint!`), imleç ya da klavye satıra gelince koyulaşır (`group/row`).
- Sayfanın birincil butonu boş durumdayken bir kez görünür: `EmptyState`'te varsa `PageHeader`'a koyma.
- İç içe köşede iç yarıçap = dış yarıçap − aradaki boşluk. Kart içine gölgeli kart koyma.
- Süs olarak renkli sol/üst şerit yok. Vardiya kartı (`ShiftCard`): kartın tamamı pozisyonun dolu renginde (`bg-tone-solid`, yazı beyaz; `isLightTone` ise renk aynen kalır, yazı koyu). Kişi satırında kart yalnız saati taşır ("08:00–16:00"), isim satır başındadır; satırı olmayan yerde (açık vardiyalar, telefon) `title` verilir. Çerçeveli beyaz kart = açık vardiya. İsim ve saat hiçbir genişlikte kısaltılmaz, sığmayan alt satıra iner. Kartta ikinci satır yalnız sıra dışı durumda çıkar (başka görev, havuzda, yerine kişi aranıyor). Taslak karta yazılmaz, kesikli kenar da olmaz: sayısı gün başlığında ve "Haftayı yayınla" düğmesinde durur, açılan pencere söyler. Amaç görevleri okumadan sayabilmek; renk alanla güçlenir, parlaklıkla değil.
- Çizelge (`WeekGrid`, md ve üstü): satır = kişi, sütun = gün. Üstte açık vardiyalar satırı, altında görev bantları (`bg-tone-soft`, yalnız görev adı) ve bandın altında o görevin kişileri. Her bilgi tek yerde: kişi satırında ad ve haftalık saat, gün başlığında yalnız gün ve varsa taslak sayısı; toplamlar, kanun denetimi ve maliyet tablonun altında kapalı `FoldCard` satırlarında. Baş harf dairesi, bantta kişi sayısı, "+1 açık", "45 saatin kaçı" gibi tekrarları geri ekleme. Gün başlığı ve kişi sütunu kaydırınca yerinde kalır; sayfa değil tablo yana kayar. Telefonda aynı veri tek gün olarak `DayAgenda` ile çizilir. İkisi de `lib/schedule-grid.ts` okur; sayma ve yerleştirme kuralı bileşene yazılmaz.
- Ekip (`TeamBoard`, `lib/team-groups.ts`): çizelgeyle aynı mantık; pozisyon bandı (ad, saat ücreti) ve altında kişileri yan yana. Bant da kişi de tıklanır, düzenleme penceresi açılır (`PositionModal`, `MemberModal`). Kişide yalnız sıra dışı olan yazar: rol Personel değilse, davet bekliyorsa, menüde seçili şubeden başka yerdeyse. E-posta, özel ücret ve KVKK tarihi pencerededir; satıra düğme, "Aktif" rozeti ya da kişi sayısı ekleme.
- Raporlar (`HoursReportBoard`, `lib/hours-report.ts`): solda ayın haftaları (sütun), sağda pozisyon bantlarının altında kişiler (çubuk). Haftaya tıklayınca kişiler o haftanın saatiyle görünür. Kişi çubuğu pozisyon renginde, fazla mesai her iki grafikte `bg-espresso`. Saatler "8 sa 29 dk" yazılır ve bordronun hesabından gelir; ücret burada yazmaz (Bordro'da). Kaydı olmayanlar satır almaz, altta adları yazılır.
- Personelin "Vardiyalarım" ekranı (`MyWeekCard`, `lib/my-weeks.ts`): hafta = tek kart, gün = tek satır (40px), kartta saat ve görev. Biten vardiya `bg-tone-soft`, bugün `bg-accent-soft` satır; boş gün "Boş", onaylı izin "İzinli".
- Yazdır ve paylaş (`SheetModal`, `lib/schedule-sheet.ts`): çizelge tuvale tek görsel olarak çizilir; önizleme, kâğıt ve paylaşım aynı görseldir. Herkesin önünde durduğu için ücret, haftalık saat, müsaitlik ve izin yazılmaz. Çizelge kartının rengi değişirse burası da değişir.
- Çizelgede ücret yazmaz (ekran personelin yanında açık durur); satırda yalnız saat görünür.
- Pozisyon renkleri tek yerden gelir: `lib/position-color.ts`, 20 Pantone TCX rengi. Ekranda her zaman `positionTone()` ile gösterilir.
- Kart başlığındaki ikon kutusuz durur; ikon anlam katmıyorsa hiç koyma.
- Köşe: kart `rounded-xl`, buton/input `rounded-lg`, rozet `rounded-md`, modal `rounded-2xl` (bileşenler verir).
- Mobil (<640px): ızgaralar tek sütun, tablo yatay kaydırılır, birincil eylem görünür kalır.
- Üst çubuğun yüksekliği `--shell-top` (56px + telefonun çentik payı). Altına yapışan her şey `top-(--shell-top)` kullanır, `top-14` yazılmaz.

### Giriş ekranları
- `AuthShell`: form solda, 1024px ve üstünde sağda `AuthAside` (espresso zeminde örnek hafta; süs, hareketsiz, ekran okuyucudan gizli).
  Telefonda yalnız form. Yönetim girişi `plain`. Örnek adlar uydurmadır, gerçek kişi adı yazılmaz.

### Ana sayfa yerleşimi
- 1280px ve üstünde solda gün ve işler, sağda dikkat isteyenler ve notlar. Telefonda sıra: dikkat isteyenler, gün, işler, notlar.

### Ana ekrandan açılan uygulama (PWA)

- Kurulum daveti tek yerde: `shell/InstallCard`, ana sayfada selamın altında. Android'de "Yükle", iPhone'da "Nasıl?" (resimli üç adım). Kapatılınca 30 gün susar; kurulu uygulamada, bilgisayarda ve başlangıç rehberi açıkken çıkmaz. Hangisinin görüneceğine `lib/pwa.ts` karar verir.
- `shell/OfflineBar`: bağlantı yokken sayfanın üstünde. Sayfa kayıttan açıldıysa kaydın saatini yazar; eski bilgi hiçbir zaman tazeymiş gibi görünmez.
- `shell/RefreshOnReturn`: 2 dakikadan uzun aradan sonra ya da gün değişince sayfa kendini yeniler. Pencere açıkken yenilemez, yazılan yarım kalmasın.
- Bağlantı yokken personelin Bugün ve Vardiyalarım ekranları her zaman açılır (`keepOffline` bunları önceden saklar). Diğer sayfalar yalnız adresle ya da yenilenerek açıldıysa kopyadan gelir, yoksa `/offline` çıkar. Kopyalar çıkış yapınca silinir (`lib/device-cleanup.ts`); `/yonetim` hiç saklanmaz.
- Listeyi kendi durumunda tutan bileşen, sunucudan yeni `initial…` gelince onu almalı (`seenInitial` kalıbı, `TasksBoard`); yoksa yenileme ekrana yansımaz.
- Simgeye basılı tutunca çıkan kısayollar `app/kisayol/[yer]` üzerinden role göre açılır (yalnız Android; iPhone bunu desteklemiyor).

### QR okutma

- Okuyucu tek yerde: `timeclock/ClockScanner` (personelin Giriş / Çıkış ekranı; "yalnız QR" ayarı açıksa telefonda Puantaj da). Kodu telefonun kendi kamerası da açabilir (`/qr`), ama iPhone onu uygulamada değil Safari'de açar.
- "Yalnız QR" kapalıyken ana düğme "Giriş yap", altında sade "QR okut". Açıkken tek düğme kalır: "QR okutup giriş yap".
- Kodun içeriği `lib/clock-qr.ts`'te hem yazılır hem okunur. Okunan adrese gidilmez, geçerliliğe sunucu bakar. Görüntü telefondan çıkmaz.

### Telefon bildirimi

- Başlık olayı söyler, metin kimi ve neyi: `"Süt dolabını düzenle" görevi sana verildi.` Yalnız "bir görev atandı" yazılmaz. Kişiye "sen" diye seslenilir. Tarih ve saat `DateText` ile yazılır.
- Gelen her push gösterilir (`public/sw.js`). Göstermemek iPhone'da aboneliği iptal ettirir. Uygulama öndeyken sessiz gösterilir, sesi zil çalar.
- Her bildirim ayrı durur, yenisi öncekini silmez. Dokununca ilgili sayfa açılır ve okundu sayılır; zilden okunan, telefonun bildirim ekranından da kalkar.
- Saati geçince anlamı kalmayan bildirim telefona 2 saatten sonra gelmez, diğerleri 3 gün bekler (`NotificationText.KeepFor`). Yeni tür eklenince burası da düşünülür.
- `lib/push-client.ts` `syncPush`: uygulama açılınca ve girişten sonra cihazla sunucuyu eşitler, düşen aboneliği yeniler. "Kapat" diyene dokunmaz.

## 7. Etkileşim ve erişilebilirlik

- Her ikon-buton `IconButton label`. Her input bir `Field` etiketiyle (`htmlFor` = `id`).
- `window.confirm` / `window.alert` yok → `useConfirm` / `Alert`.
- Hata bandı `Alert tone="danger"` (role=alert). İşlem sonucu `Alert tone="success"` + `onDismiss`.
- Yüklenirken butonda `loading`; liste yenilenirken satırı silme, `opacity-60` ile soldur.
- Dokunma hedefi mobilde ≥ 40px: `Button`, `IconButton`, `Input` telefonda kendiliğinden 40px olur. Yan çevrilmiş telefon da telefondur: yükseklik ve girdi puntosu `sm:` ile değil `desk:` / `touch:` ile yazılır (`globals.css`); personel ekranında `size="lg"`.
- Yan çevrilmiş telefonda kenara yapışan her düzen `env(safe-area-inset-left/right)` payı bırakır (kamera altında kalmasın). Tarih ve saat kutularının Safari görünümü `globals.css`'te tek yerde; bu kutuları iPhone'da da dene, Chrome taşmayı göstermez.
- Kapalı buton soluk renk değil, düz gri (bileşen verir). `loading` butonun rengini ve genişliğini korur.
- Hareket: yalnız bileşenlerin kendi geçişleri. `animate-in`, `zoom-in-*`, `animate-ping` yok.
  Eğriler `--ease-out` / `--ease-in-out` (globals.css), bounce yok, sık eylem ≤200ms. Mevcut dil:
  Button basınca 0.97 + sağ ok hover'da 2px; SegmentedControl kayan seçim kutusu; Checkbox tik
  çizilerek gelir (`.ui-check`); tamamlanan metin `.ui-strike` + `data-on`; Alert `animate-rise-in`; sayfa geçişi `template.tsx` (220ms rise-in); kanban
  sürüklemede kart soluklaşır, hedef sütun vurgulanır, bırakılan kart `animate-pop-in`.
  Hepsi `prefers-reduced-motion`'da kapalı.
- Çizelgede sürükleme (`useShiftDrag`): fare hemen, parmak basılı tutunca başlar; Esc vazgeçer, Alt/Option kopyalar.
  Yalnız saat çakışması bırakmayı durdurur (hücre ve etiket kırmızı), diğer engeller etikette bilgi olarak yazılır; söyleyecek bir şey yoksa etiket çıkmaz.
  Her taşımanın "Geri al"ı vardır. Sürükleyerek yapılan her şey karta tıklayınca açılan pencereden de yapılır.

## 8. Durum eşlemeleri (`lib/status.ts`)

`TIME_OFF_STATUS`, `TIME_OFF_TYPE`, `TASK_STATUS`, `TASK_PRIORITY`, `POOL_STATUS`, `metaOr(map, key)`.
Ekranda durum rengi/etiketi için inline eşleme yazma; eksikse buraya ekle.

> **Sınıf ezme:** `cn()` yalnız birleştirir, çakışma ÇÖZMEZ (tailwind-merge yok). Bir bileşenin
> varsayılan ölçüsünü/rengini ezerken Tailwind v4 `!` son ekini kullan: `className="w-40!"`,
> `className="size-10!"`. Son eksiz `w-40`, bileşenin `w-full`'üne CSS sırasına göre yenilebilir.

## 9. Doğrulama (iş bitmeden)

- `npx tsc --noEmit` temiz; değişen dosyalarda `npx eslint <dosyalar>` temiz.
- Değişen dosyalarda yasak taraması sıfır olmalı:
  `grep -nE "(red|green|emerald|amber|gray|slate|blue|indigo)-[0-9]|text-\[10px\]|font-mono|font-display|bg-signal|text-signal|animate-in|zoom-in|window\.(confirm|alert)|(confirm|alert)\([\"'\`]|☀|✕|&rarr;|&larr;" <dosyalar>`
  (`await confirm({…})` = `useConfirm`, serbest; yalnız metin argümanlı native `confirm("…")` yakalanır.)
- `next build` ajanlar tarafından koşulmaz (dev sunucusu açık); Müdür koşar.
