import type { AlertTone } from "@/components/ui/Alert";
import type { BadgeTone } from "@/components/ui/Badge";
import { SubscriptionState, type SubscriptionStatus } from "./types";

// Abonelik durumunun ekrandaki karşılığı. Asıl karar API'dedir (SubscriptionRules).

export const SUBSCRIPTION_BADGE: Record<SubscriptionState, { label: string; tone: BadgeTone }> = {
  [SubscriptionState.Trial]: { label: "Deneme", tone: "info" },
  [SubscriptionState.Active]: { label: "Aktif", tone: "success" },
  [SubscriptionState.Grace]: { label: "Ödeme gecikti", tone: "warning" },
  [SubscriptionState.ReadOnly]: { label: "Salt okunur", tone: "danger" },
  [SubscriptionState.Suspended]: { label: "Askıda", tone: "neutral" },
};

const WARN_DAYS = 7; // e-posta hatırlatmasıyla aynı eşik

export type Notice = { tone: AlertTone; title: string; text: string; link?: string };

// Her sayfanın üstündeki bant. null = söylenecek bir şey yok.
export function subscriptionNotice(s: SubscriptionStatus, owner: boolean): Notice | null {
  if (!owner) {
    return s.canWrite
      ? null
      : {
          tone: "warning",
          title: "Şu an yalnız görüntüleme açık",
          text: "Kayıtlarını görebilir ve açık girişinden çıkış yapabilirsin. Diğer işlemler için işletme sahibine haber ver.",
        };
  }
  switch (s.state) {
    case SubscriptionState.Trial:
      return s.daysLeft > WARN_DAYS
        ? null
        : {
            tone: "warning",
            title: s.daysLeft <= 1 ? "Denemenin son günü" : `Denemenin bitmesine ${s.daysLeft} gün var`,
            text: "Süre bitince kayıtlarını görürsün ama değişiklik yapamazsın.",
            link: "Aboneliği başlat",
          };
    case SubscriptionState.Grace:
      return {
        tone: "warning",
        title: "Ödemen gecikti",
        text: `${s.daysLeft} gün daha her şey çalışır, sonra panel salt okunur olur.`,
        link: "Ödeme bilgisi",
      };
    case SubscriptionState.ReadOnly:
      return {
        tone: "danger",
        title: "Panel salt okunur",
        text: "Süren doldu. Kayıtların duruyor, görebilir ve indirebilirsin. Değişiklik için aboneliğini başlat.",
        link: "Aboneliği başlat",
      };
    case SubscriptionState.Suspended:
      return {
        tone: "danger",
        title: "Hesabın askıda",
        text: "Kayıtlarını görebilirsin, değişiklik yapamazsın. Açmak için bizimle iletişime geç.",
        link: "İletişim",
      };
    default:
      return null;
  }
}
