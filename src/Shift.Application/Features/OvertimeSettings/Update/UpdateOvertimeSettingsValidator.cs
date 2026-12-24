using FluentValidation;

namespace Shift.Application.Features.OvertimeSettings.Update;

public class UpdateOvertimeSettingsValidator
    : AbstractValidator<UpdateOvertimeSettingsCommand>
{
    public UpdateOvertimeSettingsValidator()
    {
        // Haftalık eşik makul aralıkta. 1-168 (haftada en fazla 168 saat var).
        // Pratikte 40-50 ama sınırı geniş tutup absürdü engelliyoruz.
        RuleFor(x => x.WeeklyOvertimeThresholdHours)
            .InclusiveBetween(1, 168)
            .WithMessage("Haftalık fazla mesai eşiği 1-168 saat arasında olmalı.");

        // Çarpanlar 1.0'dan küçük olamaz (mesai normalden ucuza gelmez).
        // Üst sınır 10 — absürt değerleri (×100) engeller.
        RuleFor(x => x.OvertimeMultiplier)
            .InclusiveBetween(1m, 10m)
            .WithMessage("Fazla mesai çarpanı 1.0-10.0 arasında olmalı.");

        RuleFor(x => x.NightMultiplier)
            .InclusiveBetween(1m, 10m)
            .WithMessage("Gece çarpanı 1.0-10.0 arasında olmalı.");

        RuleFor(x => x.WeekendMultiplier)
            .InclusiveBetween(1m, 10m)
            .WithMessage("Hafta sonu çarpanı 1.0-10.0 arasında olmalı.");

        RuleFor(x => x.HolidayMultiplier)
            .InclusiveBetween(1m, 10m)
            .WithMessage("Resmi tatil çarpanı 1.0-10.0 arasında olmalı.");

        // Tolerans 0-60 dk: 0 = tolerans yok (her dakika sayılır).
        RuleFor(x => x.LateGraceMinutes)
            .InclusiveBetween(0, 60)
            .WithMessage("Geç giriş toleransı 0-60 dakika arasında olmalı.");

        RuleFor(x => x.EarlyLeaveGraceMinutes)
            .InclusiveBetween(0, 60)
            .WithMessage("Erken çıkış toleransı 0-60 dakika arasında olmalı.");

        RuleFor(x => x.LateLeaveGraceMinutes)
            .InclusiveBetween(0, 120)
            .WithMessage("Geç çıkış payı 0-120 dakika arasında olmalı.");

        RuleFor(x => x.ClockRoundingMinutes)
            .Must(v => v is 0 or 5 or 10 or 15)
            .WithMessage("Yuvarlama 0, 5, 10 veya 15 dakika olmalı.");

        RuleFor(x => x.AutoBreakAfterHours)
            .InclusiveBetween(0m, 24m)
            .WithMessage("Mola eşiği 0-24 saat arasında olmalı (0 = kapalı).");

        RuleFor(x => x.AutoBreakMinutes)
            .InclusiveBetween(0, 180)
            .WithMessage("Mola süresi 0-180 dakika arasında olmalı.");

        // Saat alanları "HH:mm" formatında parse edilebilmeli.
        RuleFor(x => x.NightStart)
            .Must(BeValidTime)
            .WithMessage("Gece başlangıcı geçerli saat formatında olmalı (örn. 20:00).");

        RuleFor(x => x.NightEnd)
            .Must(BeValidTime)
            .WithMessage("Gece bitişi geçerli saat formatında olmalı (örn. 06:00).");
    }

    // TimeOnly.TryParse ile "20:00" gibi bir değer geçerli mi diye bakar.
    private static bool BeValidTime(string value)
        => TimeOnly.TryParse(value, out _);
}