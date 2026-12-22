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
| `App__BaseUrl` | evet | Panelin adresi (e-postalardaki linkler) |
| `FileStorage__PublicBaseUrl` | evet | API'nin adresi (fotoğraf yükleme) |
| `FileStorage__LocalBasePath` | önerilir | Kalıcı diskteki klasör (aşağıya bak) |
| `Push__PublicKey`, `Push__PrivateKey`, `Push__Subject` | önerilir | Telefon bildirimi anahtarları. Verilmezse her yeni sunucuda abonelikler geçersiz kalır. `Subject`: `mailto:` ile başlayan adres |
| `Email__Host`, `Email__Port`, `Email__User`, `Email__Pass`, `Email__FromAddress` | önerilir | Verilmezse davet ve şifre e-postaları **gönderilmez**, linkleri günlüğe yazılır |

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

## 4. Sağlık kontrolü

`GET /health`: API ayakta ve veritabanına ulaşıyorsa `200 Healthy`, ulaşamıyorsa `503 Unhealthy`.

## 5. Bilinen sınırlar

- **Fotoğraflar sunucunun diskinde.** Kalıcı disk bağlanmazsa her yayında silinirler ve birden çok
  API sunucusu aynı fotoğrafları göremez. Bulut depolama (R2/S3) hesabı gerekir; bağlantı noktası
  hazır (`IFileStorage`), sağlayıcısı yazılmadı.
- Panel ve API **HTTPS** arkasında olmalı: telefon bildirimi, ana ekrana ekleme ve kamera ister.
- .NET çalışma zamanının en güncel 10.0 yaması kurulmalı.

## 6. Karar bekleyenler (yayından önce)

- KVKK sayfasındaki şirket unvanı ve adresi boş; metin avukat onayı bekliyor.
- KVKK sayfasında `[BARINDIRMA KONUMU]` boş. Barındırma seçilince doldurulmalı; veri konumu iddiası
  siteden kaldırıldı, istenirse o zaman doğrusuyla geri eklenebilir.

## 7. Her yıl

Sonbaharda gelecek yılın Ramazan ve Kurban bayramı tarihlerini
`src/Shift.Application/Common/Services/Overtime/HolidayCalendar.cs` dosyasına ekleyin. Unutulursa
Ekim'den itibaren `Gelecek_Yilin_Dini_Bayramlari_Girilmis` testi düşer.
