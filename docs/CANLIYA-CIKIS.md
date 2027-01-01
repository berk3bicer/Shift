# Canlıya çıkış listesi

Karar: tek sunucu (sunucu.com.tr, Ubuntu 24.04, 4 GB), alan adı ve posta kutusu Turhost'ta, uygulama e-postaları
SenderTR'de. Kurulumu `deploy/` altındaki iki betik yapar; 1–3. bölümler onların arkasındaki ayrıntıdır.

## 0. Yayın günü, sırayla

1. **Kod:** değişiklikler GitHub'da `main` dalında olmalı. Sunucu kodu oradan alır.
2. **Giriş anahtarı (kendi bilgisayarında, sunucuyu almadan önce):** ikinci komut açık anahtarı panoya kopyalar.
   ```bash
   ssh-keygen -t ed25519
   ```
   ```bash
   pbcopy < ~/.ssh/id_ed25519.pub
   ```
3. **Sunucu (sunucu.com.tr → Bulut Sunucu → Özelleştirilmiş):** Türkiye, 2 vCPU, 4 GB, 40 GB, Ubuntu 24.04, giriş yöntemi
   **SSH anahtarı** (panodakini yapıştır), **50 GB bulut yedekleme** işaretli. Fotoğraflar ve veritabanı aynı diskte olduğu
   için yedek ikisini de kapsar. Disk sonradan büyütülebilir, küçültülemez.
4. **DNS (Turhost paneli):** önce `shiftle.com.tr` için DNS bölgesi açılmalı. Sonra üç **A** kaydı, üçü de sunucunun
   IP adresine: `@`, `www`, `app`. Posta kutusunun ve SenderTR'nin istediği kayıtlar (MX, SPF, DKIM) da buraya
   yazılır. SPF **tek** kayıt olur; iki firmanın değeri aynı satırda birleşir.
5. **Kurulum (sunucuda):**
   ```bash
   ssh root@SUNUCU_IP
   ```
   ```bash
   curl -fsSLO https://raw.githubusercontent.com/berk3bicer/Shift/main/deploy/kurulum.sh && bash kurulum.sh
   ```
6. **SenderTR bilgileri:** `Email__Host`, `Email__User`, `Email__Pass` satırlarını doldur. Kaydet: Ctrl+O, Enter; çık: Ctrl+X.
   ```bash
   nano /etc/shiftle/api.env
   ```
7. **Yayın:** ilk seferde `/yonetim` için e-posta ve şifre sorar.
   ```bash
   bash /opt/shiftle/kod/deploy/yayinla.sh
   ```
8. **Bak:** `https://shiftle.com.tr` ve `https://app.shiftle.com.tr` kilit simgesiyle açılmalı. Kendi e-postanla kayıt ol,
   doğrulama e-postası gelmeli. Sonra 6. bölümdeki telefon denemeleri.

**Sonraki her yayın** yalnız 7. adımdır. Betik yeni sürümü yan tarafta derler, veritabanının kopyasını alır, geçer; üç
uygulamadan biri cevap vermezse önceki sürüme döner. Veritabanı değişikliği geri alınmaz: gerekirse kopyası
`/var/backups/shiftle` altındadır (14 gün durur).

**Günlük kopya:** her gece 03.30'da aynı klasöre `gunluk-YILAYGÜN.dump` yazılır. Aynı diskte durur: yanlış silmeye karşı
korur, disk bozulursa sunucu firmasının 50 GB'lık günlük yedeği gerekir. Alındı mı: `systemctl status shiftle-yedek`.
Kopyaya dönmek o andan sonraki **bütün** kayıtları siler; önce 7. bölümdeki silme notunu oku. Sonra:

```bash
systemctl stop shiftle-api
```
```bash
runuser -u postgres -- pg_restore --clean --if-exists --single-transaction -d shiftle /var/backups/shiftle/DOSYA.dump
```
```bash
systemctl start shiftle-api
```

