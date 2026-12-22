import { dayDeltaDays } from "./date";
import type { MyPulseDto, PulseMemberDto, PulseReasonDto } from "./types";

export const PULSE_LABEL: Record<number, string> = { 1: "Çok zor", 2: "Zor", 3: "İdare eder", 4: "İyi", 5: "Çok iyi" };
export const SCORES = [1, 2, 3, 4, 5];

/** Ortalama → en yakın yüz (1–5). */
export const nearestScore = (average: number) => Math.min(5, Math.max(1, Math.round(average)));

/** 3.8 → "3,8" · 4 → "4" */
export const formatScore = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });

/** Cevabı kimin göreceği: sorulurken adıyla yazılır. */
export function audienceText(p: Pick<MyPulseDto, "managers" | "owners">, ownerOnly: boolean): string {
  const owner = p.owners.length > 0 ? `işletme sahibi (${p.owners.join(", ")})` : "işletme sahibi";
  if (ownerOnly || p.managers.length === 0) return `Cevabını adınla birlikte yalnız ${owner} görür.`;
  return `Cevabını adınla birlikte şube yöneticisi (${p.managers.join(", ")}) ve ${owner} görür. Ekip görmez.`;
}

/** Düşük günde plan ne diyordu. */
export function reasonText(r: PulseReasonDto): string {
  if (r.shiftCount === 0) return "O gün için yayınlanmış plan yok.";
  const parts: string[] = [];
  if (r.openShiftCount > 0)
    parts.push(r.openShiftCount === r.shiftCount ? "vardiyaların hepsi boştu" : `${r.shiftCount} vardiyanın ${r.openShiftCount} tanesi boştu`);
  if (r.missing.length > 0) parts.push(`${r.missing.join(", ")} giriş yapmadı`);
  if (r.lateCount > 0) parts.push(`${r.lateCount} kişi geç geldi`);
  if (parts.length === 0) return `Planda eksik görünmüyor (${r.shiftCount} vardiya). Sebep başka olabilir.`;
  const text = parts.join(", ");
  return `${text[0].toLocaleUpperCase("tr-TR")}${text.slice(1)}.`;
}

export const THANK_AFTER_DAYS = 30;

/** Bu hafta çalışmış ve uzun süredir teşekkür almamış kişiler; hiç almayan ve en eski önce. */
export function overdueThanks(team: PulseMemberDto[], todayIso: string): PulseMemberDto[] {
  return team
    .filter((m) => m.shiftCount > 0 && (!m.lastThankedAt || dayDeltaDays(m.lastThankedAt.slice(0, 10), todayIso) >= THANK_AFTER_DAYS))
    .sort((a, b) => (a.lastThankedAt ?? "").localeCompare(b.lastThankedAt ?? "") || b.shiftCount - a.shiftCount);
}

/** Boş sayfaya bakmamak için; seçilince kutuya yazılır, değiştirilebilir. */
export const THANK_IDEAS = [
  "Yoğunlukta iyi iş çıkardın, eline sağlık.",
  "Kısa sürede haber verdik, yine de geldin. Teşekkürler.",
  "Yeni gelen arkadaşa yardım ettiğin için teşekkürler.",
];

// "Şimdi değil": aynı vardiya için bir daha sorulmaz. Sunucu da okuyabilsin diye cookie.
export const PULSE_SKIP_COOKIE = "pulseSkip";
export function skipPulse(timeClockId: string) {
  document.cookie = `${PULSE_SKIP_COOKIE}=${timeClockId}; path=/; max-age=172800; samesite=lax`;
}
