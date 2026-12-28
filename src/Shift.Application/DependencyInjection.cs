using System.Reflection;
using Microsoft.Extensions.DependencyInjection;
using FluentValidation;

namespace Shift.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        var assembly = Assembly.GetExecutingAssembly();

        // MediatR: bu assembly'deki tüm handler'ları otomatik bulup kaydeder
        services.AddMediatR(cfg =>
        {
            cfg.RegisterServicesFromAssembly(assembly);
            // Sıra önemli: önce yetki, sonra abonelik (salt okunur mu), doğrulama, en içte işletme kilidi.
            cfg.AddOpenBehavior(typeof(Common.Behaviors.AuthorizationBehavior<,>));
            cfg.AddOpenBehavior(typeof(Common.Behaviors.SubscriptionBehavior<,>));
            cfg.AddOpenBehavior(typeof(Common.Behaviors.ValidationBehavior<,>));
            cfg.AddOpenBehavior(typeof(Common.Behaviors.DocumentCleanupBehavior<,>));
            cfg.AddOpenBehavior(typeof(Common.Behaviors.TenantLockBehavior<,>));
        });

        // FluentValidation: bu assembly'deki tüm validator'ları otomatik bulup kaydeder
        services.AddValidatorsFromAssembly(assembly);

        services.AddScoped<Common.Authorization.AccessPolicy>();
        services.AddScoped<Common.Services.DocumentTrash>();

        // Vardiya iş kuralları servisi — Create ve Update handler'ları kullanır.
        // Scoped: DbContext ile aynı yaşam döngüsü (her HTTP isteğinde bir örnek).
        services.AddScoped<Common.Interfaces.IShiftRuleChecker, Common.Services.ShiftRuleChecker>();

        // Mesai hesap motoru — anlık görüntü (Query) ve ileride OvertimeRecord kullanır.
        // Scoped: DbContext ile aynı yaşam döngüsü.
        services.AddScoped<Common.Interfaces.IOvertimeCalculator, Common.Services.Overtime.OvertimeCalculator>();

        // Davet gönderimi — CreateStaff (ilk davet) ve resend-invite paylaşır.
        services.AddScoped<Common.Interfaces.IInvitationService, Common.Services.InvitationService>();

        // E-posta doğrulama bağlantısı — kayıt ve "yeniden gönder" paylaşır.
        services.AddScoped<Common.Services.EmailVerificationService>();
        services.AddScoped<Common.Services.NewSignupNotice>();
        services.AddScoped<Common.Services.CardCodeNotice>();

        // Kurucunun yönetim ekranı (işletme oturumundan ayrı).
        services.AddScoped<Features.Admin.TenantAdminService>();

        return services;
    }
}