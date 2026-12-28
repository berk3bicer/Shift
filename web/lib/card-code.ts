// Kart kodu yazımı (sunucudaki CardCodeText.Display ile aynı): 6 karakter "TST-347" okunur.
export const cardCodeText = (code: string) => (code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code);

// ı/i farkı aramayı bozmasın: Türkçe küçültmede "I" noktasız olur, kodlarda ise düz İ harfidir.
const fold = (s: string) => s.trim().toLocaleLowerCase("tr-TR").replace(/ı/g, "i");

/** Arama: işletme adı ya da kod; koddaki çizgi ve boşluk önemsiz. */
export function matchesCardCode(query: string, code: string, tenantName: string | null): boolean {
  const q = fold(query);
  const qCode = q.replace(/[\s-]/g, "");
  return !q || (!!qCode && fold(code).includes(qCode)) || fold(tenantName ?? "").includes(q);
}
