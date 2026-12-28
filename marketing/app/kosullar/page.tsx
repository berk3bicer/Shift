import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { Fill, type LegalSection } from "@/components/LegalPage";

// İşletme sahibinin kayıtta kabul ettiği sözleşme. "Verilerin işlenmesi" bölümü KVKK m.12/2 için veri işleyen
// sözleşmesidir (Kişisel Veri Güvenliği Rehberi: yazılı olsun, yalnız talimatla işlensin). Değişirse sürüm artar.

export const metadata: Metadata = {
  title: "Kullanım Koşulları — Shiftle",
  description: "Shiftle'yi kullanan işletme ile aramızdaki koşullar: ücretsiz deneme, sorumluluklar ve ekip verilerinin işlenmesi.",
};

const SECTIONS: LegalSection[] = [
  {
    id: "taraflar",
    title: "Kimler arasında?",
    body: (
      <p>
        Bu koşullar, kaydı yapan işletme ile Shiftle&rsquo;yi işleten <Fill of="name" label="Ad Soyad" /> (
        <Fill of="place" label="ilçe, il" />, <Fill of="email" label="e-posta" />) arasındadır. Kaydı yapan kişi,
        işletme adına bu koşulları kabul etmeye yetkili olduğunu beyan eder.
      </p>
    ),
  },
  {
    id: "deneme",
    title: "Ücretsiz deneme",
    body: (
      <ul>
        <li>30 gün ücretsizdir, kart bilgisi istenmez.</li>
        <li>Süre bitince kendiliğinden ücret doğmaz. Hesap silinmez; kayıtlarını görmeye devam edersin, yeni kayıt ekleyemezsin.</li>
        <li>Ücretli kullanım ancak ikimiz ayrıca anlaşırsak başlar.</li>
      </ul>
    ),
  },
  {
    id: "sorumluluk",
    title: "İşletmenin sorumluluğu",
    body: (
      <ul>
        <li>Ekibe doğru kişileri doğru rolle eklemek, ayrılanın hesabını kapatmak ve şifreleri korumak.</li>
        <li>Girilen saat, ücret ve izin bilgilerinin doğru olması.</li>
        <li>
          Mesai ve bordro hesaplarını ödeme yapmadan önce kontrol etmek. Shiftle hesap yardımı verir; resmî bordronun ve
          mali müşavirin yerine geçmez.
        </li>
        <li>Çizelgenin ve çalışma sürelerinin İş Kanunu&rsquo;na uygun olması. Uyarılarımız bilgi içindir.</li>
      </ul>
    ),
  },
  {
    id: "veri-isleme",
    title: "Ekip verilerinin işlenmesi",
    body: (
      <>
        <p>
          Ekibinin iş kayıtlarında KVKK&rsquo;ya göre <strong>veri sorumlusu işletmen, veri işleyen biziz</strong>.
        </p>
        <h3>Biz</h3>
        <ul>
          <li>Verileri yalnız hizmeti sunmak için ve işletmenin talimatıyla işleriz. Paneli kullanman ve ayarların bu talimattır.</li>
          <li>
            İşlenen veriler: ekibin kimlik ve iletişim bilgileri, vardiya, giriş çıkış, ücret, avans, kesinti, mesai, izin, müsaitlik,
            görev, not, fotoğraf, eğitim, belge takibi, yüklenen belge dosyaları, işe giriş ve çıkış listesi ve bahşiş kayıtları.
          </li>
          <li>Verileri gizli tutarız; bu yükümlülük sözleşme bittikten sonra da sürer.</li>
          <li>
            Şifreli bağlantı, şifrelerin özetlenerek saklanması, rol bazlı yetki ve her işletmenin yalnız kendi verisini
            görmesi ve belge dosyalarının şifreli saklanması gibi güvenlik önlemlerini uygularız.
          </li>
          <li>Verileri Türkiye&rsquo;de tutan bir sunucu firması ve bir e-posta gönderim firmasıyla çalışırız.</li>
          <li>Bir veri ihlali öğrenirsek işletmene gecikmeden haber veririz.</li>
          <li>Çalışanların başvurularına cevap verebilmen için sana yardımcı oluruz.</li>
          <li>Hesabı kapatmak istersen verileri en geç 30 gün içinde sileriz. Önce bir kopyasını isteyebilirsin.</li>
        </ul>
        <h3>İşletme</h3>
        <ul>
          <li>Çalışanlarını, verilerinin neden tutulduğu konusunda kendisi bilgilendirir.</li>
          <li>Yalnız işin gerektirdiği veriyi girer. Not, açıklama, fotoğraf ve belge dosyalarına hastalık ayrıntısı, sağlık raporu, sabıka kaydı veya kimlik kartı kopyası koymaz.</li>
        </ul>
      </>
    ),
  },
  {
    id: "hizmet",
    title: "Hizmetin sınırları",
    body: (
      <ul>
        <li>Hizmeti kesintisiz tutmaya çalışırız, ancak bakım ya da arıza olabilir. Önemli kayıtlarını düzenli olarak dışa aktar.</li>
        <li>Ücretsiz deneme boyunca hizmet olduğu gibi sunulur. Kasıt ve ağır kusurumuz dışında dolaylı zararlardan sorumlu olmayız.</li>
        <li>Hizmeti kötüye kullanan ya da başkasının verisine erişmeye çalışan hesabı durdurabiliriz.</li>
      </ul>
    ),
  },
  {
    id: "bitis",
    title: "Bitirme ve değişiklik",
    body: (
      <>
        <p>
          İstediğin an bırakabilirsin: <Fill of="email" label="e-posta" /> adresine yazman yeterli. Hizmeti
          sonlandırırsak en az 30 gün önce haber veririz, bu sürede kayıtlarını alabilirsin.
        </p>
        <p>
          Bu koşullar değişirse yürürlüğe girmeden önce haber veririz. Türk hukuku uygulanır. Kişisel verilerin
          ayrıntısı <Link href="/kvkk">KVKK aydınlatma metnindedir</Link>.
        </p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <main>
      <LegalPage
        title="Kullanım Koşulları"
        lead="Shiftle'yi işletmende kullanırken karşılıklı sorumluluklarımız. İşletme sahibi kaydolurken kabul eder."
        sections={SECTIONS}
      />
    </main>
  );
}
