"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Bell,
  BellOff,
  CalendarDays,
  CheckCheck,
  CircleCheck,
  Clock,
  ClipboardCheck,
  Coffee,
  Trash2,
  ListTodo,
  NotebookPen,
  UserCheck,
  UserPlus,
  Wallet,
  Volume2,
  VolumeX,
  Megaphone,
  Palmtree,
  Repeat,
  type LucideIcon, FileCheck, FileClock, FileX, GraduationCap, HandCoins, HeartHandshake, Thermometer } from "lucide-react";
import type { NotificationDto } from "@/lib/types";
import { deleteNotification, deleteReadNotifications, markAllNotificationsAsRead, markNotificationAsRead, fetchNotifications } from "@/lib/api-client";
import { NEWS_EVENT } from "@/components/shell/RefreshOnReturn";
import { Button, IconButton } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/useConfirm";
import { cn } from "@/lib/cn";
import { rememberBranch } from "@/lib/branchCookie";
import { notificationBranch, notificationTarget } from "@/lib/notification-target";
import type { Access } from "@/lib/roles";
import PushConsentDialog from "@/components/legal/PushConsentDialog";
import { MARKETING_URL } from "@/lib/config";
import {
  clearDelivered, disablePush, phoneRings, pushState as readPushState, setBadge, snoozePush, subscribePushState, syncPush, type PushState,
} from "@/lib/push-client";
import { isSoundEnabled, playNotificationSound, setSoundEnabled, unlockNotificationSound } from "@/lib/notification-sound";

// Zili canlı tutan poll aralığı. SignalR/websocket bu turun kapsamı değil (#13 gap);
// yeni duyuru F5 olmadan makul gecikmeyle düşsün diye hafif polling yeterli.
const POLL_MS = 20_000;       // sekme açıkken
const POLL_HIDDEN_MS = 60_000; // arka planda (telefon kilitliyken tarayıcı zaten kısar)

