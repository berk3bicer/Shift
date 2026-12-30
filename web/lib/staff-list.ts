// Yapıştırılan personel listesini satırlara ayırır: Excel (sekme), CSV (; ya da ,), WhatsApp mesajı
// ya da düz yazı. Tahmin tutmazsa kişi göndermeden önce tabloda düzeltir; hiçbir satır sessizce atılmaz.

export type StaffRowInput = { fullName: string; email: string; position: string };

// ı ve i aynı sayılır: "BARISTA" da "Barista" demektir.
const fold = (s: string) => s.trim().toLocaleLowerCase("tr-TR").replace(/ı/g, "i");
const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s:;,.<>()"'-]+|[\s:;,<>()"'-]+$/g, "").trim();

const EMAIL = /[^\s,;<>|"'()]+@[^\s,;<>|"'()]+/;
const PHONE = /(?:\+?\d[\d\s()-]{8,}\d)/;
const CHAT_PREFIX = /^\[?\d{1,2}[./]\d{1,2}[./]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\]?\s*(?:-\s*)?[^:@]{1,60}:\s*/;
const BULLET = /^\s*(?:\d{1,3}[.)-]\s*|[-•*–]\s+)/;

type Column = "name" | "surname" | "email" | "position" | "other";
const HEADERS = new Map<string, Column>(Object.entries({
  "ad": "name", "adı": "name", "isim": "name", "ad soyad": "name", "adı soyadı": "name", "ad-soyad": "name", "isim soyisim": "name", "personel": "name",
  "soyad": "surname", "soyadı": "surname", "soyisim": "surname",
  "e-posta": "email", "eposta": "email", "e-posta adresi": "email", "e-mail": "email", "email": "email", "mail": "email", "mail adresi": "email",
  "pozisyon": "position", "görev": "position", "görevi": "position", "unvan": "position", "ünvan": "position",
  "telefon": "other", "tel": "other", "gsm": "other", "sıra": "other", "no": "other", "sıra no": "other", "şube": "other", "maaş": "other", "ücret": "other",
} satisfies Record<string, Column>).map(([k, v]) => [fold(k), v]));

function split(line: string): string[] {
  const by = ["\t", ";", "|", ","].find((d) => line.includes(d));
  return (by ? line.split(by) : [line]).map((f) => f.trim().replace(/^"(.*)"$/, "$1").trim());
}

/** Alanın sonundaki bilinen pozisyonu ayırır: "Ayşe Yılmaz Barista" → ["Ayşe Yılmaz", "Barista"]. */
function takePosition(text: string, known: string[]): [string, string] {
  const hit = known.find((p) => fold(text).endsWith(` ${fold(p)}`));
  return hit ? [tidy(text.slice(0, text.length - hit.length)), hit] : [text, ""];
}

function guess(fields: string[], known: string[]): StaffRowInput {
  let email = "";
  const rest: string[] = [];
  for (const raw of fields) {
    const found = email ? null : raw.match(EMAIL);
    const parts = found ? [raw.slice(0, found.index), raw.slice(found.index! + found[0].length)] : [raw];
    if (found) email = found[0].replace(/[.,:]+$/, "");
    for (const part of parts) {
      const text = tidy(part.replace(PHONE, " "));
      if (text && !/^\d+$/.test(text)) rest.push(text);
    }
  }

  const at = rest.findIndex((f) => known.some((p) => fold(p) === fold(f)));
  if (at >= 0 && rest.length > 1) {
    const position = known.find((p) => fold(p) === fold(rest[at]))!;
    return { fullName: rest.filter((_, i) => i !== at).join(" "), email, position };
  }
  if (rest.length <= 1) {
    const [fullName, position] = takePosition(rest[0] ?? "", known);
    return { fullName, email, position };
  }
  // "Ayşe | Yılmaz | Garson" ile "Ayşe Yılmaz | Garson" ayrımı: ilk alan tek kelimeyse ikincisi soyaddır.
  const nameParts = rest[0].includes(" ") ? 1 : 2;
  return { fullName: rest.slice(0, nameParts).join(" "), email, position: positionTitle(rest[nameParts] ?? "") };
}

/** Listede "müdür" yazıyorsa pozisyon "Müdür" olarak açılır. */
export const positionTitle = (s: string) => s.trim().replace(/^\p{L}/u, (c) => c.toLocaleUpperCase("tr-TR"));

export function parseStaffList(text: string, positions: string[]): StaffRowInput[] {
  const known = [...positions].sort((a, b) => b.length - a.length); // "Baş Barista", "Barista"dan önce denensin
  const rows: StaffRowInput[] = [];
  let columns: Column[] | null = null;

  for (const raw of text.replace(/\uFEFF/g, "").split(/\r?\n/)) {
    const line = raw.replace(CHAT_PREFIX, "").replace(raw.includes("\t") ? /^$/ : BULLET, "");
    const fields = split(line);
    if (fields.every((f) => !f)) continue;

    if (!line.includes("@")) {
      const heads = fields.map((f) => HEADERS.get(fold(f)));
      const named = heads.filter(Boolean).length;
      if (named > 0 && named * 2 >= fields.filter(Boolean).length && heads.some((h) => h === "name" || h === "email")) {
        columns = heads.map((h) => h ?? "other");
        continue;
      }
    }

    if (columns && fields.length > 1) {
      const pick = (c: Column) => tidy(fields.filter((_, i) => columns![i] === c).join(" "));
      const position = pick("position");
      rows.push({
        fullName: tidy(`${pick("name")} ${pick("surname")}`),
        email: pick("email") || (line.match(EMAIL)?.[0] ?? ""),
        position: known.find((p) => fold(p) === fold(position)) ?? positionTitle(position),
      });
    } else {
      const row = guess(fields, known);
      if (row.fullName || row.email) rows.push(row);
    }
  }
  return rows;
}

/** Sunucudaki InviteStaffListHandler ile aynı denetim; göndermeden önce satırın altında yazar. */
export function rowProblem(row: StaffRowInput, all: StaffRowInput[], teamEmails: string[]): string | null {
  const email = row.email.trim().toLowerCase();
  if (!row.fullName.trim()) return "Ad soyad eksik.";
  if (!email) return null; // e-postasız kişi de eklenir
  if (!/^[!-?A-~]+@[a-z0-9.-]+\.[a-z0-9-]{2,}$/.test(email)) return "E-posta geçersiz.";
  const same = all.findIndex((r) => r.email.trim().toLowerCase() === email);
  if (same !== all.indexOf(row)) return "Bu e-posta listede iki kez var.";
  if (teamEmails.some((e) => e.toLowerCase() === email)) return "Zaten ekipte.";
  return null;
}

/** Toplu ekleme sonrası haber: davet gidenle davetsiz eklenen ayrı sayılır. mailFailed: eklendi ama postası gitmedi. */
export function listResult(invited: number, added: number, mailFailed: string[]): string {
  const total = invited + added + mailFailed.length;
  const parts = [invited > 0 ? `${total} kişi eklendi, ${invited} kişiye davet gitti.` : `${total} kişi eklendi.`];
  if (mailFailed.length > 0) parts.push(`${mailFailed.join(", ")} için davet e-postası gitmedi. Kişiye tıklayıp yeniden gönder.`);
  else if (invited > 0) parts.push("Göremeyen spam klasörüne de baksın.");
  else parts.push("E-posta yazılmadığı için davet gitmedi.");
  return parts.join(" ");
}

export const isNewPosition = (name: string, positions: string[]) =>
  !!name.trim() && !positions.some((p) => fold(p) === fold(name));
