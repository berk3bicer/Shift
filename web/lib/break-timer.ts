// Mola geri sayımının saf hesabı. Saatler işletme duvar saati; fark alınırken UTC gibi okunur,
// telefonun saat dilimi işe karışmaz.
export const wallMs = (iso: string) => Date.parse(`${iso.slice(0, 19)}Z`);

/** Planlanan bitiş, duvar saati. */
export const breakEndIso = (startTime: string, plannedMinutes: number) =>
  new Date(wallMs(startTime) + plannedMinutes * 60_000).toISOString().slice(0, 19);

/** over: süre doldu. seconds: kalan, dolduysa geçen. done: çubuğun dolu kısmı (0..1). last: son bir dakika. */
export function breakClock(startTime: string, plannedMinutes: number, nowMs: number) {
  const total = plannedMinutes * 60;
  const elapsed = Math.max(0, Math.floor((nowMs - wallMs(startTime)) / 1000));
  const over = elapsed >= total;
  return { over, seconds: over ? elapsed - total : total - elapsed, done: total ? Math.min(1, elapsed / total) : 1, last: !over && total - elapsed <= 60 };
}

/** "14:32", bir saatten uzunsa "1:04:32". */
export function countdownText(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const two = (n: number) => String(n).padStart(2, "0");
  const rest = `${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
  return h ? `${h}:${rest}` : rest;
}
