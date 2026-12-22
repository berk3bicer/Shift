// Başlamış ya da bir saat içinde başlayacak vardiyada kişi ne zaman gelebileceğini seçer.
// Boş dizi = vardiyaya daha var, sormaya gerek yok. Saatler duvar saatidir ("…THH:mm").
export function arrivalOptions(startTime: string, endTime: string, now: string): { minutes: number; label: string }[] {
  const at = (s: string) => Date.parse(`${s.slice(0, 16)}:00Z`) / 60_000;
  const untilStart = at(startTime) - at(now);
  const untilEnd = at(endTime) - at(now);
  if (untilStart > 60) return [];
  return [
    { minutes: 0, label: untilStart > 0 ? "Vardiya başında" : "Hemen" },
    { minutes: 30, label: "Yarım saat içinde" },
    { minutes: 60, label: "1 saat içinde" },
    { minutes: 120, label: "2 saat içinde" },
  ].filter((o) => o.minutes === 0 || (o.minutes > untilStart && o.minutes < untilEnd));
}
