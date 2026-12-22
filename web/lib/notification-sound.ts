// Bildirim sesi: ses dosyası yok, Web Audio ile iki notalı kısa bir zil üretilir
// (lisans/boyut sorunu yok). Tarayıcılar sesi kullanıcı etkileşimi olmadan engeller;
// bu yüzden ilk dokunuşta AudioContext açılır (unlockNotificationSound).
const PREF_KEY = "shiftle.notif.sound";

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  return ctx;
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(PREF_KEY) !== "off";
}

export function setSoundEnabled(on: boolean): void {
  window.localStorage.setItem(PREF_KEY, on ? "on" : "off");
}

// İlk kullanıcı etkileşiminde çağır: askıdaki AudioContext'i uyandırır.
export function unlockNotificationSound(): void {
  const c = getCtx();
  if (c && c.state === "suspended") void c.resume();
}

// Yeni bildirim sesi + (destekleyen telefonlarda) titreşim.
export function playNotificationSound(): void {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([120, 60, 120]);
  if (!isSoundEnabled()) return;
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") void c.resume();
  const t0 = c.currentTime;
  // Yükselen iki nota (E5 → A5), yumuşak çıkışlı.
  [[659.25, 0], [880, 0.16]].forEach(([freq, delay]) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0 + delay);
    gain.gain.exponentialRampToValueAtTime(0.25, t0 + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.45);
    osc.connect(gain).connect(c.destination);
    osc.start(t0 + delay);
    osc.stop(t0 + delay + 0.5);
  });
}
