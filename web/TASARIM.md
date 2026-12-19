# Shiftle Panel — Tasarım Şartnamesi (v2)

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

Tek aile: **Inter** (opsz ekseni açık). Gövde 14px, satır 20px.

| Kullanım | Sınıf |
|---|---|
| Karşılama başlığı (Ana Sayfa) | `text-display` (28px/600) |
| Sayfa başlığı h1 | `text-title` (22px/600) — `PageHeader` verir |
| Kart/bölüm başlığı h2 | `text-heading` (15px/600) — `CardHeader` verir |
| Gövde | `text-sm` (14px) · yoğun satırlarda `text-[13px]` |
| Meta | `text-xs` (12px) |
| BÜYÜK HARF grup etiketi | `text-label uppercase` (11px) — seyrek |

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
| Durum rozeti | `Badge tone dot` — ton `lib/status.ts`'ten |
| Modal | `Modal` + `ModalBody` + `ModalFooter` (koşullu render; form'u Modal'ın içine koy) |
| Onay sorusu | `useConfirm()` → `await confirm({ title, description, confirmLabel, tone: "danger" })` |
| Sayfa başı | `PageHeader title description actions` |
| Boş durum | `EmptyState icon title description action` (sayfada tek başınaysa `bordered`) |
| Geri bildirim bandı | `Alert tone title onDismiss` |
| Kişi | `Avatar name size` |
| Tablo | `Table` + `THead` + `TBody` + `TR` + `TH` + `TD` (sayılar `align="right"`) |
| Özet sayı | `StatCard label value hint icon href attention` |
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
- Kart içi: başlık `CardHeader`, liste satırları `divide-y divide-line`, satır `px-5 py-3.5`.
- Tablo kartı: `<Card className="overflow-hidden"><Table>…</Table></Card>`.
- Filtre çubuğu PageHeader'ın `children`'ında ya da ilk kartın üstünde: `flex flex-wrap items-center gap-2`.
- Köşe: kart `rounded-xl`, buton/input `rounded-lg`, rozet `rounded-md`, modal `rounded-2xl` (bileşenler verir).
- Mobil (<640px): ızgaralar tek sütun, tablo yatay kaydırılır, birincil eylem görünür kalır.

## 7. Etkileşim ve erişilebilirlik

- Her ikon-buton `IconButton label`. Her input bir `Field` etiketiyle (`htmlFor` = `id`).
- `window.confirm` / `window.alert` yok → `useConfirm` / `Alert`.
- Hata bandı `Alert tone="danger"` (role=alert). İşlem sonucu `Alert tone="success"` + `onDismiss`.
- Yüklenirken butonda `loading`; liste yenilenirken satırı silme, `opacity-60` ile soldur.
- Dokunma hedefi mobilde ≥ 40px (Button `size="lg"`, IconButton varsayılanı 36px — mobil ekranlarda `size="lg"`).
- Hareket: yalnız bileşenlerin kendi geçişleri. `animate-in`, `zoom-in-*`, `animate-ping` yok.
  Eğriler `--ease-out` / `--ease-in-out` (globals.css), bounce yok, sık eylem ≤200ms. Mevcut dil:
  Button basınca 0.97 + sağ ok hover'da 2px; SegmentedControl kayan seçim kutusu; Checkbox tik
  çizilerek gelir (`.ui-check`); tamamlanan metin `.ui-strike` + `data-on`; bağlantılı StatCard
  2px kalkar; Alert `animate-rise-in`; sayfa geçişi `template.tsx` (220ms rise-in); kanban
  sürüklemede kart soluklaşır, hedef sütun vurgulanır, bırakılan kart `animate-pop-in`.
  Hepsi `prefers-reduced-motion`'da kapalı.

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
