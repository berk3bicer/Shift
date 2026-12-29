"use client";

import { OPERATIONS_ONLY } from "@/lib/pilot";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import clsx from "clsx";
import { Section, SectionHeading } from "./ui";
import {
  AnnouncementsScreen,
  ChecklistScreen,
  NotesScreen,
  PanelFrame,
  PayrollScreen,
  PoolScreen,
  PulseScreen,
  TasksScreen,
  TimeclockScreen,
  type NavLabel,
} from "./product";

type Mod = { id: string; name: string; active: NavLabel; desc: string; screen: ReactNode; alt: string };

// Çizelge burada yok: kahraman onu tam boy gösteriyor; gezgin geri kalan modülleri tanıtır.
const ALL_MODULES: Mod[] = [
  { id: "gorevler", name: "Görevler", active: "Görevler", desc: OPERATIONS_ONLY ? "İşleri kişiye ya da pozisyona ata, panoda ilerlemesini izle." : "İşleri kişiye ya da pozisyona ata, panoda ilerlemesini izle. Tamamlanan göreve fotoğraf eklenir.", screen: <TasksScreen />, alt: "görev panosu" },
  { id: "kontrol", name: "Kontrol listeleri", active: "Kontrol Listeleri", desc: "Açılış ve kapanış listelerini kâğıttan çıkar. Kim hangi maddeyi ne zaman yaptı, kayıtlı.", screen: <ChecklistScreen />, alt: "açılış kontrol listesi" },
  { id: "puantaj", name: "Puantaj", active: "Puantaj", desc: "Giriş ve çıkışlar zaman damgalı kaydolur. Geç giriş hemen görünür.", screen: <TimeclockScreen />, alt: "puantaj tablosu" },
  { id: "havuz", name: "Vardiya havuzu", active: "Çizelge", desc: "Gelemeyen vardiyasını havuza bırakır, uygun biri alır, sen onaylarsın. Grupta yazışma yok.", screen: <PoolScreen />, alt: "vardiya havuzu" },
  { id: "bordro", name: "Bordro", active: "Bordro", desc: "Fazla mesai İş Kanunu'na göre hesaplanır. Ay sonunda her personelin tutarı hazır.", screen: <PayrollScreen />, alt: "bordro tablosu" },
  { id: "defter", name: "Vardiya defteri", active: "Vardiya Defteri", desc: "Biten ürün, bozuk cihaz, akşamki teslimat sonraki vardiyanın karşısına çıkar. Nottan görev açılır, hallolana kadar listede kalır.", screen: <NotesScreen />, alt: "vardiya defteri" },
  { id: "nabiz", name: "Nabız ve takdir", active: "Nabız ve Takdir", desc: "Çıkıştan sonra telefonda tek soru: vardiyan nasıl geçti? Zor geçen günün yanında planı görür, emeği geçene teşekkür edersin.", screen: <PulseScreen />, alt: "haftanın nabzı" },
  { id: "duyuru", name: "Duyurular", active: "Duyurular", desc: "Tek mesajla tüm ekibe ya da tek role ulaş; herkese bildirim düşer.", screen: <AnnouncementsScreen />, alt: "duyurular" },
];

// Bordro sekmesi pilot modunda yoktur.
const MODULES = OPERATIONS_ONLY ? ALL_MODULES.filter((m) => m.id !== "bordro") : ALL_MODULES;

export default function ModuleExplorer() {
  const [idx, setIdx] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const cur = MODULES[idx];

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    let next = idx;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (idx + 1) % MODULES.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (idx - 1 + MODULES.length) % MODULES.length;
    else if (e.key === "Home") next = 0;
    else next = MODULES.length - 1;
    setIdx(next);
    refs.current[next]?.focus();
  }

  return (
    <Section id="moduller">
      <SectionHeading
        title="Her iş kendi yerinde"
        lead="Çizelgenin yanında, kâğıda, gruba ve hafızaya dağılmış diğer işler de tek panelde. Ekranlara göz at."
      />
      <div className="mt-12 grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8">
        <div
          role="tablist"
          aria-label="Modüller"
          aria-orientation="vertical"
          onKeyDown={onKey}
          className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
        >
          {MODULES.map((m, i) => {
            const on = i === idx;
            return (
              <button
                key={m.id}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`mod-tab-${m.id}`}
                aria-selected={on}
                aria-controls="mod-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => setIdx(i)}
                className={clsx(
                  "shrink-0 rounded-xl px-4 py-2.5 text-left text-[0.9375rem] font-semibold tracking-[-0.01em] transition-colors lg:py-3",
                  on ? "bg-foam text-espresso ring-1 ring-inset ring-line" : "text-muted hover:bg-foam/60 hover:text-espresso",
                )}
              >
                <span className="whitespace-nowrap">{m.name}</span>
                {on && <span className="mt-1 hidden text-sm font-normal leading-snug text-muted lg:block">{m.desc}</span>}
              </button>
            );
          })}
        </div>

        <div id="mod-panel" role="tabpanel" aria-labelledby={`mod-tab-${cur.id}`} tabIndex={0} className="min-w-0">
          <p className="mb-4 max-w-[62ch] text-base text-muted lg:hidden">{cur.desc}</p>
          <div className="rounded-3xl bg-foam p-3 sm:p-6">
            <div key={cur.id} className="anim-swap">
              <PanelFrame active={cur.active} label={`Shiftle panel: ${cur.alt}`}>
                {cur.screen}
              </PanelFrame>
            </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
