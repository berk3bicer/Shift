"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MonitorSmartphone, Power, Store, Trash2, UserRound } from "lucide-react";
import { cn } from "@/lib/cn";
import { ApiClientError, closeThisScreen, pairClockScreen, removeClockScreen } from "@/lib/api-client";
import { formatInstant } from "@/lib/date";
import { afterLogout, beforeLogout } from "@/lib/device-cleanup";
import type { ClockScreenDto } from "@/lib/types";
import ScreenPreview from "./ScreenPreview";
import { Alert, Badge, Button, Card, CardHeader, Field, IconButton, Input, PageHeader, useConfirm } from "@/components/ui";

// Sunucu "son görülme"yi beş dakikada bir yazar; bundan yeniyse ekran açık demektir.
const RECENT_MS = 7 * 60_000;

// Hesaptan çıkılıp çıkılmayacağı cihazın durduğu yere bağlıdır; kişiye yerini sorarız, sonucunu söyleriz.
type Place = "shop" | "mine";
const PLACES = [
  {
    value: "shop", icon: Store, title: "Şubede, herkesin uzanabileceği yerde",
    text: "Ekran açılırken hesabından çıkılır, cihazda yalnız kod kalır. Çizelgeyi, ücretleri ve ekibin bilgilerini kimse açamaz. Panele girmek için yeniden giriş yaparsın.",
  },
  {
    value: "mine", icon: UserRound, title: "Yanımda, yalnız ben kullanıyorum",
    text: "Hesabın açık kalır, “Panele dön” düğmesiyle şifre yazmadan geri gelirsin. Cihazı ortada bırakma: eline alan, paneli senin hesabınla kullanır.",
  },
] as const satisfies readonly { value: Place; icon: typeof Store; title: string; text: string }[];

