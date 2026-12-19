"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellOff,
  CalendarDays,
  CircleCheck,
  Clock,
  ListTodo,
  Megaphone,
  Palmtree,
  Repeat,
  type LucideIcon,
} from "lucide-react";
import type { NotificationDto } from "@/lib/types";
import { markNotificationAsRead, fetchNotifications } from "@/lib/api-client";
import { cn } from "@/lib/cn";

// Zili canlı tutan poll aralığı. SignalR/websocket bu turun kapsamı değil (#13 gap);
// yeni duyuru F5 olmadan makul gecikmeyle düşsün diye hafif polling yeterli.
const POLL_MS = 45_000;

// Backend NotificationType enum'ı (int) → başlık + ikon + tıklama hedefi.
// 0=ShiftPublished, 1=LateClockIn, 2=TaskAssigned, 3=TaskCompleted, 4=AnnouncementPosted,
// 5=ShiftUpForGrabs, 6=ShiftPoolActionRequested, 7=ShiftTaken, 8=ShiftPoolApproved,
// 9=ShiftPoolRejected, 10=TimeOffRequested, 11=TimeOffApproved, 12=TimeOffRejected.
const NOTIFICATION_META: Record<number, { label: string; href: string; icon: LucideIcon }> = {
  0: { label: "Vardiya programı yayınlandı", href: "/schedule", icon: CalendarDays },
  1: { label: "Geç giriş", href: "/timeclock", icon: Clock },
  2: { label: "Görev atandı", href: "/tasks", icon: ListTodo },
  3: { label: "Görev tamamlandı", href: "/tasks", icon: CircleCheck },
  4: { label: "Yeni duyuru", href: "/announcements", icon: Megaphone },
  5: { label: "Havuzda açık vardiya", href: "/schedule", icon: Repeat },
  6: { label: "Vardiya onayı bekliyor", href: "/schedule", icon: Repeat },
  7: { label: "Vardiya dolduruldu", href: "/schedule", icon: Repeat },
  8: { label: "Vardiya talebin onaylandı", href: "/schedule", icon: Repeat },
  9: { label: "Vardiya talebin reddedildi", href: "/schedule", icon: Repeat },
  10: { label: "İzin talebi", href: "/timeoff", icon: Palmtree },
  11: { label: "İzin onaylandı", href: "/timeoff", icon: Palmtree },
  12: { label: "İzin reddedildi", href: "/timeoff", icon: Palmtree },
};

function relativeTime(iso: string): string {
  const date = new Date(iso);
  const seconds = (Date.now() - date.getTime()) / 1000;
  if (seconds < 60) return "Az önce";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} dk önce`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} sa önce`;
  if (seconds < 172_800) return "Dün";
  return date.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}

// align: "right" → panel zilin sağ kenarına yaslanır (personel başlığı).
// "responsive" → mobilde sağa, masaüstünde (zil kenar menünün tepesinde) sola yaslanıp
// içerik alanına doğru açılır.
export default function NotificationBell({
  initialNotifications,
  align = "right",
}: {
  initialNotifications: NotificationDto[];
  align?: "right" | "responsive";
}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationDto[]>(initialNotifications);
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Optimistic okundu işaretlerini poll ezmesin: yerel olarak okunmuş id'leri tut,
  // sunucudan gelen listeye uygula (backend commit'i yakalayana kadar flicker olmasın).
  const readIdsRef = useRef<Set<string>>(new Set());

  // Canlı tazeleme: sekme görünürken aralıkla bildirimleri yeniden çek. Sekme arka
  // plandayken durdur (gereksiz istek yok), hata sessiz geçilir.
  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      if (document.hidden) return;
      try {
        const fresh = await fetchNotifications();
        if (cancelled) return;
        setNotifications(
          fresh.map((n) => (readIdsRef.current.has(n.id) ? { ...n, isRead: true } : n)),
        );
      } catch {
        // Sessiz geç — zil kritik değil, bir sonraki tur yeniden dener.
      }
    }

    const timer = setInterval(refresh, POLL_MS);
    // Sekmeye geri dönünce hemen tazele (bekleyen aralığı bekleme).
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Dışarı tıklayınca / Esc ile kapat.
  useEffect(() => {
    if (!isOpen) return;
    function onDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setIsOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleNotificationClick = async (notif: NotificationDto) => {
    if (!notif.isRead) {
      // Optimistic okundu işareti — hata olursa sessiz geçilir (sonraki poll gerçeği getirir).
      readIdsRef.current.add(notif.id);
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)));
      try {
        await markNotificationAsRead(notif.id);
      } catch {
        // Sessiz geç.
      }
    }

    setIsOpen(false);

    const target = NOTIFICATION_META[notif.type]?.href;
    if (target) {
      router.push(target);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        aria-label={unreadCount > 0 ? `Bildirimler, ${unreadCount} okunmamış` : "Bildirimler"}
        aria-expanded={isOpen}
        className={cn(
          "relative flex size-10 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink lg:size-9",
          isOpen && "bg-ink/[0.05] text-ink",
        )}
      >
        <Bell aria-hidden="true" className="size-[18px]" strokeWidth={1.85} />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-2 top-2 size-2 animate-dot-in rounded-full bg-accent ring-2 ring-[var(--bell-bg,#ffffff)]"
          />
        )}
      </button>

      {isOpen && (
        <div
          className={cn(
            "absolute top-full z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] animate-pop-in overflow-hidden origin-top-right lg:origin-top-left rounded-xl border border-line bg-surface shadow-float",
            align === "responsive" ? "right-0 lg:left-0 lg:right-auto" : "right-0",
          )}
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h3 className="text-sm font-semibold text-ink">Bildirimler</h3>
            {unreadCount > 0 && (
              <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent-ink tabular-nums">
                {unreadCount} yeni
              </span>
            )}
          </div>

          <div className="max-h-[min(24rem,60vh)] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <BellOff aria-hidden="true" className="mb-2 size-5 text-faint" />
                <p className="text-sm font-medium text-ink">Bildirim yok</p>
                <p className="mt-0.5 text-xs text-muted">Yeni bir gelişme olduğunda burada görürsün.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {notifications.map((notif) => {
                  const meta = NOTIFICATION_META[notif.type];
                  const Icon = meta?.icon ?? Bell;
                  return (
                    <li key={notif.id}>
                      <button
                        type="button"
                        onClick={() => handleNotificationClick(notif)}
                        className={cn(
                          "flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-subtle",
                          !notif.isRead && "bg-accent-soft/40",
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
                            notif.isRead
                              ? "border-line bg-surface text-faint"
                              : "border-accent/30 bg-surface text-accent-ink",
                          )}
                        >
                          <Icon aria-hidden="true" className="size-4" strokeWidth={1.85} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span
                              className={cn(
                                "text-[13px] leading-5",
                                notif.isRead ? "font-medium text-ink-soft" : "font-semibold text-ink",
                              )}
                            >
                              {meta?.label ?? "Bildirim"}
                            </span>
                            {!notif.isRead && (
                              <span aria-label="Okunmamış" className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" />
                            )}
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-5 text-muted">
                            {notif.message}
                          </span>
                          <span className="mt-1 block text-xs text-faint">{relativeTime(notif.createdAt)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
