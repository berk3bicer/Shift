// Pilot modunda derlenmiş sitede kapalı özelliklerin kelimeleri kalmadı mı?
// Kullanım: NEXT_PUBLIC_PILOT_MODE=true npm run build && npm run check:pilot
// Yasal metinler ve "Shiftle bordro yapmaz" gibi olumsuz cevaplar bilerek serbesttir (SERBEST).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = ".next/server/app";
const YASAK = /(bordro|avans|bahşiş|maaş|fotoğraf|\bfoto\b|çarpan|ayı (oradan )?kapat|hastalık|belge|₺|zamlı|kazanç|işçilik maliyeti|ücret(?!siz)|ödenecek|hesap pusulası|kesinti)/gi;
const SERBEST_SAYFA = ["kvkk", "kosullar", "bildirim-rizasi", "saklama-ve-imha", "isletmeler-icin-aydinlatma", "kaynaklar/ekip-rehberi", "fiyatlar"];
// Sektör sayfaları: liste maddelerinde işletmenin kendi sözü geçer ("hijyen eğitimi belgesi", "fotoğraf çek");
// Shiftle'nin kapalı bir özelliğini anlatmaz.
SERBEST_SAYFA.push("sektorler");
const SERBEST_CUMLE = [/program fotoğrafı/i, /fotoğraf atıyorsun/i, /belgesini yazdırıp/i];

function* files(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (p.endsWith(".html")) yield p;
  }
}

let bad = 0;
for (const f of files(ROOT)) {
  const rel = f.slice(ROOT.length + 1);
  if (SERBEST_SAYFA.some((s) => rel.startsWith(s))) continue;
  const text = readFileSync(f, "utf8").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  for (const m of text.matchAll(YASAK)) {
    const ctx = text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
    if (SERBEST_CUMLE.some((r) => r.test(ctx))) continue;
    bad++;
    console.log(`${rel}: "${m[0]}" … ${ctx}`);
  }
}
if (bad) {
  console.error(`\n${bad} kapalı özellik ifadesi pilot sitesinde kaldı.`);
  process.exit(1);
}
console.log("Pilot sitesi temiz.");