// Şube ekranları: bu cihazı ekran yapma ve kurulu ekranların listesi. Kurulum, ekran olacak cihazda
// yapılır (kimlik o cihazın çerezine yazılır). Yalnız puantaj düzeltebilen (sahip, yönetici) açar.
export default function ClockScreensBoard({
  branchId,
  branchName,
  screens,
  thisId,
}: {
  branchId: string;
  branchName: string;
  screens: ClockScreenDto[];
  thisId: string | null; // bu cihazdaki ekranın id'si
}) {
  const router = useRouter();
  const thisScreen = screens.find((s) => s.id === thisId);
  const [name, setName] = useState("");
  const [place, setPlace] = useState<Place>("shop");
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const { confirm, confirmDialog } = useConfirm();

  // Sayfa açıkken de doğru kalsın diye tarayıcının saatine göre.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const look = () => setNow(Date.now());
    look();
    const timer = setInterval(look, 60_000);
    return () => clearInterval(timer);
  }, []);
  const recent = (s: ClockScreenDto) => now !== null && !!s.lastSeenAt && now - Date.parse(s.lastSeenAt) < RECENT_MS;

  async function handleOpen(e: FormEvent) {
    e.preventDefault();
    if (!thisScreen && !name.trim()) {
      setNameError("Cihaza bir ad yaz.");
      document.getElementById("screen-name")?.focus();
      return;
    }
    setError(null);
    setSaving(true);
    if (!thisScreen)
      try {
        await pairClockScreen(branchId, name.trim());
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : "Şube ekranı kurulamadı.");
        setSaving(false);
        return;
      }
    if (place === "shop") {
      await beforeLogout();
      const closed = await fetch("/api/auth/logout", { method: "POST" }).then((r) => r.ok, () => false);
      if (!closed) {
        setError("Ekran hazır ama hesabından çıkılamadı. Yeniden dene; olmazsa menünün altından oturumu kapat.");
        setSaving(false);
        startRefresh(() => router.refresh());
        return;
      }
      await afterLogout();
    }
    // Tam sayfa geçişi: panelin bellekteki verisi cihazda kalmasın.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/ekran");
  }

  async function handleRemove(screen: ClockScreenDto) {
    const here = screen.id === thisId;
    const ok = await confirm({
      title: here ? "Şube ekranı kapatılsın mı?" : `${screen.name} kaldırılsın mı?`,
      description: here
        ? "Bu cihaz artık kod göstermez. İstediğin zaman bu sayfadan yeniden açabilirsin."
        : "O cihaz birkaç saniye içinde kod göstermeyi bırakır. Yeniden kullanmak için ekranı o cihazda tekrar açman gerekir.",
      confirmLabel: here ? "Ekranı kapat" : "Kaldır",
      tone: "danger",
    });
    if (!ok) return;
    setError(null);
    setRemovingId(screen.id);
    try {
      await (here ? closeThisScreen() : removeClockScreen(screen.id));
      startRefresh(() => router.refresh());
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Ekran kapatılamadı.");
    } finally {
      setRemovingId(null);
    }
  }

  const busy = saving || removingId !== null || refreshing;

  return (
    <>
      <PageHeader
        keepDescription
        title="Şube Ekranı"
        description="Şubedeki bir cihaz giriş, çıkış ve mola kodunu gün boyu gösterir. Personel cihaza dokunmaz, kendi telefonuyla okutur."
      />
      <div className="space-y-4">
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

        <Card className="overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)]">
          <div className="grid place-items-center bg-subtle px-6 py-6 lg:order-last lg:border-l lg:border-line">
            <ScreenPreview branchName={branchName} className="w-full max-w-[19rem]" />
          </div>
          <form onSubmit={handleOpen} noValidate>
            <CardHeader
              title={thisScreen ? "Bu cihaz şube ekranı" : "Bu cihazı şube ekranı yap"}
              description={
                thisScreen
                  ? `“${thisScreen.name}” adıyla kurulu. Ekranı yeniden açabilir ya da tamamen kapatabilirsin.`
                  : "Ekran, bu sayfayı açtığın cihazda başlar. Başka bir şube cihazını kullanacaksan Shiftle’a o cihazdan gir."
              }
            />
            <div className="space-y-5 px-5 pb-5 pt-4">
              {!thisScreen && (
                <Field label="Cihazın adı" htmlFor="screen-name" error={nameError}>
                  <Input
                    id="screen-name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setNameError(null);
                    }}
                    aria-invalid={!!nameError}
                    maxLength={60}
                    placeholder="Örn. kasa cihazı"
                    autoComplete="off"
                    className="sm:max-w-sm"
                  />
                </Field>
              )}
              <fieldset>
                <legend className="text-[13px] font-medium text-ink-soft">Bu cihaz nerede duracak?</legend>
                <div className="mt-1.5 grid gap-2.5">
                  {PLACES.map((p) => (
                    <label
                      key={p.value}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-line-strong p-3.5 transition-colors hover:border-line-hover has-checked:border-ink has-checked:bg-subtle/60"
                    >
                      <input
                        type="radio"
                        name="place"
                        checked={place === p.value}
                        onChange={() => setPlace(p.value)}
                        className="mt-0.5 size-4 shrink-0 accent-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{p.title}</span>
                        <span className="mt-0.5 block text-[13px] text-muted">{p.text}</span>
                      </span>
                      <p.icon aria-hidden="true" className="size-5 shrink-0 text-muted" />
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="flex flex-wrap gap-2 max-sm:flex-col">
                <Button type="submit" leftIcon={<MonitorSmartphone />} loading={saving} disabled={busy}>
                  {place === "shop" ? "Hesabımdan çık ve ekranı aç" : "Ekranı aç"}
                </Button>
                {thisScreen && (
                  <Button type="button" variant="danger-soft" leftIcon={<Power />} loading={removingId === thisScreen.id} disabled={busy} onClick={() => handleRemove(thisScreen)}>
                    Ekranı kapat
                  </Button>
                )}
              </div>
            </div>
          </form>
        </Card>

        {screens.length > 0 && (
          <Card className="overflow-hidden">
            <CardHeader title="Kurulu ekranlar" divider />
            <ul className="divide-y divide-line">
              {screens.map((s) => (
                <li key={s.id} className={cn("flex items-center gap-3 py-3 pl-5 pr-3 transition-opacity", removingId === s.id && "opacity-60")}>
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-lg", recent(s) ? "bg-espresso text-foam" : "bg-subtle text-muted")}>
                    <MonitorSmartphone aria-hidden="true" className="size-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink">
                      <span className="min-w-0 wrap-break-word">{s.name}</span>
                      {s.id === thisId && <Badge tone="neutral">Bu cihaz</Badge>}
                    </p>
                    <p className="text-[13px] text-muted">
                      <span className={cn(recent(s) && "font-medium text-success-ink")}>
                        {recent(s) ? "Az önce kod gösterdi" : s.lastSeenAt ? `Son görülme ${formatInstant(s.lastSeenAt)}` : "Henüz kod göstermedi"}
                      </span>
                      {s.createdByName && `, kuran ${s.createdByName}`}
                    </p>
                  </div>
                  <IconButton type="button" label={s.id === thisId ? "Ekranı kapat" : `Kaldır: ${s.name}`} loading={removingId === s.id} disabled={busy} onClick={() => handleRemove(s)}>
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      {confirmDialog}
    </>
  );
}
