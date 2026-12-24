// Şube ekranının cihazdaki kimliği (httpOnly): "ekranın id'si.anahtar". Hesap oturumu değildir:
// anahtar yalnız dönen kodu getirir, id panelde "bu cihaz" satırını bulmaya ve ekranı kapatmaya yarar.
export const SCREEN_COOKIE_NAME = "shift_screen";
// Tarayıcıların izin verdiği en uzun süre; ekran açık kaldıkça her kodda baştan başlar.
export const SCREEN_MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export function readScreen(value: string | undefined): { id: string; token: string } | null {
  const [id, token] = value?.split(".") ?? [];
  return id && token ? { id, token } : null;
}
