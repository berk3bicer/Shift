# Shiftle Panel — Tasarım Şartnamesi (v2.3)

> Panelde (`web/`) arayüz kodu yazan herkes (insan ya da ajan) bu dosyaya uyar.
> Token'lar `app/globals.css`, bileşenler `components/ui/`, durum eşlemeleri `lib/status.ts`.
> Bu dosyayla çelişen eski kod "henüz taşınmamış" demektir, örnek alınmaz.

## 1. İlke

**Sakin, okunaklı, minimalist bir iş aracı.** İşletme yöneticisi günde onlarca kez açar;
her ekran tek bakışta okunmalı. Süs yok, gürültü yok, her öğenin bir işi var.

- Sıcaklık **kimlikte** kalır (kırık beyaz zemin, sıcak gri çizgiler, espresso, amber vurgu), ama bağırmaz.
- **Birincil eylem espresso** (`Button variant="primary"`). Amber artık buton zemini DEĞİL.
- **Amber = marka aksanı:** açık sayfanın menü simgesi, "bugün", sıradaki iş, okunmamış nokta. Az kullan. Klavye odağı koyu halkadır (koyu yüzeyde `on-dark` ile açık).
- Renk anlam taşır: yeşil = olumlu/tamam, sarı-turuncu = bekliyor/dikkat, kırmızı = red/acil/hata, mavi = sürüyor/bilgi.
- Hiyerarşi önce **boyut + ağırlık + boşlukla**, sonra renkle kurulur.
- **Sade, boş demek değildir.** Renk işi olan yerde güçlü durur: görev renkleri, kişi yüzü, ilerleme çizgisi, durum karesi. Panelde tek koyu yüzey ana sayfadaki "şu an" bandıdır (`bg-espresso`), ikincisini ekleme.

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
| Sayfa başı | `PageHeader title description actions`. Telefonda başlık ve eylem aynı satırda, açıklama yalnız ekran okuyucuda; açıklama bir kural söylüyorsa `keepDescription` |
| Üç nokta menüsü | `ActionMenu label items`: telefonda ana düğmenin yanında, seyrek işler |
| Arama | `CommandMenu` (⌘K; telefonda `SearchButton`): sayfaları ve içlerindeki işleri bulur. Yeni bir ayar, düğme ya da bölüm eklenince `shell/search.ts` listesine bir satır yazılır: ad, tek cümle açıklama, ekrandaki tam adı (`at`). Seçilen yer `lib/spot` ile görünür yere kayar ve kısa süre amber çerçeve alır; hiçbir düğmeye kendiliğinden basılmaz |
| Simge karesi | `IconTile`: telefonda menü ve kısayol karoları |
| Boş durum | `EmptyState icon title description action` (sayfada tek başınaysa `bordered`). Görev renklerinde vardiya blokları, ortada koyu karede sayfanın simgesi; `compact` yalnız amber kare |
| Geri bildirim bandı | `Alert tone title onDismiss`. Düğme bandın çok altındaysa `ref={useReveal(sonuç)}`: telefonda sonuç ekrana kayar |
| Kişi | `Avatar name size` |
| Tablo | `Table` + `THead` + `TBody` + `TR` + `TH` + `TD` (sayılar `align="right"`) |
| Özet sayılar | `StatGroup` içinde `StatCard label value hint href attention` — tek kart, hücreleri ince çizgi ayırır; ayrı ayrı kutu dizme |
| Ayar bölümü | `FormSection title description` — solda ad ve açıklama, sağda kart. Kaydet için `settings/SaveButton` (form değişince koyulaşır) |
| Hafta/gün/ay gezgini | `PeriodNav label` + `PeriodLabel`, okları ghost |
| Kayan menü | `shell/NavScroll` — kenarlar solar, açık sayfa görünür alana gelir |
| Filtre/sekme | `SegmentedControl options value onChange label` (telefonda satırı doldurur) |
| Yükleniyor | `Spinner`, `Skeleton` |

**Kural:** buton/input/modal/rozeti ham sınıf dizisiyle yeniden yazma. Bileşen bir şeyi
desteklemiyorsa önce bileşene prop ekle (Müdür onayıyla), sayfada kopya üretme.

## 6. Sayfa iskeleti

```tsx
<PageHeader title="İzinler" description="Ekibin izin taleplerini incele ve yanıtla." actions={<Button leftIcon={<Plus />}>İzin ekle</Button>} />
<div className="space-y-6"> …kartlar… </div>
```

