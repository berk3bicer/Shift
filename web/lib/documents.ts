import { formatDate } from "@/lib/date";
import { DocumentFileStatus, DocumentState, type DocumentFileDto, type DocumentStateDto } from "@/lib/types";
import type { BadgeTone } from "@/components/ui";

/** Türkiye'de işletmelerin sık istediği belgeler. Hangisinin gerektiğine işletme ve mali müşaviri karar verir. */
export const SUGGESTED_TYPES: { name: string; hasExpiry?: true; warnOnSchedule?: true }[] = [
  { name: "İş sözleşmesi" },
  { name: "SGK işe giriş bildirgesi" },
  { name: "Hijyen eğitimi belgesi", warnOnSchedule: true },
  { name: "KVKK aydınlatma metni imzası" },
  { name: "İş sağlığı ve güvenliği eğitimi", hasExpiry: true },
];

export const isLacking = (d: DocumentStateDto) => d.state === DocumentState.Missing || d.state === DocumentState.Expired;

/** Kişi satırının altındaki tek cümle. */
export function personText(documents: DocumentStateDto[]): string {
  const missing = documents.filter(isLacking).length;
  if (missing > 0) return `${missing} belge eksik`;
  const waiting = documents.filter((d) => d.pending || d.state === DocumentState.Pending).length;
  if (waiting > 0) return `${waiting} belge bakılmayı bekliyor`;
  return documents.length > 0 ? "Tamam" : "Belge istenmiyor";
}

export function stateText(d: Pick<DocumentStateDto, "state" | "expiresOn">): { text: string; tone: BadgeTone } {
  const until = d.expiresOn ? formatDate(d.expiresOn) : null;
  switch (d.state) {
    case DocumentState.Missing: return { text: "Eksik", tone: "warning" };
    case DocumentState.Expired: return { text: `Süresi doldu, ${until}`, tone: "danger" };
    case DocumentState.Expiring: return { text: `${until} günü doluyor`, tone: "warning" };
    case DocumentState.Pending: return { text: "Bakılmayı bekliyor", tone: "info" };
    default: return { text: until ? `Var, ${until} gününe kadar` : "Var", tone: "success" };
  }
}

/** Personelin gördüğü: eksik belge, gönderdiği geri çevrildiyse bunu söyler. */
export function myStateText(d: DocumentStateDto & { files: DocumentFileDto[] }): { text: string; tone: BadgeTone } {
  if (d.state === DocumentState.Missing && d.files.some((f) => f.status === DocumentFileStatus.Rejected))
    return { text: "Geri çevrildi", tone: "danger" };
  return stateText(d);
}

// ── Dosya ──

export const ACCEPTED_FILES = "application/pdf,image/jpeg,image/png,image/webp";
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Göndermeden önce söylenecek sorun; yoksa null. Fotoğraf küçültüldükten sonra bakılır. */
export function fileProblem(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_FILES.split(",").includes(file.type)) return "Yalnız PDF, JPEG, PNG ya da WEBP yükleyebilirsin.";
  if (file.size === 0) return "Dosya boş.";
  if (file.size > MAX_FILE_BYTES) return "Dosya 10 MB'tan büyük.";
  return null;
}

export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
