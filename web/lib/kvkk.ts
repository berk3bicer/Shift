// Onaylanan KVKK metninin sürümü. Metin (marketing/app/kvkk) ya da aşağıdaki cümle değişince API'deki
// KvkkText.Version ve pazarlama sitesindeki KVKK_VERSION ile birlikte artırılır. "kvkk:" testleri denetler.
export const KVKK_VERSION = "2026-12-23";

/** Kutunun yanında, bağlantının ardından gelen cümle. */
export const KVKK_STATEMENT = "’ni okudum, kişisel verilerimin işlenmesini kabul ediyorum.";

export const KVKK_MISSING = "Devam etmek için KVKK aydınlatma metnini onaylaman gerekiyor.";
