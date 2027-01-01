// Gösterilen KVKK metni ve kullanım koşullarının ortak sürümü. Metinler (marketing/app/kvkk, marketing/app/kosullar)
// ya da aşağıdaki cümleler değişince KvkkText.cs ve marketing/lib/legal.ts ile birlikte artar; "kvkk:" testleri denetler.
export const KVKK_VERSION = "2027-01-01.2";

// Bağlantının ardından gelen cümleler. Aydınlatma metni için onay istenemez, yalnız okunup anlaşıldığı sorulur
// (Kurul'un 2026/347 sayılı ilke kararı). Koşullar ise sözleşmedir, ayrı kutuda kabul edilir.
export const KVKK_STATEMENT = "’ni okudum ve anladım.";
export const TERMS_STATEMENT = "’nı işletmem adına kabul ediyorum.";

export const KVKK_MISSING = "Devam etmek için KVKK aydınlatma metnini okuyup anladığını işaretle.";
export const TERMS_MISSING = "Devam etmek için kullanım koşullarını kabul etmen gerekiyor.";
