using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Shift.Application.Common.Interfaces;
using Shift.Application.Features.Subscription;
using Shift.Infrastructure.Authentication;
using Shift.Infrastructure.MultiTenancy;
using Shift.Infrastructure.Email;
using Shift.Infrastructure.Persistence;
using Shift.Infrastructure.Storage;


namespace Shift.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");

        // Web push: yeni Notification kaydı kalıcılaşınca cihazlara push gönderilir.
        services.AddSingleton<Shift.Infrastructure.Push.VapidKeys>();
        services.AddSingleton<IVapidKeys>(sp => sp.GetRequiredService<Shift.Infrastructure.Push.VapidKeys>());
        services.AddSingleton<Shift.Infrastructure.Push.PushQueue>();
        services.AddSingleton<Shift.Infrastructure.Push.PushDispatcher>();
        services.AddScoped<Shift.Infrastructure.Push.PushNotificationInterceptor>();

        // PostgreSQL varsayılan 100 bağlantı kabul eder. Uygulama hepsini tutarsa yeni istek hata alır,
        // yedek de alınamaz; bu sayıya gelince istekler hata yerine boşalan bağlantıyı bekler.
        var database = new Npgsql.NpgsqlConnectionStringBuilder(connectionString);
        database.MaxPoolSize = Math.Min(database.MaxPoolSize, 60);

        services.AddDbContext<ShiftDbContext>((sp, options) =>
            options.UseNpgsql(database.ConnectionString)
                .AddInterceptors(sp.GetRequiredService<Shift.Infrastructure.Push.PushNotificationInterceptor>()));

        services.AddScoped<IShiftDbContext>(sp => sp.GetRequiredService<ShiftDbContext>());
        services.AddScoped<ITenantLock, TenantLock>();
        services.AddScoped<TenantEraser>();

        services.AddScoped<IJwtTokenGenerator, JwtTokenGenerator>();

        // TenantProvider'ı hem interface hem somut tip olarak kaydet.
        // Scoped: her HTTP isteği için bir tane (istek boyunca aynı tenant).
        services.AddScoped<TenantProvider>();
        services.AddScoped<ITenantProvider>(sp => sp.GetRequiredService<TenantProvider>());

        // CurrentUserProvider: aynı desen. Login olan kullanıcının UserId'sini
        // token'dan okur. Somut tip de kayıtlı (test'te SetUserId için).
        services.AddScoped<CurrentUserProvider>();
        services.AddScoped<ICurrentUserProvider>(sp => sp.GetRequiredService<CurrentUserProvider>());

        services.AddHttpContextAccessor();

        // Dosya depolama: ayarları bağla + sağlayıcıyı seç. Şimdilik yerel mock;
        // R2 credential gelince Provider="R2" + R2FileStorage takılır (aynı IFileStorage).
        var fsSection = configuration.GetSection(FileStorageOptions.SectionName);
        services.Configure<FileStorageOptions>(opt =>
        {
            opt.Provider = fsSection["Provider"] ?? opt.Provider;
            opt.LocalBasePath = fsSection["LocalBasePath"] ?? opt.LocalBasePath;
            opt.PublicBaseUrl = fsSection["PublicBaseUrl"] ?? opt.PublicBaseUrl;
            opt.SigningSecret = fsSection["SigningSecret"] ?? opt.SigningSecret;
            if (int.TryParse(fsSection["UrlExpiryMinutes"], out var m)) opt.UrlExpiryMinutes = m;
            if (int.TryParse(fsSection["MinFreeGb"], out var gb)) opt.MinFreeGb = gb;
        });
        services.AddScoped<LocalFileStorage>();
        services.AddScoped<IFileStorage>(sp => sp.GetRequiredService<LocalFileStorage>());
        services.AddScoped<Shift.Infrastructure.Background.PhotoCleanup>();

        // Belge dosyaları: ayrı klasör, diskte şifreli.
        services.Configure<DocumentStorageOptions>(opt =>
        {
            opt.BasePath = configuration["Documents:BasePath"] is { Length: > 0 } path ? path : opt.BasePath;
            opt.Key = configuration["Documents:Key"] ?? opt.Key;
            if (int.TryParse(fsSection["MinFreeGb"], out var gb)) opt.MinFreeGb = gb;
        });
        services.AddScoped<EncryptedDocumentStore>();
        services.AddScoped<IDocumentStore>(sp => sp.GetRequiredService<EncryptedDocumentStore>());
        services.AddScoped<Shift.Infrastructure.Background.DocumentCleanup>();
        services.AddScoped<Shift.Infrastructure.Background.PriceRequestCleanup>();
        services.AddScoped<Shift.Infrastructure.Background.CardNoteCleanup>();

        // Dönen giriş-çıkış QR kodu (imzalı, 10 sn).
        services.AddScoped<IClockQrService, Shift.Infrastructure.Authentication.ClockQrService>();

        // E-posta: SMTP ayarı varsa gerçek gönderim (MailKit), yoksa dev fallback —
        // e-postayı (davet/reset linkiyle) loga basar, akış SMTP'siz test edilir.
        var emailSection = configuration.GetSection(EmailOptions.SectionName);
        var emailOptions = new EmailOptions
        {
            Host = emailSection["Host"] ?? string.Empty,
            User = emailSection["User"] ?? string.Empty,
            Pass = emailSection["Pass"] ?? string.Empty,
            FromAddress = emailSection["FromAddress"] ?? string.Empty,
            FromName = emailSection["FromName"] ?? "Shiftle",
        };
        if (int.TryParse(emailSection["Port"], out var port)) emailOptions.Port = port;
        services.AddSingleton(emailOptions);
        if (emailOptions.IsConfigured)
            services.AddScoped<IEmailSender, SmtpEmailSender>();
        else
            services.AddScoped<IEmailSender, ConsoleEmailSender>();
        services.AddScoped<Shift.Infrastructure.Background.SubscriptionReminders>();

        // "Abonelik" sayfasında gösterilen ödeme ve iletişim bilgisi. Boş alan gösterilmez.
        string? Billing(string key) => configuration[$"Billing:{key}"] is { Length: > 0 } v ? v : null;
        services.AddSingleton(new BillingInfo(
            Billing("AccountName"), Billing("Iban"), Billing("ContactEmail"), Billing("ContactPhone")));

        return services;
    }
}