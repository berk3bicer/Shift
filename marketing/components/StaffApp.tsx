"use client";

import { useState, type ComponentType } from "react";
import clsx from "clsx";
import { CalendarDays, ClipboardList, Hourglass, QrCode, Smartphone, Users, type LucideIcon } from "lucide-react";
import { OPERATIONS_ONLY } from "@/lib/pilot";
import { Section, SectionHeading } from "./ui";
import { PhoneFrame, StaffHoursScreen, StaffScanScreen, StaffShiftScreen, StaffTeamScreen, StaffTodayScreen, StaffWeekScreen } from "./product";

// Ekip telefonda: sol listeden konu seçilir, telefon o ekrana geçer. Ekranlar aynı yükseklikte, sayfa zıplamaz.
const ALL_VIEWS: { icon: LucideIcon; tab: string; title: string; body: string; screen: ComponentType; alt: string }[] = [
  {
    icon: Smartphone,
    tab: "Bugün",
    title: "Mağaza gerekmez",
    body: "Tarayıcıdan açılır, ana ekrana eklenir. Bugünkü vardiya, görevler ve izin talebi tek ekranda.",
    screen: StaffTodayScreen,
    alt: "Personel telefonunda Bugün ekranı: 08:00–16:00 satış vardiyası, bitmesine 5 saat var, giriş düğmesi ve kısayollar",
  },
  {
    icon: CalendarDays,
    tab: "Haftam",
    title: "Haftasını bir bakışta görür",
    body: "Yedi gün yan yana, sabahçı mı akşamcı mı bakınca belli. Sen yayınlayınca haber gelir, “bu hafta kaçta geliyorum?” diye sormaz.",
    screen: StaffWeekScreen,
    alt: "Personel telefonunda Vardiyalar ekranı: yedi gün yan yana, vardiyalar saatine göre yerinde",
  },
  {
    icon: Users,
    tab: "Ekip",
    title: "Kiminle çalıştığını bilir",
    body: "Şubenin yayınlanan çizelgesini açar, değiştiremez. Kim kaçta geliyor, sen söylemeden görür. Telefonu yan çevirince haftanın tamamı çıkar.",
    screen: StaffTeamScreen,
    alt: "Personel telefonunda ekip çizelgesi: cuma gününün vardiyaları görev görev, saat çizgisinde, kendi vardiyası işaretli",
  },
  {
    icon: QrCode,
    tab: "Giriş",
    title: "Girişi QR ile yapar",
    body: "Şube cihazındaki kod 10 saniyede bir yenilenir. Telefonuyla okutur, saat kaydedilir. İnternet yoksa saat telefonda bekler.",
    screen: StaffScanScreen,
    alt: "Telefonla QR kod okutma, ardından Giriş yapıldı, saat 08:00 ekranı",
  },
  {
    icon: Hourglass,
    tab: "Saat",
    title: "Saatini görür, kendi onaylar",
    body: "Ay bitince saatini telefonundan onaylar, yanlış günü yazar. Avansı da buradan ister. Kazancını gösterip göstermemek senin kararın.",
    screen: StaffHoursScreen,
    alt: "Personel telefonunda Saatlerim ekranı: Kasım saatleri onaya sorulmuş, 184 saat; Aralık toplamı, brüt, avans, ödenecek tutar ve Avans iste düğmesi",
  },
];

// Pilot modunda Saat ekranı yoktur (avans ve kazanç gösterir); yerine vardiya sayfası gelir, seçim hep beş başlıktır.
const SHIFT_VIEW: (typeof ALL_VIEWS)[number] = {
  icon: ClipboardList,
  tab: "Vardiya",
  title: "Gününe hazır gelir",
  body: "Vardiyasına dokununca kiminle hangi saatlerde birlikte olduğunu ve o gün ona düşen işleri görür.",
  screen: StaffShiftScreen,
  alt: "Personel telefonunda vardiya sayfası: 11 Aralık Cuma 08:00–16:00, birlikte çalışılacak dört kişi ve günün işleri",
};
const VIEWS = OPERATIONS_ONLY ? ALL_VIEWS.map((v) => (v.tab === "Saat" ? SHIFT_VIEW : v)) : ALL_VIEWS;

export default function StaffApp() {
  const [active, setActive] = useState(0);
  const { screen: Screen, alt, title, body } = VIEWS[active];
  return (
    <Section id="ekip-cebinde">
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 lg:grid-cols-[1fr_minmax(0,420px)] lg:gap-20">
        <div>
          <SectionHeading title="Ekip vardiyasını telefonundan görür" lead="Bir başlık seç, telefonda ne gördüklerini izle." />
          <ul className="mt-10 hidden max-w-[40rem] space-y-1.5 lg:block">
            {VIEWS.map((v, i) => {
              const on = i === active;
              return (
                <li key={v.title}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setActive(i)}
                    className={clsx("group flex w-full gap-4 rounded-2xl p-5 text-left transition-colors duration-200", on ? "bg-foam" : "hover:bg-foam/60")}
                  >
                    <span className={clsx("flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-200", on ? "bg-crema text-espresso" : "bg-foam text-espresso")}>
                      <v.icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex min-h-11 items-center font-display text-xl font-bold leading-tight text-espresso">{v.title}</span>
                      <span className={clsx("fold", on && "fold-open")}>
                        <span className="block overflow-hidden text-base text-muted">{v.body}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="rounded-[2rem] bg-foam px-4 pb-8 pt-4 sm:px-10 lg:py-10">
          {/* Dar ekran: seçim telefonun hemen üstünde durur, dokununca değişen şey göz önündedir. */}
          <div className="mx-auto mb-6 max-w-[26rem] lg:hidden">
            <div role="group" aria-label="Personel ekranı seç" className="grid grid-cols-5 gap-1 rounded-2xl bg-foam-2 p-1">
              {VIEWS.map((v, i) => (
                <button
                  key={v.tab}
                  type="button"
                  aria-pressed={i === active}
                  onClick={() => setActive(i)}
                  className={clsx("flex h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold min-[380px]:text-[0.8125rem] transition-colors duration-200", i === active ? "bg-espresso text-milk" : "text-espresso")}
                >
                  <v.icon aria-hidden="true" className={clsx("size-5", i === active && "text-crema")} strokeWidth={1.75} />
                  {v.tab}
                </button>
              ))}
            </div>
            <div key={active} className="anim-swap mt-5 min-h-[7.5rem] px-1" aria-live="polite">
              <h3 className="font-display text-h3 text-espresso">{title}</h3>
              <p className="mt-1 text-base text-muted">{body}</p>
            </div>
          </div>
          <PhoneFrame label={alt}>
            <div key={active} className="anim-swap">
              <Screen />
            </div>
          </PhoneFrame>
        </div>
      </div>
    </Section>
  );
}