- Kabuk (`app/(app)/layout.tsx` + `shell/Shell.tsx`) menüyü, zemini ve dış boşluğu verir. Sayfa kendi `max-w` / `p-*` sarmalayıcısını eklemez.
- **Menü hiçbir şeyin üstünü örtmez.** 640px ve üstünde solda durur, açılınca içerik daralır; kapalıyken 68px'lik simge şerididir, adlar ipucunda yazar. Dışarı tıklamak ya da sayfa değiştirmek kapatmaz, yalnız düğmesi kapatır; seçim `shift_menu` çerezinde kalır. Hiç dokunulmadıysa 1024px altında şerit, üstünde açık gelir. Menü durumuna göre stil `wide:` / `rail:` ile yazılır.
- Telefonda (<640px) altta beş sekme: dört ana yer + "Menü" (`PhoneBar`, `phoneNavFor`). Menü alt çubuğun üstüne yaslı bir panel olarak açılır, perde yoktur, arkadaki sayfa kaydırılır; sayfa seçilince, "Kapat"a ya da Esc'ye basınca kapanır.
- Personel ekranı (`app/(staff)`) bilgisayar ve tablette aynı kabuğu kullanır (`Shell staff`, `staffNav`): yan menü, 1240px sayfa. Telefon düzeni ayrıdır ve değişmez; panele ait her sınıf `panel:` ile yazılır (`globals.css`), yan çevrilmiş telefon panel sayılmaz.
- Kenara yapışan her şey `--side` (menü), `--bar` (alt çubuk) ve `--shell-top` (üst şerit) değişkenlerini kullanır, sabit sayı yazılmaz.
- Bölümler arası `space-y-6`; ızgara aralığı `gap-4` (kartlar) / `gap-6` (ana sütunlar).
- Ana Sayfa iki soruya cevap verir. Solda "bugün ne oluyor": `DayTimeline` (başta şu an kaç kişi var, sırada kim geliyor ve çıkıyor; altında molada olanlar ve saat çizgisi, en altta yarının özeti), onun altında yan yana "Bugünün işleri" ve vardiya notları. Sağda "benden ne bekleniyor": "Dikkat isteyenler", izinler, havuz ve takas onayları. Bir şey beklemiyorsa sağ sütun hiç çıkmaz. Dar ekranda sıra: gün, beklenenler, işler, notlar.
  - Sayfa kısa kalır: her liste ilk birkaç satırını gösterir, kalanı "… daha" ile açılır (`MoreRows`). Yeni kart eklemek yerine bilgiyi var olan kartın içine koymayı dene.
  - Molada olanlar (`BreakBoard`) koyu bandın hemen altındadır: kalan süre geri, gecikme yukarı sayar, en çok geciken başta. Kimse molada değilse bölüm çıkmaz.
  - Günde sekizden çok satır varsa kart "Şu an / Bütün gün" diye ikiye ayrılır ve "Şu an" ile açılır: çalışanlar yan yana (`WorkingNow`), altında görevi ve çıkış saati ya da "Giriş yapmadı". Molada olan yalnız mola bölümünde yazar.
  - Karar düğmeleri (izin, havuz, takas) `DecideButtons`: kutunun altında, eşit genişlikte, Reddet solda, Onayla sağda.
  - Başlangıç kartı tek şerittir: numaralı adımlar ve yalnız sıradaki iş. Dünün kapanışı tarihin altında tek satır.
  - Koyu bant yalnız yayındaki planı anlatır: kaç kişi vardiyada, sırada ne var, şu an çalışanların yüzleri. Saat çizgisi çizelgeyle aynı bloklar: siyah çizgi şu an, geçen kısım soluk (`bg-tone-past`), kalan dolu, açık vardiya çerçeveli. Taslaklar altta "Taslak" bölümünde soluk durur, başlıkta sayılmaz; hepsi taslaksa başlık bunu söyler. Görev adı grupta bir kez, saat sağda yazar; bloğun üstüne yazı konmaz.
  - "Dikkat isteyenler"de karenin rengi türü söyler: kırmızı şu an oluyor, amber biri yanıt bekliyor, mavi plan işi. Satırlar önem sırasındadır: şu an olan (giriş yapmayan, sınır dışı ölçüm), birinin beklediği (talepler), sonra plan. Yeni satır eklerken yerini düşün. İlk beşi görünür, kalanı "konu daha" ile açılır.
  - Başlığın yanında beş kısayol (`Shortcuts`; telefonda yan yana beş simge karosu): sık yapılan iş, tek dokunuş. `?yeni=1` ile gidilen ekranda pencere açık gelir. Altıncısını ekleyeceksen birini çıkar.
  - Yerinde sonuçlanan talep (izin, havuz, takas) kendi kartında durur, "Dikkat isteyenler"de bir daha yazmaz. "Bugünün işleri" de öyle: geciken görev ve liste yalnız orada, "Gecikti" sözüyle.
  - Vardiya notları kartı hep görünür; son yedi günün en yeni üç notu, okunmayanda turuncu nokta.
  - Sayı kutusu ve "bekleyen yok" diyen boş kart koyma; bir bilgi tek yerde dursun.