// Backend NotificationType enum'ı (int) → başlık + ikon. Tıklama hedefi role bağlı: lib/notification-target.ts
// 0=ShiftPublished, 1=LateClockIn, 2=TaskAssigned, 3=TaskCompleted, 4=AnnouncementPosted,
// 5=ShiftUpForGrabs, 6=ShiftPoolActionRequested, 7=ShiftTaken, 8=ShiftPoolApproved,
// 9=ShiftPoolRejected, 10=TimeOffRequested, 11=TimeOffApproved, 12=TimeOffRejected.
const NOTIFICATION_META: Record<number, { label: string; icon: LucideIcon }> = {
  0: { label: "Vardiya programı yayınlandı", icon: CalendarDays },
  1: { label: "Geç giriş", icon: Clock },
  2: { label: "Görev atandı", icon: ListTodo },
  3: { label: "Görev tamamlandı", icon: CircleCheck },
  4: { label: "Yeni duyuru", icon: Megaphone },
  5: { label: "Havuzda açık vardiya", icon: Repeat },
  6: { label: "Vardiya onayı bekliyor", icon: Repeat },
  7: { label: "Vardiya dolduruldu", icon: Repeat },
  8: { label: "Vardiya talebin onaylandı", icon: Repeat },
  9: { label: "Vardiya talebin reddedildi", icon: Repeat },
  10: { label: "İzin talebi", icon: Palmtree },
  11: { label: "İzin onaylandı", icon: Palmtree },
  12: { label: "İzin reddedildi", icon: Palmtree },
  13: { label: "Vardiyan güncellendi", icon: CalendarDays },
  14: { label: "Vardiyan iptal edildi", icon: CalendarDays },
  15: { label: "Geç giriş / erken çıkış onaylandı", icon: Clock },
  16: { label: "Puantaj kaydın düzeltildi", icon: Clock },
  17: { label: "Fazla mesai onaylandı", icon: Wallet },
  18: { label: "Bordro dönemin kapandı", icon: Wallet },
  19: { label: "Pozisyonun değişti", icon: UserCheck },
  20: { label: "Yeni ekip üyesi katıldı", icon: UserPlus },
  21: { label: "Vardiyan yaklaşıyor", icon: Clock },
  22: { label: "Çıkış yapılmadı", icon: Clock },
  23: { label: "Giriş yapılmadı", icon: Clock },
  24: { label: "Vardiya defterine yeni not", icon: NotebookPen },
  25: { label: "Müsaitlik onayı bekliyor", icon: CalendarDays },
  26: { label: "Kontrol listesi tamamlandı", icon: ClipboardCheck },
  27: { label: "Vardiya takası önerildi", icon: Repeat },
  28: { label: "Takas onayı bekliyor", icon: Repeat },
  29: { label: "Vardiya takası onaylandı", icon: Repeat },
  30: { label: "Vardiya takası sonuçlandı", icon: Repeat },
  31: { label: "Müsaitliğin onaylandı", icon: CalendarDays },
  32: { label: "Müsaitliğin onaylanmadı", icon: CalendarDays },
  33: { label: "Plan yayınlanmadı", icon: CalendarDays },
  34: { label: "Vardiyaya gelebilir misin?", icon: CalendarDays },
  35: { label: "Yerine kişi arama", icon: CalendarDays },
  36: { label: "Kontrol listeni bitir", icon: ClipboardCheck },
  37: { label: "Kontrol listesi bitmedi", icon: ClipboardCheck },
  38: { label: "Ölçüm sınır dışında", icon: Thermometer },
  39: { label: "Teşekkür aldın", icon: HeartHandshake },
  40: { label: "Ekibine teşekkür et", icon: HeartHandshake },
  41: { label: "Göstermeye hazır", icon: GraduationCap },
  42: { label: "Yeni bir iş öğrendin", icon: GraduationCap },
  43: { label: "Belgenin süresi doluyor", icon: FileClock },
  44: { label: "Bahşiş payın hazır", icon: HandCoins },
  45: { label: "İzin iptal edildi", icon: Palmtree },
  46: { label: "Kod okutulmadan giriş-çıkış", icon: Clock },
  47: { label: "Giriş-çıkış isteğin", icon: Clock },
  48: { label: "Geç çıkış onayı bekliyor", icon: Clock },
  49: { label: "Geç çıkışın", icon: Clock },
  50: { label: "Avans talebi", icon: Banknote },
  51: { label: "Avans talebin yanıtlandı", icon: Banknote },
  52: { label: "Hesabında yeni kalem", icon: Wallet },
  53: { label: "Saatlerini kontrol et", icon: ClipboardCheck },
  54: { label: "Saatlere itiraz", icon: Clock },
  55: { label: "Mola onayı bekliyor", icon: Coffee },
  56: { label: "Molan", icon: Coffee },
  57: { label: "Moladan döndün mü?", icon: Coffee },
  58: { label: "Belge geldi", icon: FileCheck },
  59: { label: "Belgen kabul edildi", icon: FileCheck },
  60: { label: "Belgen geri çevrildi", icon: FileX },
  61: { label: "Vardiya havuza bırakıldı", icon: Repeat },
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

// align: "staff" → personel: telefonda panel zilin sağ kenarına, yan menüde soluna yaslanır. Telefonda zilin sağındaki
// çıkış düğmesi kadar (42px) taşar; yoksa panel ekranın solundan kesilir.
// "responsive" → telefonda sağa, geniş ekranda (zil soldaki menünün tepesinde) sola yaslanıp
// içerik alanına doğru açılır.
export default function NotificationBell({
  initialNotifications,
  me,
  align = "staff",
}: {
  initialNotifications: NotificationDto[];
  me: Access;
  align?: "staff" | "responsive";
}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationDto[]>(initialNotifications);
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // Yalnız açılır panelde kullanılır (SSR'da render edilmez) → lazy init hydration riski yok.
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const pushState = useSyncExternalStore<PushState>(subscribePushState, readPushState, () => "unsupported");
  const pushOnRef = useRef(false);
  useEffect(() => { pushOnRef.current = pushState === "subscribed"; }, [pushState]);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushDialog, setPushDialog] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [readError, setReadError] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  // Silinenler: yoldaki bir yoklama geri getirmesin.
  const goneRef = useRef<Set<string>>(new Set());
  // Daha önce görülmüş id'ler: yalnız GERÇEKTEN yeni gelenler ses çalar.
  const seenRef = useRef<Set<string>>(new Set(initialNotifications.map((n) => n.id)));

  useEffect(() => {
    void syncPush();
    // Tarayıcı sesi etkileşimsiz engeller: ilk dokunuşta ses motorunu uyandır.
    const unlock = () => unlockNotificationSound();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  // Optimistic okundu işaretlerini poll ezmesin: yerel olarak okunmuş id'leri tut,
  // sunucudan gelen listeye uygula (backend commit'i yakalayana kadar flicker olmasın).
  const readIdsRef = useRef<Set<string>>(new Set());

  // Canlı tazeleme: sekme görünürken aralıkla bildirimleri yeniden çek. Sekme arka
  // plandayken durdur (gereksiz istek yok), hata sessiz geçilir.
  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      try {
        const fresh = await fetchNotifications();
        if (cancelled) return;
        // Yeni + okunmamış bildirim varsa ses çal. Telefon bildirimi açıksa ve uygulama önde
        // değilse sesi telefon bildirimi çalar (sw.js), burada tekrarlanmaz. iPhone'da önde de o çalar.
        const incoming = fresh.filter((n) => !n.isRead && !seenRef.current.has(n.id));
        fresh.forEach((n) => seenRef.current.add(n.id));
        if (incoming.length > 0 && (!pushOnRef.current || (document.hasFocus() && !phoneRings()))) playNotificationSound();
        if (incoming.length > 0) window.dispatchEvent(new Event(NEWS_EVENT)); // açık sayfa da tazelensin
        setNotifications(
          fresh.filter((n) => !goneRef.current.has(n.id)).map((n) => (readIdsRef.current.has(n.id) ? { ...n, isRead: true } : n)),
        );
      } catch {
        // Sessiz geç — zil kritik değil, bir sonraki tur yeniden dener.
      }
    }

    const timer = setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
    const hiddenTimer = setInterval(() => { if (document.hidden) refresh(); }, POLL_HIDDEN_MS);
    // Sekmeye geri dönünce hemen tazele (bekleyen aralığı bekleme).
    const onVisible = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    const onPush = (e: MessageEvent) => {
      if (e.data?.type === "bildirim") refresh();
    };
    navigator.serviceWorker?.addEventListener("message", onPush);

    return () => {
      cancelled = true;
      clearInterval(timer);
      clearInterval(hiddenTimer);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("message", onPush);
    };
  }, []);

  // Dışarı tıklayınca / Esc ile kapat.
  useEffect(() => {
    if (!isOpen) return;
    function onDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setIsOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      // Onay penceresi açıkken Esc onu kapatsın, paneli değil.
      if (e.key === "Escape" && !rootRef.current?.querySelector("dialog")) setIsOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  useEffect(() => setBadge(unreadCount), [unreadCount]);

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead).map((n) => n.id);
    const setRead = (isRead: boolean) =>
      setNotifications((prev) => prev.map((n) => (unread.includes(n.id) ? { ...n, isRead } : n)));
    setReadError(false);
    unread.forEach((id) => readIdsRef.current.add(id));
    setRead(true);
    try {
      await markAllNotificationsAsRead(notifications[0].createdAt); // liste yeniden eskiye
      void clearDelivered(unread).catch(() => {});
    } catch {
      unread.forEach((id) => readIdsRef.current.delete(id));
      setRead(false);
      setReadError(true);
    }
  };

  // Önce listeden kalkar; sunucu reddederse sunucudaki hâl geri gelir.
  async function removeRows(ids: string[], request: () => Promise<unknown>) {
    setDeleteError(false);
    setDeleting(true);
    ids.forEach((id) => goneRef.current.add(id));
    setNotifications((prev) => prev.filter((n) => !goneRef.current.has(n.id)));
    try {
      await request();
      void clearDelivered(ids).catch(() => {});
    } catch {
      ids.forEach((id) => goneRef.current.delete(id));
      setDeleteError(true);
      await fetchNotifications().then(setNotifications).catch(() => {});
    } finally {
      setDeleting(false);
    }
  }

  async function removeOne(notif: NotificationDto) {
    await removeRows([notif.id], () => deleteNotification(notif.id));
  }

  async function removeRead() {
    const ok = await confirm({ title: "Okunanlar silinsin mi?", description: "Okuduğun bildirimlerin hepsi listenden kalkar.", confirmLabel: "Okunanları sil", tone: "danger" });
    if (ok) await removeRows(notifications.filter((n) => n.isRead).map((n) => n.id), deleteReadNotifications);
  }

  const handleNotificationClick = async (notif: NotificationDto) => {
    void clearDelivered([notif.id]).catch(() => {});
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

    const target = notificationTarget(notif.type, me);
    const branch = notificationBranch(target, notif.branchId);
    if (branch) rememberBranch(branch);
    router.push(target);
    if (branch) router.refresh(); // menüdeki şube adı ve açık sayfa da yeni şubeyle çizilsin
  };

  return (
    <div ref={rootRef} className="relative">
      {confirmDialog}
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
            "absolute top-full z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] animate-pop-in overflow-hidden rounded-xl border border-line bg-surface shadow-float",
            align === "responsive" ? "right-0 origin-top-right sm:left-0 sm:right-auto sm:origin-top-left" : "-right-[42px] origin-top-right sm:right-0 panel:left-0 panel:right-auto panel:origin-top-left",
          )}
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex min-h-8 items-center gap-2">
              <h3 className="text-sm font-semibold text-ink">Bildirimler</h3>
              {unreadCount > 0 && (
                <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent-ink tabular-nums">
                  {unreadCount} yeni
                </span>
              )}
            </div>
            {/* iPhone'da bildirimi açık olanın sesini telefonun kendi ayarı belirler. */}
            {!(pushState === "subscribed" && phoneRings()) && (
              <button
                type="button"
                onClick={() => {
                  const next = !soundOn;
                  setSoundOn(next);
                  setSoundEnabled(next);
                  unlockNotificationSound();
                  if (next) playNotificationSound(); // açınca örnek çal
                }}
                aria-label={soundOn ? "Bildirim sesini kapat" : "Bildirim sesini aç"}
                aria-pressed={soundOn}
                className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink"
              >
                {soundOn ? <Volume2 aria-hidden="true" className="size-4" /> : <VolumeX aria-hidden="true" className="size-4" />}
              </button>
            )}
          </div>
          {(pushState === "available" || pushState === "subscribed" || pushState === "denied") && (
            <div className="border-b border-line bg-subtle px-4 py-2 text-xs text-muted">
              {pushState === "denied" ? (
                <p>
                  Bildirim izni kapalı.{" "}
                  {phoneRings()
                    ? "Telefonunun Ayarlar uygulamasında Bildirimler’e, sonra Shiftle’ye girip açabilirsin."
                    : "Tarayıcının site ayarlarından açabilirsin."}
                </p>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p>
                    {pushState === "subscribed"
                      ? "Telefon bildirimi açık, uygulama kapalıyken de gelir."
                      : "Uygulama kapalıyken de ses ve bildirim gelsin."}
                  </p>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={async () => {
                      if (pushState !== "subscribed") {
                        setPushDialog(true);
                        return;
                      }
                      setPushBusy(true);
                      setPushError(null);
                      try {
                        if (pushState === "subscribed") {
                          snoozePush(); // kendisi kapattı, ana sayfada hemen yeniden sorulmasın
                          await disablePush();
                        }
                      } catch {
                        setPushError("Bildirim açılamadı. Daha sonra tekrar dene.");
                      } finally {
                        setPushBusy(false);
                      }
                    }}
                    className="shrink-0 rounded-md px-2 py-1 font-medium text-ink transition-colors hover:bg-ink/[0.06] disabled:opacity-50"
                  >
                    {pushState === "subscribed" ? "Kapat" : "Aç"}
                  </button>
                </div>
              )}
              {pushState === "available" && (
                <p className="mt-1">
                  Açarsan bildirimlerin telefonunun ya da tarayıcının yurt dışındaki bildirim servisinden geçmesine{" "}
                  <a href={`${MARKETING_URL}/bildirim-rizasi`} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-4">
                    açık rıza
                  </a>{" "}
                  verirsin.
                </p>
              )}
              {pushError && <p className="mt-1 text-danger-ink">{pushError}</p>}
              {pushDialog && <PushConsentDialog onClose={() => setPushDialog(false)} />}
            </div>
          )}

          {(unreadCount > 0 || readError) && (
            <div className="flex items-center justify-between gap-3 border-b border-line py-1 pl-4 pr-2">
              <p role="status" className="text-xs text-danger-ink">{readError && "Kaydedilemedi, tekrar dene."}</p>
              <Button type="button" variant="ghost" size="sm" leftIcon={<CheckCheck />} onClick={markAllRead}>
                Tümünü okundu işaretle
              </Button>
            </div>
          )}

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
                    <li key={notif.id} className={cn("flex items-start", !notif.isRead && "bg-accent-soft/40")}>
                      <button
                        type="button"
                        onClick={() => handleNotificationClick(notif)}
                        className="flex min-w-0 flex-1 gap-3 py-3 pl-4 pr-1 text-left transition-colors hover:bg-subtle"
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
                          <span className="mt-1 block text-xs text-faint">
                            {notif.branchName && <span className="text-muted">{notif.branchName} · </span>}
                            {relativeTime(notif.createdAt)}
                          </span>
                        </span>
                      </button>
                      <IconButton type="button" size="sm" label={`Bildirimi sil: ${meta?.label ?? "Bildirim"}`} className="mr-1 mt-2 text-faint!" onClick={() => void removeOne(notif)}>
                        <Trash2 />
                      </IconButton>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {(deleteError || notifications.some((n) => n.isRead)) && (
            <div className="flex items-center justify-between gap-3 border-t border-line py-1 pl-4 pr-2">
              <p role="status" className="text-xs text-danger-ink">{deleteError && "Silinemedi, tekrar dene."}</p>
              {notifications.some((n) => n.isRead) && (
                <Button type="button" variant="ghost" size="sm" loading={deleting} onClick={() => void removeRead()}>
                  Okunanları temizle
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
