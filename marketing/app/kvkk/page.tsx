import type { Metadata } from "next";
import { Info } from "lucide-react";
import { Container } from "@/components/ui";
import CtaBand from "@/components/CtaBand";

// /kvkk — KVKK m.10 aydınlatma metni (Tur 16, gap #P2 kapanışı).
//
// ⚠️ HUKUKİ SINIR: Bu metin TASLAK ŞABLONDUR, hukuki tavsiye DEĞİLDİR. Gerçek ödeyen
// müşteriden önce bir avukat/KVKK danışmanı ONAYLAMALIDIR. Köşeli parantezli
// placeholder'ları ([VERİ SORUMLUSU UNVANI] vb.) Berke doldurur — uydurma değer yazılmaz.
// Avukat onayından sonra aşağıdaki görünür "taslak" notu kaldırılır.
//
// İki-marka kuralı: metinde hiçbir üçüncü firma adı geçmez (barındırma dahil). Barındırma henüz
// seçilmedi: seçilince [BARINDIRMA KONUMU] doldurulur, firma adı verilmez.

// Panel, kişinin hangi sürümü onayladığını saklar. SECTIONS değişince bu tarihi, web/lib/kvkk.ts ve
// KvkkText.cs ile birlikte artır; web testleri ("kvkk:") unutulanı yakalar.
const KVKK_VERSION = "2026-12-23";
const VERSION_LABEL = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
  .format(new Date(KVKK_VERSION));

export const metadata: Metadata = {
  title: "KVKK Aydınlatma Metni — Shiftle",
  description:
    "6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında aydınlatma metni: işlenen veriler, işleme amaçları, hukuki sebepler ve ilgili kişi hakları.",
};

const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "1. Veri Sorumlusu",
    body: (
      <>
        <p>
          6698 sayılı Kişisel Verilerin Korunması Kanunu (&ldquo;KVKK&rdquo;) uyarınca kişisel
          verileriniz, veri sorumlusu sıfatıyla <strong>[VERİ SORUMLUSU UNVANI]</strong> tarafından
          aşağıda açıklanan kapsamda işlenmektedir.
        </p>
        <ul>
          <li>
            <strong>Adres:</strong> [ADRES]
          </li>
          <li>
            <strong>İletişim:</strong> [İLETİŞİM E-POSTA]
          </li>
          <li>
            <strong>VERBİS Kayıt No:</strong> [VERBİS NO — varsa]
          </li>
        </ul>
      </>
    ),
  },
  {
    title: "2. İşlenen Kişisel Veriler",
    body: (
      <ul>
        <li>
          <strong>Kimlik verileri:</strong> ad, soyad
        </li>
        <li>
          <strong>İletişim verileri:</strong> e-posta adresi, telefon numarası
        </li>
        <li>
          <strong>Çalışma verileri:</strong> vardiya planları, giriş-çıkış saatleri, mesai
          kayıtları, görev ve izin kayıtları, vardiya sonunda isteğe bağlı verilen cevap ve
          yorumlar, yönetici teşekkürleri, iş eğitimi onayları, bahşiş payı
        </li>
        <li>
          <strong>Belge takibi verileri:</strong> işletmenin istediği belgelerin teslim edilip
          edilmediği ve geçerlilik tarihi (belgenin kendisi yüklenmez)
        </li>
        <li>
          <strong>İşlem güvenliği verileri:</strong> IP adresi, oturum kayıtları, sistem giriş
          kayıtları, bu metni onayladığınız tarih ve metnin sürümü
        </li>
      </ul>
    ),
  },
  {
    title: "3. İşleme Amaçları",
    body: (
      <ul>
        <li>Hizmetin sunulması: vardiya, mesai, görev ve izin yönetimi süreçlerinin yürütülmesi</li>
        <li>Hesap ve işlem güvenliğinin sağlanması</li>
        <li>
          Yasal yükümlülüklerin yerine getirilmesi (İş Kanunu kapsamındaki çalışma süresi kayıtları
          dahil)
        </li>
        <li>Sizinle iletişim kurulması (hesap davetleri, bildirimler, destek)</li>
      </ul>
    ),
  },
  {
    title: "4. Hukuki Sebepler (KVKK m.5)",
    body: (
      <ul>
        <li>Bir sözleşmenin kurulması veya ifasıyla doğrudan ilgili olması</li>
        <li>Veri sorumlusunun hukuki yükümlülüğünü yerine getirebilmesi</li>
        <li>
          İlgili kişinin temel hak ve özgürlüklerine zarar vermemek kaydıyla veri sorumlusunun meşru
          menfaati
        </li>
        <li>Gereken hallerde açık rıza</li>
      </ul>
    ),
  },
  {
    title: "5. Saklama Süresi",
    body: (
      <p>
        Kişisel verileriniz, ilgili mevzuatta öngörülen süreler boyunca; mevzuatta süre
        öngörülmeyen hallerde hesabınız aktif olduğu sürece ve hesabın kapatılmasını takiben yasal
        zamanaşımı süreleri boyunca saklanır, sürenin sonunda silinir, yok edilir veya anonim hale
        getirilir.
      </p>
    ),
  },
  {
    title: "6. Veri Aktarımı",
    body: (
      <p>
        Hizmet altyapımızın barındırıldığı yer: <strong>[BARINDIRMA KONUMU]</strong>.
        Kişisel verilerin yurt dışına aktarılmasının söz konusu olduğu hallerde aktarım, KVKK m.9
        çerçevesinde ve Kanun&rsquo;un öngördüğü güvencelere uygun olarak gerçekleştirilir.
        Verileriniz üçüncü kişilere satılmaz veya pazarlama amacıyla paylaşılmaz.
      </p>
    ),
  },
  {
    title: "7. İlgili Kişi Hakları (KVKK m.11)",
    body: (
      <>
        <p>KVKK m.11 uyarınca herkes, veri sorumlusuna başvurarak kendisiyle ilgili;</p>
        <ul>
          <li>Kişisel verilerinin işlenip işlenmediğini öğrenme ve buna ilişkin bilgi talep etme</li>
          <li>İşleme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme</li>
          <li>Eksik veya yanlış işlenmiş verilerin düzeltilmesini isteme</li>
          <li>Kanunda öngörülen şartlar çerçevesinde silinmesini veya yok edilmesini isteme</li>
          <li>İşlenen verilerin münhasıran otomatik sistemlerle analiz edilmesi suretiyle aleyhine
            bir sonucun ortaya çıkmasına itiraz etme</li>
          <li>Kanuna aykırı işleme sebebiyle zarara uğraması hâlinde zararın giderilmesini talep
            etme</li>
        </ul>
        <p>
          haklarına sahiptir. Başvurularınızı <strong>[İLETİŞİM E-POSTA]</strong> adresine
          iletebilirsiniz. Başvurular en geç 30 gün içinde ücretsiz olarak sonuçlandırılır.
        </p>
      </>
    ),
  },
];

