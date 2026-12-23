# Canlıya çıkış listesi

Barındırma seçilmedi; bu liste hangi sağlayıcı olursa olsun geçerlidir.

## 1. API ortam değişkenleri

Zorunlu olanlar eksikse ya da depodaki geliştirme değerleri kullanılırsa API **açılmaz**
(`src/Shift.API/ProductionConfigGuard.cs`). Üç sır birbirinden farklı olmalı; üretmek için:

```bash
openssl rand -base64 48
```

| Değişken | Zorunlu | Açıklama |
|---|---|---|
| `ASPNETCORE_ENVIRONMENT` | evet | `Production` |
| `ConnectionStrings__DefaultConnection` | evet | PostgreSQL bağlantısı |
| `Jwt__Key` | evet | Oturum imzası. Değişirse herkesin oturumu kapanır |
| `FileStorage__SigningSecret` | evet | Fotoğraf bağlantılarının imzası |
| `Bff__SharedSecret` | evet | Paneldeki `BFF_SHARED_SECRET` ile **aynı** değer |
| `App__BaseUrl` | evet | Panelin adresi (e-postalardaki linkler ve telefon bildirimine dokununca açılan sayfa) |
| `FileStorage__PublicBaseUrl` | evet | API'nin adresi (fotoğraf yükleme) |
| `FileStorage__LocalBasePath` | önerilir | Kalıcı diskteki klasör (aşağıya bak) |
| `Push__PublicKey`, `Push__PrivateKey`, `Push__Subject` | önerilir | Telefon bildirimi anahtarları. Verilmezse her yeni sunucuda abonelikler geçersiz kalır. `Subject`: `mailto:` ile başlayan adres |
| `Email__Host`, `Email__Port`, `Email__User`, `Email__Pass`, `Email__FromAddress` | önerilir | Verilmezse davet ve şifre e-postaları **gönderilmez**, linkleri günlüğe yazılır. Yeni sahip e-postasını doğrulayamaz, ekibini davet edemez |
| `Admin__Email`, `Admin__PasswordHash` | önerilir | Yönetim ekranının (`/yonetim`) girişi. Verilmezse ekran kapalı kalır, süre ve ödeme işlenemez |
| `Billing__AccountName`, `Billing__Iban` | önerilir | Sahibin **Abonelik** sayfasında görünen havale bilgisi |
| `Billing__ContactEmail`, `Billing__ContactPhone` | önerilir | Aynı sayfadaki iletişim bilgisi. En az biri olmalı |

`Admin__PasswordHash` şifrenin kendisi değil, özetidir. Şifreyi soran şu komut üretir (en az 12
karakter); çıktıda `$` olduğu için ortam dosyasında **tek tırnak** içinde yazın:

```bash
dotnet run --project src/Shift.API -- yonetim-sifresi
```

Şifre değişince açık yönetim oturumları kapanır.

## 2. Panel ve site ortam değişkenleri

| Uygulama | Değişken | Açıklama |
|---|---|---|
| web | `API_BASE_URL` | API'nin adresi |
| web | `BFF_SHARED_SECRET` | API'deki `Bff__SharedSecret` ile aynı |
| web | `NEXT_PUBLIC_MARKETING_URL` | Pazarlama sitesi (KVKK linki). **Derleme sırasında** verilmeli |
| marketing | `NEXT_PUBLIC_APP_URL` | Panelin adresi. **Derleme sırasında** verilmeli |
| marketing | `NEXT_PUBLIC_SITE_URL` | Sitenin kendi adresi. **Derleme sırasında** verilmeli |

## 3. Veritabanı

API açılırken şemayı güncellemez. Her yayından önce, canlı bağlantıyla:

```bash
dotnet ef database update -p src/Shift.Infrastructure -s src/Shift.API --connection "$CANLI_BAGLANTI"
```

Önce yedek alın. `HolidayPremiumAndOneOpenClock` geçişi, bir kişinin iki açık giriş kaydı varsa
durur; önce fazla kayıtları Puantaj'dan düzeltin.

`TrialSubscriptionAndEmailVerification` geçişi, var olan işletmelere geçişin çalıştığı günden
başlayan 30 günlük deneme verir ve şifresi olan hesapları doğrulanmış sayar.

`SessionFamilyAndUniqueEmail` geçişi e-postayı bütün işletmelerde tekil yapar. Aynı adres iki kayıtta varsa geçiş
durur; önce `select "Email", count(*) from "Users" group by 1 having count(*) > 1;` boş dönmeli.

## 4. Sağlık kontrolü

`GET /health`: API ayakta ve veritabanına ulaşıyorsa `200 Healthy`, ulaşamıyorsa `503 Unhealthy`.

## 5. Deneme ve abonelik nasıl işler

- Kayıt olan işletme 30 gün her şeyi kullanır; kart istenmez. Bitişe 7 ve 1 gün kala sahibe e-posta gider.
- Ödenmeyen denemede ve ek süresi (7 gün) biten abonelikte panel **salt okunur** olur: kayıtlar görülür
  ve indirilir, değişiklik yapılamaz. İçerideki personel çıkışını yapabilir. Hiçbir kayıt silinmez.
