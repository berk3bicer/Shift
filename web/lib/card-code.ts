// Kart kodu yazımı (sunucudaki CardCodeText.Display ile aynı): 6 karakter "TST-347" okunur.
export const cardCodeText = (code: string) => (code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code);

// ı/i farkı aramayı bozmasın: Türkçe küçültmede "I" noktasız olur, kodlarda ise düz İ harfidir.
const fold = (s: string) => s.trim().toLocaleLowerCase("tr-TR").replace(/ı/g, "i");

/** Arama: işletme adı, not ya da kod; koddaki çizgi ve boşluk önemsiz. */
export function matchesCardCode(query: string, code: string, tenantName: string | null, note: string | null = null): boolean {
  const q = fold(query);
  const qCode = q.replace(/[\s-]/g, "");
  return !q || (!!qCode && fold(code).includes(qCode)) || fold(tenantName ?? "").includes(q) || fold(note ?? "").includes(q);
}

// Karttakiyle aynı harfler: karışan 0/O, 1/I/L, 2/Z, 5/S, 8/B yok.
const LETTERS = "34679CDFHJKMNPRTVWXY";

/** Listede olmayan rastgele 6 karakter. */
export function randomCardCode(taken: string[]): string {
  for (;;) {
    // 240 = 12 × 20: üstü atılır ki her harf eşit olasılıkta gelsin.
    let code = "";
    while (code.length < 6) {
      const [n] = crypto.getRandomValues(new Uint8Array(1));
      if (n < 240) code += LETTERS[n % LETTERS.length];
    }
    if (!taken.includes(code)) return code;
  }
}