**Güvenlik güncellemeleri** kendiliğinden kurulur (Ubuntu, .NET, PostgreSQL, Caddy); gerekirse sunucu gece 04.30'da
yeniden başlar. Node.js her yayında güncellenir. Uzun süre yayın yapılmazsa ayda bir:
`bash /opt/shiftle/kod/deploy/kurulum.sh`.

**Kim neye ulaşır:** API `shiftle` kullanıcısıyla çalışır, veritabanına ve fotoğraflara yalnız o erişir. Panelin ve sitenin
kalıcı kullanıcısı yoktur, dosya yazamaz ve internete çıkamaz. Derleme `shiftle-derle` ile yapılır. Yayındaki dosyalar
root'undur.

**Bir şey ters giderse:** `journalctl -u shiftle-api -n 100` (panel: `shiftle-web`, site: `shiftle-site`, HTTPS: `caddy`).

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
| `Push__PublicKey`, `Push__PrivateKey`, `Push__Subject` | önerilir (`yayinla.sh` üretir) | Telefon bildirimi anahtarları. Verilmezse her yeni sunucuda abonelikler geçersiz kalır. `Subject`: `mailto:` ile başlayan adres |
| `Email__Host`, `Email__Port`, `Email__User`, `Email__Pass`, `Email__FromAddress` | önerilir | Verilmezse davet ve şifre e-postaları **gönderilmez**, linkleri günlüğe yazılır. Yeni sahip e-postasını doğrulayamaz, ekibini davet edemez |
| `Admin__Email`, `Admin__PasswordHash` | önerilir | Yönetim ekranının (`/yonetim`) girişi. Verilmezse ekran kapalı kalır, süre ve ödeme işlenemez |
| `Billing__AccountName`, `Billing__Iban` | önerilir | Sahibin **Abonelik** sayfasında görünen havale bilgisi |
| `Billing__ContactEmail`, `Billing__ContactPhone` | önerilir | Aynı sayfadaki iletişim bilgisi. En az biri olmalı. Yeni bir işletme kaydolunca haber e-postası da `ContactEmail` adresine gider; boşsa gitmez |

`Admin__PasswordHash` şifrenin kendisi değil, özetidir. Şifreyi soran şu komut üretir (en az 12
karakter); çıktıda `$` olduğu için ortam dosyasında **tek tırnak** içinde yazın:

```bash
dotnet run --project src/Shift.API -- yonetim-sifresi
```

Şifre değişince açık yönetim oturumları kapanır.

