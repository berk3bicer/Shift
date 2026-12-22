import type { AdminTenantDto } from "./types";
import { formatDayShort, formatInstantDate } from "./date";

// Yönetim ekranında "neden ilgi istiyor" metinleri. Karar API'dedir (AttentionRules).

export const SETUP_STEPS = [
  { key: "emailVerified", label: "E-posta doğrulama", missing: "e-posta doğrulanmadı" },
  { key: "branch", label: "Şube", missing: "şube açılmadı" },
  { key: "team", label: "Ekip", missing: "ekip eklenmedi" },
  { key: "schedule", label: "Vardiya yayını", missing: "vardiya yayınlanmadı" },
  { key: "clockIn", label: "İlk giriş (puantaj)", missing: "kimse giriş yapmadı" },
] as const;

export const setupCount = (t: AdminTenantDto) => SETUP_STEPS.filter((s) => t.setup[s.key]).length;

// Backend AttentionReason (int) sırasıyla aynı.
const REASONS: ((t: AdminTenantDto) => string)[] = [
  (t) => `Tekrar ara: ${t.callBackOn ? formatDayShort(t.callBackOn) : "bugün"}`,
  () => "Cevap bekleyen mesajı var",
  () => "Ödemesi gecikti",
  (t) => `Süresi ${formatInstantDate(t.status.endsAt)} tarihinde bitti`,
  (t) => `Süresinin bitmesine ${t.status.daysLeft} gün var`,
  (t) => `Kurulum yarım: ${SETUP_STEPS.find((s) => !t.setup[s.key])?.missing ?? ""}`,
  (t) => (t.lastSeenAt ? `Son kullanım ${formatInstantDate(t.lastSeenAt)}` : "Hiç kullanılmadı"),
];

/** En önemli iki neden; tamamı işletme penceresinde görülür. */
export const attentionText = (t: AdminTenantDto) => t.attention.slice(0, 2).map((r) => REASONS[r]?.(t)).filter(Boolean).join(". ");

/** İlgi isteyenler, önceliği yüksek olan üstte; eşitse süresi önce biten. */
export const needsAttention = (tenants: AdminTenantDto[]) =>
  tenants
    .filter((t) => t.attention.length > 0)
    .sort((a, b) => a.attention[0] - b.attention[0] || a.status.endsAt.localeCompare(b.status.endsAt));

export const FEEDBACK_KIND = [
  { label: "Sorun", tone: "danger" },
  { label: "Öneri", tone: "info" },
  { label: "Soru", tone: "warning" },
] as const;
