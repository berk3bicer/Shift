import type { Metadata } from "next";
import CtaBand from "@/components/CtaBand";
import LegalPage, { Fill, type LegalSection } from "@/components/LegalPage";

// KVKK m.10 aydınlatma metni. Dayanak: Aydınlatma Tebliği (RG 10.3.2018/30356) ve Kurul'un 2026/347 sayılı
// ilke kararı: metin kısa ve sade olur, onay istenmez, açık rıza ayrı başlıkta ve ayrı beyanla alınır,
// yapılmayan aktarım yazılmaz. Uygulama yeni bir veri tutmaya başlarsa metin ve sürüm (lib/legal.ts) değişir.

export const metadata: Metadata = {
  title: "KVKK Aydınlatma Metni — Shiftle",
  description: "Shiftle hangi kişisel verini, neden ve ne kadar süre tutuyor; kimlerle paylaşıyor; haklarını nasıl kullanırsın.",
};

const SECTIONS: LegalSection[] = [
  {
    id: "sorumlu",
    title: "Verinden kim sorumlu?",
    body: (
      <>
        <p>
          <strong>Hesabın ve bu site için:</strong> veri sorumlusu, Shiftle&rsquo;yi geliştiren ve işleten{" "}
          <Fill of="name" label="Ad Soyad" /> (<Fill of="place" label="ilçe, il" />). Ulaşmak için:{" "}
          <Fill of="email" label="e-posta" />, <Fill of="phone" label="telefon" />.
        </p>
        <p>
          <strong>Çalıştığın yerin tuttuğu kayıtlar için:</strong> vardiya, giriş çıkış, ücret ve izin gibi iş
          kayıtlarında veri sorumlusu çalıştığın işletmedir. Biz bu kayıtları işletmenin adına ve onun talimatıyla
          saklarız. Bunların neden tutulduğunu sana işletmen anlatır.
        </p>
      </>
    ),
  },
  {
    id: "veriler",
    title: "Hangi veriyi, neden işliyoruz?",
    body: (
      <>
        <h3>Hesap bilgileri</h3>
        <p>
          Ad soyad, e-posta, işletme adı ve türü, yazdıysan telefon numarası. Şifrenin kendisini değil, geri
          çevrilemeyen özetini saklarız.
        </p>
        <ul>
          <li>Amaç: hesabını açmak, hizmeti sunmak, davet, doğrulama ve şifre e-postalarını göndermek, kurulumda yardım etmek.</li>
          <li>Hukuki sebep: sözleşmenin kurulması ve ifası (KVKK m.5/2-c).</li>
        </ul>

        <h3>Deneme ve abonelik bilgileri</h3>
        <p>Deneme ve kullanım süresinin bitişi, süre uzatmaları, seninle yaptığımız görüşmelere dair notlar.</p>
        <ul>
          <li>Amaç: kullanım süresini takip etmek ve bitmeden haber vermek.</li>
          <li>Hukuki sebep: sözleşmenin ifası (KVKK m.5/2-c).</li>
        </ul>

        <h3>Güvenlik kayıtları</h3>
        <p>IP adresi, oturum kayıtları, bu metni okuduğunu belirttiğin tarih ve metnin sürümü.</p>
        <ul>
          <li>Amaç: hesabını yetkisiz girişe karşı korumak ve seni bilgilendirdiğimizi gösterebilmek.</li>
          <li>Hukuki sebep: meşru menfaatimiz (KVKK m.5/2-f).</li>
        </ul>

        <h3>Bize yazdıkların</h3>
        <p>
          Panelden gönderdiğin öneri ve sorunlar, e-postayla ilettiğin istekler. Sitedeki formdan fiyat istediysen adın,
          e-postan, yazdıysan telefonun, işletmenin adı ve alanı, kişi ve şube sayın, seçtiklerin ve notun.
        </p>
        <ul>
          <li>Amaç: sana cevap vermek, sorunu çözmek ve istediğin fiyatı söylemek.</li>
          <li>Hukuki sebep: meşru menfaatimiz (KVKK m.5/2-f).</li>
        </ul>
      </>
    ),
  },
  {
    id: "isletme",
    title: "İşletmen adına sakladıklarımız",
    body: (
      <>
        <p>İşletmen hangi bölümleri kullanıyorsa, seninle ilgili şu kayıtlar tutulabilir:</p>
        <ul>
          <li>pozisyon, saat ücreti, vardiya, giriş çıkış saatleri, mesai ve bahşiş payı,</li>
          <li>izin talepleri ve türü (hastalık izni dahil), müsait olmadığın saatler ve yazdığın açıklamalar,</li>
          <li>işe giriş tarihin, yıllık izin bakiyen, avans, kesinti ve ek ödeme kayıtların,</li>
          <li>görevler, kontrol listeleri ve bunlara eklenen fotoğraflar, vardiya notları,</li>
          <li>eğitim onayları, istenen belgelerin tamam olup olmadığı ve son tarihi,</li>
          <li>
            işletmenin yüklediği ya da senin gönderdiğin belge dosyaları (sözleşme, SGK bildirgesi gibi; içinde kimlik
            numaran olabilir),
          </li>
          <li>işe giriş ve çıkış listesi, ayrıldığın gün ve bordro için personel numaran (müşavir dosyası saklanmaz),</li>
          <li>vardiya sonunda istersen verdiğin cevap ve yorum, yöneticinin teşekkürü.</li>
        </ul>
        <p>Belge dosyaları şifreli saklanır; onları işletmenin yetkilileri ve sen görürsün.</p>
        <p>
          İzin açıklamasına hastalığının ne olduğunu yazmana gerek yok. Shiftle konumunu takip etmez, parmak izi ya da
          yüz verisi almaz.
        </p>
      </>
    ),
  },
  {
    id: "toplama",
    title: "Nasıl topluyoruz?",
    body: (
      <p>
        Tamamen otomatik yolla, elektronik ortamda: senin ya da işletmenin panele yazdıklarından ve uygulamayı
        kullanırken oluşan kayıtlardan. Davet edildiysen adını ve e-postanı işletmen girmiştir.
      </p>
    ),
  },
  {
    id: "paylasim",
    title: "Kiminle paylaşıyoruz?",
    body: (
      <>
        <ul>
          <li><strong>İşletmendeki yetkililer:</strong> iş kayıtlarını rollerine göre görür.</li>
          <li><strong>Sunucu firması:</strong> verilerin Türkiye&rsquo;de saklanması için.</li>
          <li><strong>E-posta gönderim firması:</strong> davet, doğrulama, şifre ve hatırlatma e-postalarının Türkiye&rsquo;den iletilmesi için.</li>
          <li><strong>Yetkili kurumlar:</strong> kanunen vermek zorunda olduğumuz bilgi istenirse.</li>
        </ul>
        <p>
          Verini satmayız, reklam için kimseye vermeyiz. Telefon bildirimini açarsan bildirimler yurt dışındaki bir
          servisten geçer; bunun için ayrıca iznini isteriz, ayrıntısı en alttaki açık rıza metnindedir.
        </p>
      </>
    ),
  },
  {
    id: "sure",
    title: "Ne kadar saklıyoruz?",
    body: (
      <p>
        Hesabın açık olduğu sürece. Kapatılmasını istediğinde hesabına bağlı verileri en geç 30 gün içinde sileriz;
        kanunun saklamamızı istediği bir kayıt varsa yalnız onu, süresi dolana kadar tutarız. Yedeklerdeki kopyalar
        yedeğin süresi dolunca silinir. İş kayıtlarının ne kadar tutulacağına işletmen karar verir. Hesap açmadan fiyat istediysen
        yazdıklarını en geç 6 ay içinde sileriz.
      </p>
    ),
  },
  {
    id: "cerez",
    title: "Çerezler",
    body: (
      <p>
        Yalnız panelin çalışması için gereken çerezleri kullanırız: oturumunu açık tutan, seçtiğin şubeyi ve kapattığın
        soruyu hatırlayan çerezler. Reklam ya da ziyaretçi takip çerezi yoktur.
      </p>
    ),
  },
  {
    id: "haklar",
    title: "Hakların ve başvuru",
    body: (
      <>
        <p>
          KVKK&rsquo;nın 11. maddesindeki haklarını kullanabilirsin: tutulan verini öğrenmek, yanlışsa düzelttirmek ve
          sildirmek bunların başlıcalarıdır.
        </p>
        <p>
          Hesabında kayıtlı e-postadan <Fill of="email" label="e-posta" /> adresine yaz. En geç 30 gün içinde ücretsiz
          cevap veririz. İş kayıtların için önce işletmene başvur; bize yazarsan isteğini işletmene iletiriz. Cevabı
          yetersiz bulursan Kişisel Verileri Koruma Kurulu&rsquo;na şikâyette bulunabilirsin.
        </p>
      </>
    ),
  },
  {
    id: "bildirim-rizasi",
    title: "Açık rıza metni: telefon bildirimi",
    body: (
      <>
        <p>
          Bu metin yukarıdakinden ayrıdır ve yalnız panelde <strong>telefon bildirimini açarsan</strong> geçerlidir.
          Açmak zorunda değilsin; açmazsan bildirimleri yine uygulamanın içinde görürsün.
        </p>
        <p>
          Açtığında cihazının bildirim adresi ve bildirimler, tarayıcının ya da telefonunun üreticisine ait bildirim
          servisinden (Google, Apple, Mozilla veya Microsoft) geçer. Bu servislerin sunucuları yurt dışındadır ve o
          ülkelerde verinin korunması ile hak arama yolları Türkiye&rsquo;deki kadar güçlü olmayabilir. Bildirimin
          içeriği şifreli gider, servis onu okuyamaz.
        </p>
        <p>
          &ldquo;Aç&rdquo; düğmesine basarak bu aktarıma açık rıza verirsin. Aynı yerden &ldquo;Kapat&rdquo; diyerek
          istediğin an geri alabilirsin; o cihazın bildirim adresi silinir.
        </p>
      </>
    ),
  },
];

export default function KvkkPage() {
  return (
    <main>
      <LegalPage
        title="KVKK Aydınlatma Metni"
        lead="Hangi verini, neden ve ne kadar süre tuttuğumuzu anlatır. Bilgilendirme metnidir, senden onay istemez."
        sections={SECTIONS}
      />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
