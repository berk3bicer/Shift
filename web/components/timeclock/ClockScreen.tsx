"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, LogIn, Maximize, MonitorOff, Power, WifiOff } from "lucide-react";
import ShiftleMark from "@/components/brand/ShiftleMark";
import { Alert, Button, ButtonLink, Spinner, useConfirm } from "@/components/ui";
import { ApiClientError, closeThisScreen, fetchScreenCode } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatDayLong } from "@/lib/date";
import { useClockQr } from "@/lib/use-clock-qr";
import ClockCode from "./ClockCode";
import RollingClock from "./RollingClock";

const removed = (err: unknown) => err instanceof ApiClientError && err.status === 404;
const retry = (err: unknown) => !removed(err);

// Ekran açık kalsın. Tarayıcı izni sayfa arka plana gidince düşürür, geri gelince yeniden istenir.
// false: cihaz desteklemiyor ya da (pil azken) izin vermedi.
function useAwake(): boolean {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (stopped) void lock.release();
        else setAwake(true);
      } catch {
        if (!stopped) setAwake(false);
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, []);
  return awake;
}

// Saat sunucudan gelir: kayda yazılacak saatle ekrandaki aynı olsun, cihazın saati yanlış olabilir.
// Tam saniyede ilerler. Dönen değer duvar saatidir (UTC gibi okunur), saat gelene kadar null.
function useServerClock(serverNow: string | undefined): number | null {
  const [now, setNow] = useState<number | null>(null);
  const ahead = useRef<number | null>(null);
  useEffect(() => {
    if (!serverNow) return;
    const measured = Date.parse(serverNow) - Date.now();
    // Her kodda ağ gecikmesi kadar oynar; küçük fark için saat geri alınmaz.
    if (ahead.current === null || Math.abs(measured - ahead.current) > 1500) ahead.current = measured;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const at = Date.now() + ahead.current!;
      setNow(at);
      timer = setTimeout(tick, 1000 - (at % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, [serverNow]);
  return now;
}

const CODE_MS = 20_000;

// Dakikanın üç bloğu: kod 20 saniyede bir değişir, her blok bir kodun ömrüdür. Dolan bloğun ardından
// yeni kod iner, üçüncüsünde dakika döner ve bloklar yana çekilir. Her dakika yeniden kurulur (key).
function MinuteBlocks({ intoMinute, first }: { intoMinute: number; first: boolean }) {
  const [start] = useState(intoMinute);
  const active = Math.floor(intoMinute / CODE_MS);
  return (
    <div aria-hidden="true" className="flex gap-[0.14em]">
      {[0, 1, 2].map((i) => (
        <span key={i} className="relative h-[max(6px,0.085em)] flex-1 overflow-hidden rounded-[3px] bg-espresso-line">
          {!first && <span className="ui-block-out absolute inset-0 bg-crema" style={{ animationDelay: `${[0, 60, 100][i]}ms` }} />}
          <span
            className={cn("ui-block-fill absolute inset-0 transition-colors duration-300", i === active ? "bg-accent" : "bg-crema")}
            style={{ animationDelay: `${i * CODE_MS - start}ms` }}
          />
        </span>
      ))}
    </div>
  );
}

// İki yüzlü pano: açık yüzde yalnız kod (ya da boş çerçevesi), koyu yüzde saat ve ne yapılacağı.
// 8.4vmin: kodun çevresinde en az dört noktalık boşluk; daha azında okuyucular zorlanır.
function Board({ code, children }: { code: ReactNode; children: ReactNode }) {
  return (
    <main data-board className="flex min-h-dvh flex-1 flex-col bg-espresso text-foam landscape:flex-row">
      <div className="flex shrink-0 items-center justify-center bg-canvas pb-[8.4vmin] pl-[max(8.4vmin,env(safe-area-inset-left))] pr-[8.4vmin] pt-[max(8.4vmin,env(safe-area-inset-top))] portrait:pr-[max(8.4vmin,env(safe-area-inset-right))] landscape:w-[min(52vw,100dvh)]">
        <div className="w-[min(100%,41dvh)] [@media(max-height:42rem)]:w-[min(100%,38dvh)] landscape:w-full!">{code}</div>
      </div>
      <div className="@container flex min-w-0 flex-1 flex-col justify-between gap-5 [@media(max-height:42rem)]:gap-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(5vmin,1.25rem)] pr-[max(5vmin,1.25rem,env(safe-area-inset-right))] pt-5 landscape:pt-[max(1.25rem,env(safe-area-inset-top))] portrait:pl-[max(8.4vmin,env(safe-area-inset-left))] portrait:pr-[max(8.4vmin,env(safe-area-inset-right))]">
        {children}
      </div>
    </main>
  );
}

// Koyu yüzdeki düğmeler: kenarı ve dolgusu üzerine gelmeden de görünür, uzaktan da düğme olduğu belli olur.
const ON_DARK = "border-mocha! bg-white/10! text-foam! shadow-none! hover:border-latte! hover:bg-white/20!";

// Alttaki iki düğme dar panelde de yan yana sığar.
const FOOT = cn(ON_DARK, "@max-[22rem]:flex-1 @max-[22rem]:px-2!");

const HEADLINE = "text-[clamp(1.375rem,min(4.4vmin,7.4cqi),3.25rem)] font-semibold leading-[1.15] tracking-tight";
const SUBLINE = "mt-2 max-w-prose text-[clamp(0.9375rem,2.3vmin,1.5rem)] leading-normal text-latte";

// Şube ekranı: dükkândaki tablet ya da bilgisayar. Personel dokunmaz; bakar ve telefonuyla okutur.
// Uzaktan (tezgâhın öbür yanından) okunsun diye kod ekranın kısa kenarı kadar büyür.
// signedIn: kuran kişi hesabından çıkmamış, panele şifresiz döner. Kapatmak her durumda yönetici işidir.
export default function ClockScreen({ signedIn, askClose }: { signedIn: boolean; askClose: boolean }) {
  const load = useCallback(() => fetchScreenCode(), []);
  const { code, image, error } = useClockQr(load, retry);
  const awake = useAwake();
  const now = useServerClock(code?.now);

  // Yeni sürüm yayınlandıysa sayfa kendini yeniler.
  const release = useRef<string | null>(null);
  useEffect(() => {
    if (!code) return;
    release.current ??= code.release;
    if (release.current !== code.release) window.location.reload();
  }, [code]);

  const [canFill, setCanFill] = useState(false);
  useEffect(() => {
    const look = () => setCanFill(document.fullscreenEnabled && !document.fullscreenElement && !window.matchMedia("(display-mode: standalone)").matches);
    look();
    document.addEventListener("fullscreenchange", look);
    return () => document.removeEventListener("fullscreenchange", look);
  }, []);

  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const askToClose = useCallback(async () => {
    const ok = await confirm(
      signedIn
        ? {
            title: "Şube ekranı kapatılsın mı?",
            description: "Bu cihaz artık kod göstermez, personel buradan giriş-çıkış yapamaz. Paneldeki Şube Ekranı sayfasından yeniden açabilirsin.",
            confirmLabel: "Ekranı kapat",
            tone: "danger",
          }
        : {
            title: "Ekranı yalnız yönetici kapatabilir",
            description: "Yönetici hesabıyla giriş yap. Girince kapatma onayı bu ekranda çıkar.",
            confirmLabel: "Giriş yap",
          },
    );
    if (!ok) return;
    if (!signedIn) return router.push("/login?ekran=kapat");
    setCloseError(null);
    setClosing(true);
    try {
      await closeThisScreen();
      router.push("/sube-ekrani");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) return router.push("/login?ekran=kapat");
      setCloseError(
        !(err instanceof ApiClientError)
          ? "Ekran kapatılamadı. İnterneti kontrol edip yeniden dene."
          : err.status === 403
            ? "Bu hesap ekranı kapatamaz. Panele dönüp hesaptan çık, sonra yönetici hesabıyla gir."
            : err.message,
      );
      setClosing(false);
    }
  }, [confirm, router, signedIn]);

  // Girişten dönen yönetici: onay kendiliğinden açılır, sayfa yenilenirse bir daha açılmaz.
  useEffect(() => {
    if (!askClose) return;
    window.history.replaceState(null, "", "/ekran");
    const timer = setTimeout(() => void askToClose(), 0);
    return () => clearTimeout(timer);
  }, [askClose, askToClose]);

  // Açılışta geçmiş bir dakika yoktur, boşalacak blok da olmaz.
  const minute = now === null ? null : Math.floor(now / 60_000);
  const [firstMinute, setFirstMinute] = useState<number | null>(null);
  if (minute !== null && firstMinute === null) setFirstMinute(minute);

  if (removed(error))
    return (
      <Board
        code={
          <ClockCode image={null} className="bg-canvas">
            <MonitorOff aria-hidden="true" className="size-[14%] text-faint" />
          </ClockCode>
        }
      >
        <ShiftleMark variant="onDark" className="size-8 shrink-0" />
        <div>
          <h1 className={HEADLINE}>Bu cihaz şube ekranı değil</h1>
          <p className={SUBLINE}>
            Kapatılmış ya da hiç kurulmamış. Yönetici bu cihazda panele girip menüden Şube Ekranı’nı açar ve yeniden kurar.
          </p>
          <ButtonLink href={signedIn ? "/sube-ekrani" : "/login"} variant="secondary" size="lg" className="mt-6" leftIcon={signedIn ? <ArrowLeft /> : <LogIn />}>
            {signedIn ? "Şube Ekranı sayfasına git" : "Yönetici girişi"}
          </ButtonLink>
        </div>
        <span />
      </Board>
    );

  const iso = now === null ? null : new Date(now).toISOString();

  return (
    <Board
      code={
        <ClockCode image={image} className="bg-canvas">
          {error ? (
            <>
              <WifiOff aria-hidden="true" className="size-[13%] text-warning" />
              <p className="text-[clamp(1.25rem,3.6vmin,2.5rem)] font-semibold leading-tight tracking-tight text-ink">Bağlantı yok</p>
              <p className="text-[clamp(0.875rem,2.1vmin,1.375rem)] leading-normal text-muted">İnternet gelince kod kendiliğinden görünür.</p>
            </>
          ) : (
            <Spinner />
          )}
        </ClockCode>
      }
    >
      <header className="flex min-h-10 items-center justify-between gap-4">
        <p className="flex min-w-0 items-center gap-3 text-[clamp(1rem,2.4vmin,1.375rem)] font-medium leading-tight">
          <ShiftleMark variant="onDark" className="size-[1.6em] shrink-0" />
          <span className="min-w-0 wrap-break-word">{code?.branchName}</span>
        </p>
        {canFill && (
          <Button type="button" variant="secondary" size="lg" className={ON_DARK} leftIcon={<Maximize />} onClick={() => void document.documentElement.requestFullscreen().catch(() => {})}>
            Tam ekran
          </Button>
        )}
      </header>

      {/* Saat gelene kadar yeri boş durur, altındaki yazı kaymaz. */}
      <div className={cn("w-fit text-[clamp(3.5rem,min(16vmin,29cqi),13rem)] portrait:text-[clamp(3.5rem,min(16vmin,10.5dvh),13rem)] leading-none", !iso && "invisible")}>
        <p className="text-[clamp(0.875rem,2.3vmin,1.375rem)] leading-tight text-latte">{iso ? formatDayLong(iso) : "Tarih"}</p>
        <RollingClock time={iso ? iso.slice(11, 19) : "00:00:00"} className="-ml-[0.06em]" />
        <div className={cn("mt-[0.08em] transition-opacity duration-300", !image && "opacity-30")}>
          <MinuteBlocks key={minute} intoMinute={(now ?? 0) % 60_000} first={minute === firstMinute} />
        </div>
      </div>

      <div>
        <h1 className={HEADLINE}>Giriş ve çıkış için telefonunla okut</h1>
        <p className={cn(SUBLINE, "[@media(max-height:42rem)]:hidden")}>Shiftle’da Giriş / Çıkış ekranını aç ve kodu okut.</p>
        <footer className="mt-[3vmin] flex flex-wrap items-center gap-2">
          <ButtonLink href={signedIn ? "/" : "/login"} variant="secondary" size="lg" className={FOOT} leftIcon={signedIn ? <ArrowLeft /> : <LogIn />}>
            {signedIn ? "Panele dön" : "Yönetici girişi"}
          </ButtonLink>
          <Button type="button" variant="secondary" size="lg" className={FOOT} leftIcon={<Power />} loading={closing} onClick={() => void askToClose()}>
            Ekranı kapat
          </Button>
          {closeError && <Alert tone="danger" className="w-full" onDismiss={() => setCloseError(null)}>{closeError}</Alert>}
          {!awake && <p className="w-full max-w-prose text-xs text-latte">Bu cihaz ekranı açık tutmaya izin vermedi. Kendiliğinden kapanıyorsa cihazın ayarlarından otomatik kilidi kapat.</p>}
        </footer>
      </div>
      {confirmDialog}
    </Board>
  );
}
