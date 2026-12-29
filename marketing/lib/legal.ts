// Metinlerin ve LEGAL alanlarının tek kaynağı lib/legal-content.ts (web/lib ile bire bir aynı kopya).
export { LEGAL, LEGAL_READY, LEGAL_VERSION } from "./legal-content";
import { LEGAL_VERSION } from "./legal-content";

export const LEGAL_DATE = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
  .format(new Date(LEGAL_VERSION.slice(0, 10)));