- `/yonetim` dört bölümdür: Genel bakış, Denemeler, İşletmeler, Mesajlar. **Denemeler** kimin süresinin ne zaman bittiğini sütunlarla gösterir (bu hafta, 8–14 gün, sonrası, süresi biten).
- Genel bakıştaki **İlgi isteyenler** listesi kimi aramanız gerektiğini gösterir. Görüşme notu yazınca işletme listeden iner; "Tekrar ara" günü verirseniz o gün geri gelir.
- İşletme sahiplerinin panelde **Bize yaz** sayfasından gönderdiği mesajlar **Mesajlar** bölümüne düşer. E-posta bildirimi yoktur, ekranı açıp bakmanız gerekir.
- Ücretsiz süreyi uzatmak için **Denemeler** bölümündeki kartta **30 gün ver** düğmesine basın ya da işletmeyi açıp **Süre ve ödeme** bölümünde **30 gün ücretsiz ver** düğmesine basın.
  Kalan sürenin üstüne eklenir; süre bitmişse bugünden başlar.
- Ödeme elle alınır: havale gelince `/yonetim` ekranında işletmeyi açıp **Süre ve ödeme** bölümünde **Ödeme al** ile işleyin.
- Fiyatlar iki yerde yazılı, birlikte değişmeli: `SubscriptionRules.cs` (`Pricing`) ve
  `marketing/lib/content.ts` (`PRICING`).

## 6. Bilinen sınırlar

- **Fotoğraflar sunucunun diskinde.** Kalıcı disk bağlanmazsa her yayında silinirler ve birden çok
  API sunucusu aynı fotoğrafları göremez. Bulut depolama (R2/S3) hesabı gerekir; bağlantı noktası
  hazır (`IFileStorage`), sağlayıcısı yazılmadı.
- Panel ve API **HTTPS** arkasında olmalı: telefon bildirimi, ana ekrana ekleme ve kamera ister.
  Panel ve site canlıda tarayıcıya bir yıl boyunca yalnız HTTPS kullanmasını söyler (HSTS); sertifika kesintisiz yenilenmeli.
- Fotoğraf en çok 15 MB. Öndeki sunucunun (nginx, Caddy) gövde sınırı da en az 16 MB olmalı; nginx'te varsayılan 1 MB'tır.
- Ana ekrana ekleme iPhone simülatöründe denendi; gerçek iPhone'da ve Android telefonda denenmedi. Yayın adresi belli olunca
  ilk iş: iki telefonda kur, simgeden aç, uçak modunda tekrar aç.
- Telefon bildirimi bilgisayardaki Chrome'da gerçek gönderimle denendi; gerçek telefonda denenmedi (iPhone simülatöründe
  Apple'ın bildirim hizmeti çalışmıyor). Yayın adresinde iki telefonda denenecekler: zilden "Aç"; uygulama kapalıyken
  iki görev ver (ikisi de görünmeli); dokun (doğru sayfa); uygulama öndeyken bir görev ver, sonra kapat ve bir tane daha
  ver (ikincisi de gelmeli, gelmezse iPhone aboneliği iptal etmiştir).
- Uygulamanın içinden QR okutma Chrome'a verilen kamera görüntüsüyle denendi, gerçek telefon kamerasıyla denenmedi.
  Yayın adresinde iki telefonda: simgeden aç, Giriş / Çıkış → "QR okut", izin ver, şubedeki ekranı okut.
- `web/public/sw.js` değişince baştaki `CACHE` adı artırılmalı, yoksa telefonlar eski kayıtları kullanır.
- .NET çalışma zamanının en güncel 10.0 yaması kurulmalı.

## 7. Karar bekleyenler (yayından önce)

- KVKK sayfasındaki şirket unvanı ve adresi boş; metin avukat onayı bekliyor.
- KVKK metni ya da onay cümlesi değişince sürüm üç yerde artırılır: `KvkkText.cs`, `web/lib/kvkk.ts`,
  `marketing/app/kvkk/page.tsx`; `web/tests/rules.test.ts` dosyasına yeni sürümün satırı eklenir. Unutulursa
  panelin `kvkk:` testleri düşer. Onaylar `ConsentRecords` tablosunda (kim, ne zaman, sürüm, IP) durur.
  Metin değişince eski kullanıcılardan yeniden onay isteyen ekran **yoktur**; metin ilk müşteriden önce kesinleşmeli.
- Onay kutusu "okudum" ile "kabul ediyorum"u tek cümlede birleştiriyor. Ayrılması gerekip gerekmediği avukata sorulmalı.
- KVKK sayfasında `[BARINDIRMA KONUMU]` boş. Barındırma seçilince doldurulmalı; veri konumu iddiası
  siteden kaldırıldı, istenirse o zaman doğrusuyla geri eklenebilir.

## 8. Her yıl

Sonbaharda gelecek yılın Ramazan ve Kurban bayramı tarihlerini
`src/Shift.Application/Common/Services/Overtime/HolidayCalendar.cs` dosyasına ekleyin. Unutulursa
Ekim'den itibaren `Gelecek_Yilin_Dini_Bayramlari_Girilmis` testi düşer.