**İkinci doğrulama (önerilir).** `Admin__TotpSecret` verilirse yönetim girişi şifreden sonra doğrulama
uygulamasındaki 6 haneli kodu da ister. Sunucuda, root olarak (önce anahtarı uygulamaya girin, sonra
çıkan satırı ortam dosyasına ekleyip API'yi yeniden başlatın):

```bash
dotnet /opt/shiftle/guncel/api/Shift.API.dll yonetim-kodu
```

Telefon kaybolursa satırı ortam dosyasından silip API'yi yeniden başlatmak yeter. Yönetim girişleri ve
değiştiren işlemler API günlüğüne yazılır: `journalctl -u shiftle-api | grep "Yönetim işlemi"`.

### Pilot modu

Varsayılan budur: ayar hiç verilmezse (yerelde de) kapalı bölümler görünmez; açmak için açıkça `false` yazılır. `Pilot__OperationsOnly=true` (API ortam dosyası, sonra `systemctl restart shiftle-api`) ücret, bordro, avans, bahşiş, gider, belge, Excel/Zirve, dosya ve fotoğraf yükleme, hastalık izni ve saat ücreti girişini kapatır; sahipten de. Kod silinmez, anahtar `false` olunca hepsi geri gelir. Tanıtım sitesi de aynı anahtara bağlıdır: `yayinla.sh` bayrağı `/etc/shiftle/api.env` içinden okuyup siteyi `NEXT_PUBLIC_PILOT_MODE` ile derler; bordro, avans, belge ve fotoğraf anlatımı sitede de kapanır (kapalı modül sayfaları 404 verir). Bayrağı değiştirdikten sonra `yayinla.sh` yeniden çalıştırılmalı, yalnız API'yi yeniden başlatmak siteyi değiştirmez. Push bildirimi bu anahtardan etkilenmez. Önceden kaydedilmiş fotoğraf ve belgeler diskte durur, bu anahtar onları silmez.

## 2. Panel ve site ortam değişkenleri

| Uygulama | Değişken | Açıklama |
|---|---|---|
| web | `API_BASE_URL` | API'nin adresi |
| web | `BFF_SHARED_SECRET` | API'deki `Bff__SharedSecret` ile aynı |
| web | `NEXT_PUBLIC_MARKETING_URL` | Pazarlama sitesi (KVKK linki). **Derleme sırasında** verilmeli |
| marketing | `NEXT_PUBLIC_APP_URL` | Panelin adresi. **Derleme sırasında** verilmeli |
| marketing | `NEXT_PUBLIC_SITE_URL` | Sitenin kendi adresi. **Derleme sırasında** verilmeli |

## 3. Veritabanı

Sunucuda API her açılmadan önce bekleyen geçişleri `Shift.API.dll veritabani-guncelle` uygular (`deploy/shiftle-api.service`).
Kopyayı ondan önce `yayinla.sh` alır. `HolidayPremiumAndOneOpenClock` geçişi, bir kişinin iki açık giriş kaydı varsa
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

## 7. Metinler ve silme talepleri

- KVKK metnindeki ad, iletişim ve sunucu firması `marketing/lib/legal.ts` dosyasındadır. Biri değişirse orada değiştir.
- Metin sunucunun **ve** e-posta firmasının Türkiye'de olduğunu söylüyor. Biri yurt dışından seçilirse metin değişmeli.
- Metin hesabın 30 gün içinde silineceğini söylüyor. Silme talebi gelince:
  - **İşletme:** `/yonetim` → İşletmeler → işletmeyi aç → **Süre ve ödeme** → Askıya al → adını yazıp **Kalıcı sil**. Bütün
    kayıtlar ve fotoğraflar gider. Kopya isteyen işletmeye kopyayı silmeden önce verin; dışa aktarma düğmesi yalnız
    bordroda (CSV) vardır, tam kopya veritabanından elle alınır.
  - **Ayrılan kişi:** işletme sahibi panelde Ekip → pasif kişi → **Bilgilerini sil**. Saat ve bordro satırları "Silinen kişi"
    adıyla kalır; başkalarının yazdığı not, görev ve duyurulardaki ad elle silinir.
  - Her silme `DeletionRecords` tablosuna düşer (kimlik numarası ve zaman, ad yok), en az üç yıl durmalı. Yedekten
    dönülürse yedekten sonraki silmeler **yeniden yapılmalı**: dönmeden önce bu tablonun kopyasını alın.
- Metinler ya da kutuların cümlesi değişince sürüm üç yerde artırılır: `KvkkText.cs`, `web/lib/kvkk.ts`,
  `marketing/lib/legal.ts`; `web/tests/rules.test.ts` dosyasına yeni sürümün satırı eklenir. Unutulursa panelin `kvkk:`
  testleri düşer. Kayıtlar `ConsentRecords` tablosunda (kim, ne zaman, sürüm, IP) durur. Metin değişince eski
  kullanıcılara yeni metni gösteren ekran **yoktur**.
- Aydınlatma metni için onay istenmez, yalnız okunduğu sorulur (Kurul'un 18.02.2026 tarihli 2026/347 sayılı ilke kararı).
  Kullanım koşulları ayrı kutudur. Telefon bildiriminin açık rızası bildirimi açarken alınır.

## 8. Her yıl

Sonbaharda gelecek yılın Ramazan ve Kurban bayramı tarihlerini
`src/Shift.Application/Common/Services/Overtime/HolidayCalendar.cs` dosyasına ekleyin. Unutulursa
Ekim'den itibaren `Gelecek_Yilin_Dini_Bayramlari_Girilmis` testi düşer.
