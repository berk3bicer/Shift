"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlignLeft, ArrowDown, ChevronDown, Ellipsis, EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import { Button, IconButton, buttonStyles } from "@/components/ui";
import { chromeIntent, type GuideWay } from "@/lib/pwa";

type Step = { icon: ReactNode; text: ReactNode };

const b = (text: string) => <strong className="font-semibold text-ink">{text}</strong>;
const share: Step = { icon: <Share />, text: <>{b("Paylaş")}’a dokun</> };
const more: Step = { icon: <ChevronDown />, text: <>Alt sırada {b("Daha Fazla")}’ya dokun</> };
const add: Step = { icon: <SquarePlus />, text: <>{b("Ana Ekrana Ekle")}’ye dokun</> };
const done: Step = { icon: <span className="text-[13px] font-semibold">Ekle</span>, text: <>Sağ üstte {b("Ekle")}’ye dokun, bitti</> };

const STEPS: Partial<Record<GuideWay, Step[]>> = {
  "safari-27": [{ icon: <AlignLeft />, text: <>Adresin solundaki {b("sayfa menüsüne")} dokun</> }, share, more, add, done],
  "safari-26": [{ icon: <Ellipsis />, text: <>Adresin yanındaki {b("üç noktaya")} dokun</> }, share, more, add, done],
  safari: [share, { ...add, text: <>Listeyi kaydır, {b("Ana Ekrana Ekle")}’ye dokun</> }, done],
  "ios-browser": [{ ...share, text: <>Adres çubuğundaki {b("Paylaş")}’a dokun</> }, { ...add, text: <>{b("Ana Ekrana Ekle")}’yi bul, gerekirse {b("Daha Fazla")}’ya dokun</> }, done],
  firefox: [{ icon: <EllipsisVertical />, text: <>Tarayıcının {b("üç nokta")} menüsünü aç</> }, { ...add, text: <>{b("Ana ekrana ekle")}’ye dokun</> }],
};

// Tarayıcının menüsünden ekleme adımları. Pencere değildir: ekranın üstünde durur, sayfayı kilitlemez,
// kişi tarayıcının alttan açılan menüsünde ilerlerken adımlar görünmeye devam eder.
export default function InstallGuide({ way, onClose }: { way: GuideWay; onClose: () => void }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const steps = STEPS[way];

  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }

  return createPortal(
    <>
      <section
        role="dialog"
        aria-label="Ana ekrana ekle"
        className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 mx-auto max-w-sm animate-rise-in rounded-2xl border border-line bg-surface p-4 shadow-float print:hidden"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-heading text-ink">{steps ? "Ana ekrana ekle" : way === "ios-app" ? "Önce Safari’de aç" : "Önce Chrome’da aç"}</h2>
          <IconButton label="Kapat" type="button" className="-mr-2 -mt-2" autoFocus onClick={onClose}><X /></IconButton>
        </div>
        {steps ? (
          <>
            <ol className="mt-1 space-y-2">
              {steps.map((s, i) => (
                <li key={i} className="flex items-center gap-3 text-sm leading-5 text-ink-soft">
                  <span aria-hidden="true" className="flex h-9 w-11 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink [&_svg]:size-5">{s.icon}</span>
                  <span>{s.text}</span>
                </li>
              ))}
            </ol>
            {/* iPhone'da eklenen uygulama tarayıcının oturumunu görmez. */}
            {way !== "firefox" && <p className="mt-3 text-[13px] leading-5 text-muted">Simgeden ilk açılışta bir kez giriş yaparsın.</p>}
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm leading-5 text-ink-soft">Burası başka bir uygulamanın içi, buradan eklenmiyor.</p>
            {way === "android-app" ? (
              <a href={chromeIntent(location.href)} className={buttonStyles({ size: "lg", fullWidth: true })}>Chrome’da aç</a>
            ) : (
              <>
                <Button type="button" size="lg" fullWidth onClick={copy}>{copied === "yes" ? "Kopyalandı" : "Bağlantıyı kopyala"}</Button>
                <p role="status" className="text-[13px] leading-5 text-muted">
                  {copied === "yes" ? "Safari’yi aç, adres çubuğuna yapıştır." : copied === "no" ? `Kopyalanamadı. Safari’ye şunu yaz: ${location.host}` : "Sonra Safari’ye yapıştır."}
                </p>
              </>
            )}
          </div>
        )}
      </section>
      {/* Yeri yalnız bu sürümde denendi; ötekilerde yanlış yeri göstermesin diye ok çıkmaz. */}
      {way === "safari-27" && (
        <span aria-hidden="true" className="pointer-events-none fixed bottom-3 left-[26%] z-50 -translate-x-1/2 sm:hidden print:hidden">
          <span className="flex size-12 animate-point-down items-center justify-center rounded-full bg-accent text-ink shadow-float"><ArrowDown className="size-6" /></span>
        </span>
      )}
    </>,
    document.body,
  );
}
