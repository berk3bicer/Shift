import { formatDayShort, formatInstant, formatTime } from "./date";
import { ClockChangeKind as Kind, type ClockChangeDto } from "./types";

// Kaydın geçmişindeki cümleler. Saatler duvar saati, "ne zaman" gerçek andır.

const range = (from: string, to: string | null, withDay: boolean) =>
  `${withDay ? `${formatDayShort(from.slice(0, 10))} ` : ""}${formatTime(from)} – ${to ? formatTime(to) : "…"}`;

export function historySentence(c: ClockChangeDto): string {
  // Kayıt başka güne taşındıysa yalnız saat yanıltır: gün de yazılır.
  const moved = !!c.fromIn && !!c.toIn && c.fromIn.slice(0, 10) !== c.toIn.slice(0, 10);
  const before = c.fromIn ? range(c.fromIn, c.fromOut, moved) : null;
  const after = c.toIn ? range(c.toIn, c.toOut, moved) : null;
  const titled = (title: string, times: string | null) => (times ? `${title}: ${times}` : title);
  const changed = (title: string) => titled(title, before && after && before !== after ? `${before} yerine ${after}` : after);

  switch (c.kind) {
    case Kind.Added: return titled("Kayıt eklendi", after);
    case Kind.Corrected: return before === after ? titled("Kayıt düzeltildi, saatler aynı", after) : changed("Saat düzeltildi");
    case Kind.RequestApproved: return titled("Saatler onaylandı", after);
    case Kind.RequestRejected: return titled("Giriş reddedildi", after);
    case Kind.LateLeaveApproved: return "Geç çıkış onaylandı";
    case Kind.LateLeaveRejected: return "Geç çıkış reddedildi";
    case Kind.LateInApproved: return "Geç giriş onaylandı";
    case Kind.EarlyOutApproved: return "Erken çıkış onaylandı";
    case Kind.ApprovalRemoved: return "Geç giriş ya da erken çıkış onayı kaldırıldı";
    case Kind.BreakAdded: return titled("Mola eklendi", after);
    case Kind.BreakCorrected: return changed("Mola düzeltildi");
    case Kind.BreakDeleted: return titled("Mola silindi", before);
    default: return "Kayıt değiştirildi";
  }
}

export const historyByline = (c: ClockChangeDto) => `${c.byName ?? "Bilinmeyen kişi"}, ${formatInstant(c.at)}`;