- Kart içi: başlık `CardHeader`, liste satırları `divide-y divide-line`, satır `px-5 py-3.5`.
- Tablo kartı: `<Card className="overflow-hidden"><Table>…</Table></Card>`.
- Filtre çubuğu PageHeader'ın `children`'ında ya da ilk kartın üstünde: `flex flex-wrap items-center gap-2`.
- Tablo ve liste satırındaki eylemler geri planda durur (`text-faint!`), imleç ya da klavye satıra gelince koyulaşır (`group/row`).
- Sayfanın birincil butonu boş durumdayken bir kez görünür: `EmptyState`'te varsa `PageHeader`'a koyma.
- İç içe köşede iç yarıçap = dış yarıçap − aradaki boşluk. Kart içine gölgeli kart koyma.
- Süs olarak renkli sol/üst şerit yok. Vardiya kartı (`ShiftCard`): kartın tamamı pozisyonun dolu renginde (`bg-tone-solid`, yazı beyaz; `isLightTone` ise renk aynen kalır, yazı koyu). Kişi satırında kart yalnız saati taşır ("08:00–16:00"), isim satır başındadır; satırı olmayan yerde (açık vardiyalar, telefon) `title` verilir. Çerçeveli beyaz kart = açık vardiya. İsim ve saat hiçbir genişlikte kısaltılmaz, sığmayan alt satıra iner. Kartta ikinci satır yalnız sıra dışı durumda çıkar (başka görev, havuzda, yerine kişi aranıyor). Taslak karta yazılmaz, kesikli kenar da olmaz: sayısı gün başlığında ve "Haftayı yayınla" düğmesinde durur. "Taslakları göster" (tablonun sol üst köşesi) ya da gün başlığındaki "7 taslak" basılınca taslaklar dolu kalır, yayındakiler açık tona iner (`cardFace`, `faded`); ana sayfadaki taslak satırı `?taslak=1` ile böyle açar. Amaç görevleri okumadan sayabilmek; renk alanla güçlenir, parlaklıkla değil.
- Hazır kurulum (`setup/SectorPack`, `lib/sector-pack.ts`): kurulumun ikinci adımı ve `/hazir-kurulum` aynı bileşendir. Alana göre pozisyon, liste, görev ve kart tek çerçevede dört bölüm; baştan hepsi seçili, listeler kapalı gelir, işletmede olan "Zaten var" yazar ve gönderilmez. Sonradan değiştirilebileceği ekranda yazar.
- Çizelge (`WeekGrid`, md ve üstü): satır = kişi, sütun = gün. Üstte açık vardiyalar satırı, altında görev bantları (`bg-tone-soft`, yalnız görev adı) ve bandın altında o görevin kişileri. Her bilgi tek yerde: kişi satırında ad ve haftalık saat, gün başlığında yalnız gün ve varsa taslak sayısı; toplamlar, kanun denetimi ve maliyet tablonun altında kapalı `FoldCard` satırlarında. Baş harf dairesi, bantta kişi sayısı, "+1 açık", "45 saatin kaçı" gibi tekrarları geri ekleme. Gün başlığı ve kişi sütunu kaydırınca yerinde kalır; sayfa değil tablo yana kayar. Telefonda aynı veri gün gün `DayAgenda` ile çizilir. İkisi de `lib/schedule-grid.ts` okur; sayma ve yerleştirme kuralı bileşene yazılmaz.
- Vardiya penceresi (`ShiftModal`): eklerken haftanın günleri yan yana düğmedir ve birden çok seçilir; çakışan, izinli ve müsait olunmayan günler kaydetmeden önce günüyle yazılır. Pencere `ui-modal-steady` ile açılır: uyarı çıkınca üst kenar ve gün düğmeleri yerinden oynamaz. Saatlerin altında en çok üç sık kullanılan saat durur (`lib/common-times.ts`), yoksa bölüm çıkmaz. İzin yetkisi olan, ekleme penceresinde "Vardiya / İzin" seçer; izin formu İzinler sayfasıyla aynıdır (`RecordLeaveForm`).
- Duyuru: pencerede hedef seçilince altında kime gideceği ve hesabı olmayanlar yazar. Kartın altındaki "8 kişiden 5 kişi okudu" bağlantısı adları açar (`ReadersModal`, önce okumayanlar).
- Yayın penceresi (`PublishModal`, `lib/publish-check.ts`): "Haftayı yayınla" önce bunu açar. Sıra: gün gün kaç taslak yayınlanacağı (beşe kadar tek tek yazılır, geçmiş gün varsa söylenir), kime haber gideceği, sonra yalnız bulunan eksikler (boş başlık çıkmaz, aynı kişinin uyarıları adının altında toplanır). Denetim okunamazsa "eksik yok" denmez, "Kontrollerin bir kısmı alınamadı" ve "Yeniden dene" çıkar. Yazdırma ve paylaşma baştan yalnız yayındaki planı gösterir; taslak eklenince görselin üstünde "Taslak içerir" yazar. Hiçbiri yayını durdurmaz; sıkı kanun denetiminde gerekçe aynı pencerede istenir.
- Çizelge, telefon (`DayAgenda`, `lib/day-board.ts`): üstte yapışık gün şeridi (seçili gün dolu daire, altında o gün çalışan görevlerin renk noktaları, açık vardiya varsa boş halka; en çok dört) ve saat ekseni; altında vardiyalar kendi saatine oturan renkli bloklar (`ShiftBlock`), görev görev. Eksen haftanın en erken ve en geç saatinden çıkar, günden güne değişmez. Şu an siyah çizgi. Sağa sola kaydırınca gün değişir. Vardiya ekleme sağ alttaki "+", diğer işler üç noktada; "Yayınla" yalnız taslak varken görünür. Vardiyası olmayanlar altta ad olarak durur, dokununca o kişiye vardiya açılır.
- Ekip (`TeamBoard`, `lib/team-groups.ts`): çizelgeyle aynı mantık; pozisyon bandı (ad, saat ücreti) ve altında kişileri yan yana. Banda tıklayınca `PositionModal`, kişiye tıklayınca kişi sayfası (`/ekip/[id]`) açılır; geri dönünce arama (`?ara=`) ve kaydırma yeri durur. Kişide yalnız sıra dışı olan yazar: rol Personel değilse, hesabını açmadıysa (e-postalı "Davet bekliyor", e-postasız "Hesabı yok"), menüde seçili şubeden başka yerdeyse, süren giriş ya da çıkış listesi varsa. Satıra düğme, "Aktif" rozeti ya da kişi sayısı ekleme. "Kişi ekle"de e-posta isteğe bağlıdır; boşsa pencere "Davet kodu göster" seçeneğiyle açık kalır. Hesabını açmayan varsa listenin üstünde tek satır durur, işlemleri `PendingModal`'dadır. `InviteCodeModal` kodu yalnız yüz yüze okutmak içindir: bağlantı kopyalama konmaz.
- Kişi sayfası (`PersonBoard`): Bilgiler, Belgeler, İşe giriş ya da Ayrılış; yetkisi olmayan sekme çıkmaz, sekme `?bolum=` ile durur ve geçmişe yazılmaz. Tehlikeli hesap işlemleri en altta ayrı.
- Belge (`components/documents`): tek kayıt, tek bileşen. `DocumentItem` hem kişi sayfasındaki satırı hem Belgeler sayfasındaki pencereyi çizer; personelin Belgelerim'i aynı `FileRow` ve `useUpload`'ı kullanır. Fotoğraf sayfa üstünde, PDF yeni sekmede açılır; fotoğraf göndermeden önce küçültülür.
- Raporlar (`HoursReportBoard`, `lib/hours-report.ts`): solda ayın haftaları (sütun), sağda pozisyon bantlarının altında kişiler (çubuk). Haftaya tıklayınca kişiler o haftanın saatiyle görünür. Kişi çubuğu pozisyon renginde, fazla mesai her iki grafikte `bg-espresso`. Saatler "8 sa 29 dk" yazılır ve bordronun hesabından gelir; ücret burada yazmaz (Bordro'da). Kaydı olmayanlar satır almaz, altta adları yazılır.
- Personelin "Vardiyalarım" ekranı (`MyWeekCard`, `lib/my-weeks.ts`): hafta = tek kart, yedi sütun; vardiya saatine göre yerleşen dikey blok, içinde başlangıç ve bitiş. Biten vardiya soluk, bugünün sayısı dolu dairede. Bütün haftalar aynı ekseni (`weekAxis`) kullanır ki erken ve geç vardiya bakınca ayrılsın.
- Vardiya sayfası (`/today/shifts/[id]`, `lib/shift-day.ts`): saat, not, kiminle, o günün işleri, altta takas ve havuz. Kişinin çubuğu kendi vardiyanın boyudur, dolu yeri birlikte olduğunuz saatler.
- Seçilebilir hafta kartı (`MyWeekCard pick`, haftalar arası `staff/ShiftPicker`): havuza bırakılacak ya da takas edilecek vardiya listeden değil takvimden seçilir. Seçili blok koyu halkalı ve tikli; geçmiş ve seçilemeyen blok soluktur, dokununca nedeni kartın altında yazar (kurallar `lib/shift-swap.ts`). Bu ekranlarda tarih gün adıyla yazılır (`formatDayLong`).
- Personelin Bugün ekranı: bugünkü vardiya görevinin renginde tek kart (`TodayShift`: büyük saat, ilerleme çizgisi, giriş düğmesi), altında sıradaki vardiya. Alt çubukta olan yerler karolarda yinelenmez.
- Personelin gördüğü ekip çizelgesi (`staff/TeamSchedule`, `/today/shifts/team`): yöneticinin çizelgesinin aynısı, salt okunur. Dik telefonda `DayAgenda` (`onAdd` verilmez: "+" ve boş satır yok), kendi vardiyası "Sen" yazar ve koyu halkalıdır (`ShiftBlock mine`). Haftanın tamamı `TeamWeekTable`: kartlar sıkı (`ShiftCard dense`), kendi satırının adı koyu zeminde. Telefon yan çevrilince kendiliğinden, düğmeyle de açılır; telefon dikse içerik 90 derece çevrilir (`.ui-sideways`), böylece ekran dönmesi kilitli telefonda da okunur. Sığmayan saat kısaltılmaz, tireden sonra alt satıra iner. Taslak, ücret, haftalık saat, izin ve başkasının notu personele hiç gönderilmez (`TeamScheduleQuery`), yalnız ekranda gizlenmez.
- Yazdır ve paylaş (`SheetModal`, `lib/schedule-sheet.ts`): çizelge tuvale tek görsel olarak çizilir; önizleme, kâğıt ve paylaşım aynı görseldir. Herkesin önünde durduğu için ücret, haftalık saat, müsaitlik ve izin yazılmaz. Çizelge kartının rengi değişirse burası da değişir.
- Çizelgede ücret yazmaz (ekran personelin yanında açık durur); satırda yalnız saat görünür.
- Pozisyon renkleri tek yerden gelir: `lib/position-color.ts`, 20 Pantone TCX rengi. Ekranda her zaman `positionTone()` ile gösterilir.
- Kart başlığındaki ikon kutusuz durur; ikon anlam katmıyorsa hiç koyma.
- Köşe: kart `rounded-xl`, buton/input `rounded-lg`, rozet `rounded-md`, modal `rounded-2xl` (bileşenler verir).
- Mobil (<640px): ızgaralar tek sütun, birincil eylem başlığın yanında görünür kalır, ikinci sıradaki işler `ActionMenu`'ye girer; düğmeler alt alta dizilmez.
- Görevler 1024px altında tek sütundur: hangi durumun görüneceği `SegmentedControl` ile seçilir, kart "Başlat" / "Tamamla" ile ilerler.
- Liste telefonda düz yazıya dönmesin: kişi satırında `Avatar`, onay bekleyen işte dolu iki düğme yan yana, sayı satırında rakam büyük etiket küçük. Süs için simge ya da renk eklenmez.
- Üst şerit yalnız telefonda vardır, yüksekliği `--shell-top` (56px + çentik payı); 640px ve üstünde bu değer çentik payına iner. Altına yapışan her şey `top-(--shell-top)` kullanır, `top-14` yazılmaz.

### Giriş ekranları
- `AuthShell`: her ekran boyunda ortada yalnız form; yanına görsel ya da tanıtım konmaz.

### Ana sayfa yerleşimi
- 1280px ve üstünde solda gün ve işler, sağda dikkat isteyenler ve notlar. Telefonda sıra: dikkat isteyenler, gün, işler, notlar.

### Ana ekrandan açılan uygulama (PWA)

- Kurulum daveti tek yerde: `shell/InstallCard`, ana sayfada selamın altında. Düğme her telefonda "Ana ekrana ekle". Android'de tarayıcının ekleme penceresini doğrudan açar. iPhone'da hiçbir site o pencereyi açamaz (`navigator.share` menüsünde de seçenek yok); adımlar ekranın ÜSTÜNE sabitlenir (`shell/InstallGuide`), Safari'nin alttan açılan menüsü üstünü örtmez, sayfa kilitlenmez. Alttaki ok yalnız yeri denenmiş sürümde çıkar. Kapatılınca 30 gün susar; kurulu uygulamada, bilgisayarda ve başlangıç rehberi açıkken çıkmaz. Hangisinin görüneceğine `lib/pwa.ts` karar verir.
- `shell/OfflineBar`: bağlantı yokken sayfanın üstünde. Sayfa kayıttan açıldıysa kaydın saatini yazar; eski bilgi hiçbir zaman tazeymiş gibi görünmez.
- `shell/RefreshOnReturn`: 2 dakikadan uzun aradan sonra ya da gün değişince sayfa kendini yeniler. Yeni bildirim düşünce de yeniler: atanan görev açık duran listede kendiliğinden görünür. Pencere açıkken yenilemez, yazılan yarım kalmasın.
- Bağlantı yokken personelin Bugün ve Vardiyalarım ekranları her zaman açılır (`keepOffline` bunları önceden saklar). Diğer sayfalar yalnız adresle ya da yenilenerek açıldıysa kopyadan gelir, yoksa `/offline` çıkar. Kopyalar çıkış yapınca silinir (`lib/device-cleanup.ts`); `/yonetim` hiç saklanmaz.
- Listeyi kendi durumunda tutan bileşen, sunucudan yeni `initial…` gelince onu almalı (`seenInitial` kalıbı, `TasksBoard`); yoksa yenileme ekrana yansımaz.
- Simgeye basılı tutunca çıkan kısayollar `app/kisayol/[yer]` üzerinden role göre açılır (yalnız Android; iPhone bunu desteklemiyor).

### QR okutma

- Okuyucu tek yerde: `timeclock/ClockScanner` (personelin Giriş / Çıkış ekranı; "yalnız QR" ayarı açıksa telefonda Puantaj da). Kodu telefonun kendi kamerası da açabilir (`/qr`), ama iPhone onu uygulamada değil Safari'de açar.
- "Yalnız QR" baştan açıktır. İki mod: "Düğmeler" modunda Giriş / Molaya çık / Vazgeç / Moladan dön / Çıkış yap (`timeclock/ClockButtons`, altında sönük "QR okut"; sahibi dışındakinin her basışı onaya düşer). "Yalnız QR" modunda bu düğmelerin hiçbiri yoktur; altta sönük "Kodu okutamıyorum" (`NoCodeModal`): saat o an yazılır, kişi değiştiremez, onaya düşer. İçerideyken kod okutunca "Molaya çık / Çıkış yap" sorulur, seçilene kadar kayıt yazılmaz. Hangi düğmenin çıkacağını `lib/clock-state.ts` söyler, personel ekranı ile Puantaj aynı kuralı okur.
- Mola türü birden çoksa "Molaya çık" hangisi diye sorar (`timeclock/BreakTypes`). Moladayken koyu yüzde saat yerine kalan süre geri sayar (`staff/BreakCountdown`, hesap `lib/break-timer.ts`, sunucu saatine göre); dolunca "Süren doldu" ile yukarı sayar, kırmızı ve yanıp sönme yok. Onay satırındaki "Çalışma saatinden düşülsün" kutusuna dokunulmadıysa karar gönderilmez, türün kuralı geçer.
- Kodu iki yer gösterir, ikisi de `lib/use-clock-qr.ts` kullanır: yöneticinin `ClockQrModal` penceresi ve dükkânda sürekli açık duran şube ekranı (`/ekran`, `ClockScreen`). Süresi dolan kod ekranda durmaz (sunucunun tanıdığı pay içinde 5 sn bekler, yenisi gelmezse kalkar).
- Kodu `lib/qr-image.ts` çizer, `timeclock/ClockCode` gösterir. Köşe işaretleri kare kalır: yuvarlatılınca yandan geç okunuyor (denendi). Çevresinde en az dört noktalık boşluk bırakılır, ortasına logo konmaz.
- Şube ekranı iki yüzlüdür: açık yüzde yalnız kod, koyu yüzde (`bg-espresso`) saat. **Kod 10 saniyede bir değişir:** saatin altındaki tek çubuk bir kodun ömrü kadar dolar; dolunca yeni kod tarama çizgisiyle iner ve çubuk boşalır. İkisi aynı saniyeye bağlıdır, biri değişirse öbürü de değişir. Çubuk bölünmez: üç blokluyken kod dakikada bir değişiyor sanılıyordu.
- İnternet yokken giriş ve çıkış: `staff/OfflineClockModal` (giriş mi çıkış mı kişi söyler, ekrandaki durum eski olabilir diye tahmin edilmez), `staff/OfflineClockSync` (her personel sayfasının üstünde bekleyen saat; bağlantı gelince kendisi gönderir, sunucu kabul etmezse nedeni kırmızı kalır). Kod okutulsa da onaya düşer ve yöneticiye "İnternet yokken" diye yazılır. Mola internetsiz yazılmaz.
- Saat her yerde `timeclock/RollingClock`: şube ekranı, personelin Giriş / Çıkış kartı, "Kodu okutamıyorum" ve `/qr` sonucu. Kayda yazılacak ya da yazılmış saati gösterir, süs olarak kullanılmaz.
- Şube ekranı oturumsuzdur; kimliği cihazdaki `shift_screen` çerezidir (`app/api/ekran`). Personel cihaza dokunmaz. Bu sayfaya kişi adı, çizelge ya da ücret konmaz. Kurulumu, kapatması ve kurulu ekranların listesi menüdeki Şube Ekranı sayfasındadır (`/sube-ekrani`, `ClockScreensBoard`); QR penceresi oraya yalnız bağlantı verir.
- Hesaptan çıkma kutuyla değil "Bu cihaz nerede duracak?" sorusuyla seçilir: dükkânda (hesaptan çıkılır) ya da yanımda (hesap açık kalır). Düğme ne olacağını söyler: "Hesabımdan çık ve ekranı aç".
- Ekranın kendisinde üç düğme vardır ve üzerine gelmeden de düğme oldukları bellidir (kenar + dolgu, `ON_DARK`): "Yönetici girişi" ya da oturum açıksa "Panele dön", "Ekranı kapat", "Tam ekran". Kapatmayı yalnız yönetici yapar; oturum yoksa önce giriş istenir, sonra onay aynı ekranda çıkar. Giriş sayfasında "Şube ekranına dön" bulunur, yanlış basan orada kalmaz.
- Puantaj süzgeci (`lib/timeclock-view.ts`): tarih (Bugün, Bu hafta, Bu ay, Tarih seç + oklar), kişi ve kayıt türü. Üçü de adreste durur (`from`, `to`, `kisi`, `durum`), başka sayfa süzülmüş hâline bağlantı verebilir. Kayıt türleri düz sözle ve adediyle yazılır ("Geç gelenler (3)"). Kişi seçilince üst satır onun özetine döner. İzin ve "Giriş kaydı yok" satırları da listededir; kaydı olmayana "çalışmadı" denmez, izinlerini göremediğimiz kişiye bu satır yazılmaz.
- Puantaj satırında planlanan saat ("Planı 09:00 – 17:00") ve farkı ("Geç giriş, 12 dk", "Erken çıktı, 40 dk") yazar. Tablonun üstündeki düğmeler (`checkStrip`) çıkışı yazılmamış, girişi olmayan, geç gelen ve erken çıkanı tek dokunuşla süzer; sıfır olan görünmez. Vardiya içinde çıkıp dönen ne erken çıkmış ne geç gelmiştir. "Çıkışı yaz" ve "Kayıt ekle" vardiya saatini yalnız alana doldurur, kaydetmek ve nedenini yazmak yöneticide kalır.
- "Geçmişi gör" (`ClockHistoryModal`): kayıtta kim, ne zaman, neyi, neden değiştirdi. Yalnız düzeltme yetkisi olan görür. Kişileri sıralayan ya da puanlayan bir görünüm yapılmaz.
- Takvim tek bileşen: `ui/MonthCalendar` (Çizelge'de `WeekPicker`, Puantaj'da `PeriodPicker`). Gün, hafta ve ayda dokunmak yeter; iki tarih arasında düğmeyle onaylanır, en çok 92 gün.
- Ana sayfada molada olanlar (`dashboard/BreakBoard`): kalan süre geri sayar, dolunca "Gecikme" kırmızı ve yukarı sayar, geciken başta. Kırmızı yalnız yöneticinin ekranında; personelin kendi sayacında yok. Kimse molada değilken kart çıkmaz.
- Karar bekleyenler Puantaj'ın üstünde tek kartta durur (`ClockRequests`: Onayla, Saati düzelt, Reddet): en üstte molaya çıkma istekleri, sonra düğmeyle ya da kod okutulmadan yapılan giriş-çıkış, mola dönüşü ve geç çıkış. "Hepsini onayla" yalnız giriş, çıkış ve mola dönüşünü kapsar. Tabloda yalnız "Onay bekliyor" ve kaç dakika geç çıktığı yazar. Verilmiş geç çıkış kararı tablo satırından çevrilir. Reddin anlamı pencerede yazar: kodsuz girişte kayıt sayılmaz, geç çıkışta yalnız vardiya sonrası süre ücrete girmez. Reddedilen giriş üstü çizili saatle listede kalır, hiçbir sayıya girmez.
- Kaydın nasıl yapıldığı `lib/clock-source.ts`'ten yazılır (Şube ekranı, Kodu açan, Düğme, Kod okutulmadı, Elle eklendi).
- Kodun içeriği `lib/clock-qr.ts`'te hem yazılır hem okunur. Okunan adrese gidilmez, geçerliliğe sunucu bakar. Görüntü telefondan çıkmaz.

### Görev fotoğrafı

- Her göreve fotoğraf eklenebilir. Yönetici "Fotoğraf iste"yi seçtiyse görev fotoğrafsız tamamlanmaz; personelde tek düğme çıkar: "Fotoğraf ekle ve tamamla". Varsayılan kapalı.
- Personel başladığı göreve cevap da yazabilir (`TaskReplyModal`; aynı pencereden görevi tamamlar). Cevap her iki ekranda `TaskReply` ile gösterilir ve tamamlanma bildirimine eklenir.
- Kontrol listesinde her maddenin not düğmesi vardır (`ChecklistRunCard`): işaretten bağımsız durur, görev cevabıyla aynı görünür (`StaffWords`). Tamamlanma bildirimine eklenir; hijyen defterinin dökümüne girmez.
- Tamamlanan sütununda "Toplu sil" (`DoneTaskPicker`): hepsi seçili açılır, kalacak olana dokunulup çıkarılır. Silme onay ister; fotoğraf dosyaları da gider.

### Telefon bildirimi

- Başlık olayı söyler, metin kimi ve neyi: `"Süt dolabını düzenle" görevi sana verildi.` Yalnız "bir görev atandı" yazılmaz. Kişiye "sen" diye seslenilir. Tarih ve saat `DateText` ile yazılır.
- Gelen her push gösterilir (`public/sw.js`). Göstermemek iPhone'da aboneliği iptal ettirir. Uygulama öndeyken sessiz gösterilir, sesi zil çalar. iPhone'da öndeyken de telefon çalar ya da titrer, zil susar (`phoneRings`): sayfa orada titretemez.
- Her bildirim ayrı durur, yenisi öncekini silmez. Dokununca ilgili sayfa açılır ve okundu sayılır; zilden okunan, telefonun bildirim ekranından da kalkar.
- Bir şubede geçen olay (giriş, vardiya, görev, liste) şubesini taşır (`Notification.BranchId`); yeni tür eklenince o da yazılır. Birden çok şubesi olan alıcıda dokununca o şube seçilir, adı zilde saatin yanında, telefonda metnin başında durur ("Moda · …"). Tek şubesi olana şube hiç yazılmaz. Personel ekranına giden bildirim seçili şubeyi değiştirmez.
- Saati geçince anlamı kalmayan bildirim telefona 2 saatten sonra gelmez, diğerleri 3 gün bekler (`NotificationText.KeepFor`). Yeni tür eklenince burası da düşünülür.
- İzin istemek `shell/PushCard`'ın işidir (ana sayfada, yalnız telefonda ve bildirim kapalıyken; kurulum kartıyla üst üste binmez, kapatılınca 30 gün susar). Zilin içindeki satır yalnız durumu gösterir ve kapatır.
- Simgedeki kırmızı sayı okunmamış bildirimdir: gelince `sw.js`, okununca zil (`setBadge`) yazar. "Tümünü okundu işaretle" yalnız ekranda görünenleri sayar, o sırada düşen yeni bildirim okunmamış kalır.
- `lib/push-client.ts` `syncPush`: uygulama açılınca ve girişten sonra cihazla sunucuyu eşitler, düşen aboneliği yeniler. "Kapat" diyene dokunmaz.
- "Kapat" önce sorar (`legal/PushOffDialog`): yalnız bu cihaz (rıza sürer) ya da rızayı geri almak (bütün cihazlar). Sunucuya ulaşılamazsa rıza geri alınmış sayılmaz. Çıkış yapmak rızayı geri almaz. Kapatmaya özendiren söz yazılmaz.

### Ay sonu

- Ekrandaki hesap pusulası tek bileşendir (`pay/PaySlip`): yönetici ve personel aynı satırları görür. Sayılar alt alta sağa yaslı, en altta kalın "Ödenecek". Bahşiş pusulaya girmez. Para hesabı sunucudadır; ekranda yalnız `lib/pay.ts` (kuruş tam sayı) toplar. Başlığı olan ek ödeme her yerde başlığıyla yazılır.
- Gider (`Expense`) kimsenin ücretine yazılmaz: yalnız sahip, Avans ve Ek Ödeme listesinde "Gider" olarak, tutar işaretsiz. Pusulaya ve bordroya girmez.
- Kâğıt pusula ayrı belgedir (`payroll/SlipDocument`, `/payroll/yazdir`): A4 dikey, siyah beyaz, stiller `globals.css` → `.ui-slip` (pt; ekran önizlemesi de aynısı). Günlük dökümlü normal ay tek sayfaya sığar; satır eklerken bunu koru. Satır hesabı Bordro ile ortaktır (`lib/payroll.ts`).
- Bordro'daki kapanış (`payroll/CloseSteps`) dört adımdır ve yalnız kapanmamış ayda çıkar. Renkli kutu ve numara yok; dikkat isteyen adımda rakam warning tonunda.
- Geniş tablo (cetvel): sayfa değil tablo yana kayar, ad ve toplam sütunları yapışık, hücreler tek Tab durağı (oklarla gezilir). Telefonda tablo yerine kişi kartları.
- Kâğıda çıkacak belge `print/PrintSheet` içine yazılır: varsa yalnız o basılır (açık pencere dahil sayfa gizlenir). Kurallar `globals.css` → `.ui-print`, ay tablosu `.ui-print-grid`. Siyah beyaz okunur, anlam renge bırakılmaz, kısaltmalar kâğıtta da açıklanır.

### Günü kapat

- `dayclose/DayCloseBoard`: üstte tek cümle durum, altında iş sırasıyla maddeler. Tamam olan tek sönük satır, açık olan içeriği ve halledileceği sayfanın düğmesiyle açık durur; sayı kutusu yok. "Günü kapat" telefonda alt çubuğun üstüne yapışır ve hiçbir açık iş onu kapatmaz.

### Stok ve sipariş

- Üç bölüm tek sayfada (`stock/StockBoard`, `?bolum=`): Stok, Siparişler, Tedarikçiler. Sayım ve sipariş kendi sayfasında açılır. Fiyat ve tutar hiçbir yerde yazmaz.
- Miktarlar ürünün kendi biriminde saklanır; siparişte ve teslimatta koli gibi paketle yazılır, altında karşılığı durur ("4 koli", "48 lt"). Çevirme yalnız `lib/stock.ts`'tedir, kutu hep `QuantityInput`.
- Seviye çizgisi (`StockLevel`) hedefe göre dolar, ince işaret uyarı sınırıdır. Hedefi olmayan ya da sayılmamış üründe çıkmaz. Durum rengi `STOCK_STATE`, rozet yalnız dikkat isteyende; "Yeterli" listede yazmaz.
- Sayım yarım kalırsa telefonda durur, dönünce kaldığı yerden sürer. Boş kutu "sayılmadı" demektir, 0 "bitti".
- Shiftle firmaya kendisi yazmaz: `SendModal` metni hazırlar, kişi gönderir, sonra işaretler.
- Eksik gelen mal işi durdurmaz: kalan yolda görünür ya da sipariş kapatılır. Gelen ürünün açık "Biten ürün" notu kapanır ve bu, mesajda söylenir.

## 7. Etkileşim ve erişilebilirlik

- Her ikon-buton `IconButton label`. Her input bir `Field` etiketiyle (`htmlFor` = `id`).
- `window.confirm` / `window.alert` yok → `useConfirm` / `Alert`.
- Hata bandı `Alert tone="danger"` (role=alert). İşlem sonucu `Alert tone="success"` + `onDismiss`.
- Yüklenirken butonda `loading`; liste yenilenirken satırı silme, `opacity-60` ile soldur.
- Dokunma hedefi mobilde ≥ 40px: `Button`, `IconButton`, `Input` telefonda kendiliğinden 40px olur. Yan çevrilmiş telefon da telefondur: yükseklik ve girdi puntosu `sm:` ile değil `desk:` / `touch:` ile yazılır (`globals.css`); personel ekranında `size="lg"`.
- Yan çevrilmiş telefonda kenara yapışan her düzen `env(safe-area-inset-left/right)` payı bırakır (kamera altında kalmasın). Tarih ve saat kutularının Safari görünümü `globals.css`'te tek yerde; bu kutuları iPhone'da da dene, Chrome taşmayı göstermez. Boş kutuda iPhone hiçbir şey yazmaz: `Input` boşken `data-empty` verir, "Tarih seç" / "Saat seç" oradan gelir.
- iPhone'da klavye açılınca alta sabitlenen çubuk ekranın ortasına çıkar. Alt sekme çubuğu `tab-bar`, onun üstüne yapışan kutu `tab-bar-above` sınıfını taşır; yazı kutusu odaktayken biri gizlenir, öteki sayfadaki yerine döner (`globals.css`).
- Kapalı buton soluk renk değil, düz gri (bileşen verir). `loading` butonun rengini ve genişliğini korur.
- Hareket: yalnız bileşenlerin kendi geçişleri. `animate-in`, `zoom-in-*`, `animate-ping` yok.
  Eğriler `--ease-out` / `--ease-in-out`, menü ve panelde `--ease-drawer` (globals.css), bounce yok, sık eylem ≤200ms. Mevcut dil:
  Button basınca 0.97 + sağ ok hover'da 2px; SegmentedControl kayan seçim kutusu; Checkbox tik
  çizilerek gelir (`.ui-check`); tamamlanan metin `.ui-strike` + `data-on`; Alert `animate-rise-in`; sayfa geçişi `template.tsx` (220ms rise-in); kanban
  sürüklemede kart soluklaşır, hedef sütun vurgulanır, bırakılan kart `animate-pop-in`;
  sonuçlanan onay satırı ne olduğunu çizilen tikle söyler (`.ui-draw`), sonra kapanır (`.ui-collapse`);
  saat silindiri `.ui-drum`, kod geçişi `.ui-code-in` + `.ui-code-line`. 300ms'yi yalnız şube ekranı aşar: oraya basılmaz, uzaktan bakılır.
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
