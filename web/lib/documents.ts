import { formatDate } from "@/lib/date";
import { DocumentState, type DocumentStateDto } from "@/lib/types";
import type { BadgeTone } from "@/components/ui";

/** Türkiye'de kafelerin sık istediği belgeler. Hangisinin gerektiğine işletme ve mali müşaviri karar verir. */
export const SUGGESTED_TYPES: { name: string; hasExpiry?: true; warnOnSchedule?: true }[] = [
  { name: "İş sözleşmesi" },
  { name: "SGK işe giriş bildirgesi" },
  { name: "Hijyen eğitimi belgesi", warnOnSchedule: true },
  { name: "KVKK aydınlatma metni imzası" },
  { name: "İş sağlığı ve güvenliği eğitimi", hasExpiry: true },
];

export const isLacking = (d: DocumentStateDto) => d.state === DocumentState.Missing || d.state === DocumentState.Expired;

export function stateText(d: DocumentStateDto): { text: string; tone: BadgeTone } {
  const until = d.expiresOn ? formatDate(d.expiresOn) : null;
  switch (d.state) {
    case DocumentState.Missing: return { text: "Eksik", tone: "warning" };
    case DocumentState.Expired: return { text: `Süresi doldu, ${until}`, tone: "danger" };
    case DocumentState.Expiring: return { text: `${until} günü doluyor`, tone: "warning" };
    default: return { text: until ? `Var, ${until} gününe kadar` : "Var", tone: "success" };
  }
}
