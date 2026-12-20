import { Clock, Download, Repeat, type LucideIcon } from "lucide-react";
import { Section, SectionHeading } from "./ui";
import { PhoneFrame, StaffTodayScreen } from "./product";

const POINTS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Download, title: "Mağaza gerekmez", body: "Tarayıcıdan açılır, ana ekrana eklenir. Ekip indirme ve güncelleme uğraşmaz." },
  { icon: Clock, title: "Giriş-çıkış telefondan", body: "Personel kendi telefonundan giriş yapar, kayıt zaman damgalı düşer." },
  { icon: Repeat, title: "Vardiya değişimi havuzdan", body: "Gelemeyen vardiyasını havuza bırakır, uygun biri alır. Sen onaylarsın." },
];

export default function StaffApp() {
  return (
    <Section id="ekip-cebinde">
      <div className="grid items-center gap-12 lg:grid-cols-[1fr_minmax(0,420px)] lg:gap-20">
        <div>
          <SectionHeading
            title="Ekip vardiyasını telefonundan görür"
            lead="Personel kendi vardiyasını, görevlerini ve izin talebini cebinden takip eder. Sana “saat kaçta?” diye sormaz."
          />
          <ul className="mt-10 max-w-[44rem] space-y-6">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-4">
                <p.icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-espresso" strokeWidth={1.75} />
                <div>
                  <p className="font-semibold text-espresso">{p.title}</p>
                  <p className="mt-0.5 max-w-[56ch] text-muted">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl bg-foam px-6 py-10 sm:px-10">
          <PhoneFrame>
            <StaffTodayScreen />
          </PhoneFrame>
        </div>
      </div>
    </Section>
  );
}
