using MediatR;

namespace Shift.Application.Features.Staff.Deactivate;

// İşten ayrılan personeli pasifleştir. Silme DEĞİL: User FK ile vardiya/puantaj/mesai
// kayıtlarına bağlı — silmek geçmişi (bordro, tamamlanmış vardiyalar) bozar.
// IsActive=false login'i keser (LoginHandler !IsActive → 401), kayıtlar korunur.
// Başlamamış vardiyaları açığa çıkar; yoksa çizelgede artık gelmeyecek birinin adı kalırdı.
public record DeactivateStaffCommand(Guid UserId) : IRequest<DeactivateStaffResult>;

public record DeactivateStaffResult(int OpenedShifts, int ReleasedTasks);
