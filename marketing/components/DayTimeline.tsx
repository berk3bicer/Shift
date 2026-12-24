import { ArrowRightLeft, Camera, Check } from "lucide-react";
import type { ReactNode } from "react";
import DayProgress from "@/components/DayProgress";
import { Section, SectionHeading } from "@/components/ui";

// "Bir kafe günü": kahramanın hemen altındaki anlatı. Saatler gerçek bir sıra olduğu için
// yapı taşıdır. Sağdaki küçük ürün parçaları panel diliyle (beyaz çip, 3px pozisyon şeridi,
// Inter, shadow-chip) bu dosyada yerel; components/product/ kullanılmaz.

const STEPS: { time: string; title: string; text: string; chip: ReactNode }[] = [
  {
    time: "07:30",
    title: "Açılış listesi tamam",
    text: "Espresso makinesi, vitrin, kasa: her madde işaretlendi, yönetici sabah gelmeden görür.",
    chip: <ChecklistChip />,
  },
  {
    time: "08:00",
    title: "Elif giriş yaptı",
    text: "Telefonundan giriş yaptı, zaman damgasıyla kaydedildi. Puantajı elle yazan yok.",
    chip: (
      <Chip color="var(--color-pos-barista)">
        <span className="text-[13px] font-medium text-espresso">Elif Şahin</span>
        <span className="mt-0.5 block text-xs tabular-nums text-muted">08:00–16:00</span>
        <span className="block text-xs text-muted">Barista, telefondan giriş</span>
      </Chip>
    ),
  },
  {
    time: "11:00",
    title: "Görev tamamlandı",
    text: "Kanıt fotoğrafı yüklendi; kim, ne zaman yaptı kayıtlı.",
    chip: (
      <Chip color="var(--color-pos-kasiyer)">
        <span className="text-[13px] font-medium text-espresso">Vitrin buzdolabı ısı kontrolü</span>
        <span className="mt-1.5 flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 font-medium text-ok">
            <Check size={12} strokeWidth={2.5} /> Tamamlandı
          </span>
          <span className="inline-flex items-center gap-1 text-muted">
            <Camera size={12} /> 1 fotoğraf
          </span>
        </span>
      </Chip>
    ),
  },
  {
    time: "15:30",
    title: "Vardiya devri notu",
    text: "Akşam ekibi, sabah ekibinin bıraktığı notla başlıyor.",
    chip: (
      <Chip color="var(--color-pos-komi)">
        <span className="text-xs text-muted">Vardiya notu</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-espresso">
          Badem sütü bitti, 18:00&apos;de 8 kişilik rezervasyon var.
        </span>
      </Chip>
    ),
  },
  {
    time: "16:00",
    title: "Vardiya havuzu",
    text: "Mert cumartesi vardiyasını bıraktı, Selin aldı. Grupta \u201Ckim bakar?\u201D yazışması yok.",
    chip: (
      <Chip color="var(--color-pos-barista)">
        <span className="flex items-center gap-2 text-[13px] font-medium text-espresso">
          Mert
          <ArrowRightLeft size={13} className="text-muted" aria-label="devretti" />
          Selin
        </span>
        <span className="mt-0.5 block text-xs text-muted">Cumartesi vardiyası</span>
      </Chip>
    ),
  },
  {
    time: "Ay sonu",
    title: "Bordro hazır",
    text: "Fazla mesai, gece çalışması ve toplamlar otomatik hesaplandı; hesap makinesi yok.",
    chip: (
      <Chip color="var(--color-pos-mudur)">
        <span className="block text-[13px] font-medium text-espresso">Aralık 2026 mesai özeti</span>
        <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-ok-soft px-2 py-0.5 text-xs font-medium text-ok">
          <Check size={12} strokeWidth={2.5} /> Hazır
        </span>
      </Chip>
    ),
  },
];

export default function DayTimeline() {
  return (
    <Section id="gun">
      <SectionHeading
        title="Bir kafe günü, baştan sona"
        lead="Shiftle'nin gün içinde nerede devreye girdiğine bak."
      />
      <DayProgress>
        {STEPS.map((s, i) => (
          <li
            key={s.time}
            className="grid grid-cols-[1.5rem_1fr] gap-x-4 sm:grid-cols-[9rem_2rem_1fr] sm:gap-x-6"
          >
            {/* zaman çizgisi: ilk/son satırda yarım */}
            <div className="relative col-start-1 row-span-2 row-start-1 sm:col-start-2 sm:row-span-1">
              <span
                aria-hidden="true"
                className={
                  "absolute left-1/2 w-px -translate-x-1/2 bg-line-strong " +
                  (i === 0 ? "top-3 " : "top-0 ") +
                  (i === STEPS.length - 1 ? "h-3" : "bottom-0")
                }
              />
              {/* kaydırma dolgusu (DayProgress --f): aynı konum, crema, yukarıdan aşağı ölçeklenir */}
              <span
                aria-hidden="true"
                className={
                  "day-fill absolute left-1/2 w-px -translate-x-1/2 bg-crema " +
                  (i === 0 ? "top-3 " : "top-0 ") +
                  (i === STEPS.length - 1 ? "h-3" : "bottom-0")
                }
              />
              <span
                aria-hidden="true"
                className="day-dot absolute left-1/2 top-[0.55rem] size-2.5 -translate-x-1/2 rounded-full bg-espresso ring-4 ring-milk"
              />
            </div>

            <p className="col-start-2 row-start-1 whitespace-nowrap font-display text-2xl font-bold tabular-nums tracking-[-0.02em] text-espresso sm:col-start-1 sm:text-right sm:text-[2rem] sm:leading-[1.15]">
              {s.time}
            </p>

            <div className="col-start-2 row-start-2 pb-12 pt-1 sm:col-start-3 sm:row-start-1 sm:pt-0 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-x-12 lg:pb-14">
              <div>
                <h3 className="font-display text-h3 text-espresso">{s.title}</h3>
                <p className="mt-1.5 max-w-[52ch] text-base text-muted">{s.text}</p>
              </div>
              <div className="mt-4 max-w-sm lg:mt-1 lg:max-w-none">{s.chip}</div>
            </div>
          </li>
        ))}
      </DayProgress>
    </Section>
  );
}

/** Panel çipi: beyaz, ince çizgi, solda 3px pozisyon şeridi. */
function Chip({ color, children }: { color: string; children: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-lg border border-line bg-milk py-2.5 pl-4 pr-3 shadow-chip">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px]" style={{ backgroundColor: color }} />
      {children}
    </div>
  );
}

function ChecklistChip() {
  return (
    <Chip color="var(--color-pos-kasiyer)">
      <span className="flex items-center justify-between text-[13px] font-medium text-espresso">
        Açılış listesi
        <span className="tabular-nums text-ok">6/6</span>
      </span>
      <span aria-hidden="true" className="mt-2 flex gap-1">
        {Array.from({ length: 6 }, (_, k) => (
          <span key={k} className="h-1.5 flex-1 rounded-full bg-pos-kasiyer" />
        ))}
      </span>
    </Chip>
  );
}