const slugOf = (i: number) => `madde-${i + 1}`;

export default function KvkkPage() {
  return (
    <main>
      <Container className="pb-24 pt-20 sm:pb-32 sm:pt-28">
        <header className="max-w-[44rem]">
          <h1 className="font-display text-h2 text-espresso sm:text-[clamp(2.25rem,4.4vw,3.5rem)]">
            KVKK Aydınlatma Metni
          </h1>
          <p className="mt-5 max-w-[62ch] text-lead text-muted">
            6698 sayılı Kişisel Verilerin Korunması Kanunu m.10 kapsamında, Shiftle platformunu
            kullanan işletme sahipleri ve çalışanlarına yönelik aydınlatma metnidir.
          </p>
          <p className="mt-3 text-base text-muted">Metnin sürümü: {VERSION_LABEL}</p>
        </header>

        {/* Avukat onayı sonrası Berke tarafından kaldırılacak görünür taslak notu. */}
        <div className="mt-10 flex max-w-[68ch] items-start gap-3 border-l-2 border-crema bg-foam py-4 pl-5 pr-5">
          <Info size={18} aria-hidden="true" className="mt-1 shrink-0 text-espresso" />
          <p className="text-base text-espresso">
            <strong className="font-semibold">Not:</strong> Bu metin taslaktır; nihai yayın öncesi
            hukuki inceleme gerekir.
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[minmax(0,68ch)_minmax(0,1fr)] lg:gap-12">
        <nav aria-label="İçindekiler" className="mt-12 lg:sticky lg:top-24 lg:order-2 lg:mt-16 lg:self-start">
          <h2 className="font-display text-h3 text-espresso">İçindekiler</h2>
          <ol className="mt-4 space-y-1.5 text-base">
            {SECTIONS.map((s, i) => (
              <li key={s.title}>
                <a href={`#${slugOf(i)}`} className="text-muted underline decoration-line-strong underline-offset-4 hover:text-espresso">
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-16 max-w-[68ch] space-y-14 lg:order-1">
          {SECTIONS.map((s, i) => (
            <section key={s.title} id={slugOf(i)} className="scroll-mt-24">
              <h2 className="font-display text-h3 text-espresso">{s.title}</h2>
              <div className="mt-4 space-y-4 text-[1.0625rem] leading-[1.75] text-espresso/90 [&_li]:mt-2 [&_strong]:font-semibold [&_strong]:text-espresso [&_ul]:list-disc [&_ul]:pl-5">
                {s.body}
              </div>
            </section>
          ))}
        </div>
        </div>
      </Container>

      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
