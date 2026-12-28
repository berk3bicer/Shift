namespace Shift.Domain.Entities;

// Kaydı olmayan günlerin bordro dosyasındaki anlamı (kişiye göre).
public enum PayrollBasis
{
    Unset = 0,
    FullMonth = 1,    // aylık maaşlı: kaydı olmayan gün çalışılmış sayılır
    WorkedDays = 2    // çalıştığı gün kadar: kaydı olmayan gün eksik sayılır
}
