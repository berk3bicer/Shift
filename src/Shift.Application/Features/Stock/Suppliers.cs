using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Domain.Entities;

namespace Shift.Application.Features.Stock;

// Id null = yeni tedarikçi.
public record SaveSupplierCommand(Guid? Id, Guid BranchId, string Name, string? Phone, string? Email, int DeliveryDays, string? Note) : IRequest<Guid>;
public record DeleteSupplierCommand(Guid Id) : IRequest;

public class SaveSupplierValidator : AbstractValidator<SaveSupplierCommand>
{
    public SaveSupplierValidator()
    {
        RuleFor(x => x.Name).Must(n => StockRules.Clean(n)?.Length is >= 2 and <= 80).WithMessage("Firma adı 2 ile 80 karakter arasında olmalı.");
        RuleFor(x => x.Phone).Must(PhoneNumbers.IsValid).WithMessage(PhoneNumbers.Error);
        RuleFor(x => x.Email).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.Email)).WithMessage("E-posta adresi geçersiz.");
        RuleFor(x => x.Email).MaximumLength(200).WithMessage("E-posta adresi çok uzun.");
        RuleFor(x => x.DeliveryDays).InclusiveBetween(0, 127).WithMessage("Teslimat günleri geçersiz.");
        RuleFor(x => x.Note).MaximumLength(300).WithMessage("Not en çok 300 karakter olabilir.");
    }
}

public class SupplierHandlers : IRequestHandler<SaveSupplierCommand, Guid>, IRequestHandler<DeleteSupplierCommand>
{
    private readonly IShiftDbContext _db;

    public SupplierHandlers(IShiftDbContext db) => _db = db;

    public async Task<Guid> Handle(SaveSupplierCommand r, CancellationToken ct)
    {
        await StockRules.BranchExistsAsync(_db, r.BranchId, ct);
        var name = StockRules.Clean(r.Name)!;
        var key = SearchText.Fold(name);
        var others = await _db.Suppliers.Where(s => s.BranchId == r.BranchId && s.IsActive && s.Id != r.Id).Select(s => s.Name).ToListAsync(ct);
        if (others.Any(o => SearchText.Fold(o) == key)) throw new InvalidOperationException($"\"{name}\" zaten listede.");

        Supplier supplier;
        if (r.Id is { } id)
        {
            supplier = await _db.Suppliers.FirstOrDefaultAsync(s => s.Id == id && s.BranchId == r.BranchId && s.IsActive, ct)
                ?? throw new KeyNotFoundException("Tedarikçi bulunamadı.");
            supplier.UpdatedAt = DateTime.UtcNow;
        }
        else _db.Suppliers.Add(supplier = new Supplier { BranchId = r.BranchId });

        (supplier.Name, supplier.Phone, supplier.Email) = (name, PhoneNumbers.Clean(r.Phone), StockRules.Clean(r.Email));
        (supplier.DeliveryDays, supplier.Note) = (r.DeliveryDays, string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim());
        await _db.SaveChangesAsync(ct);
        return supplier.Id;
    }

    // Hiç siparişi yoksa satır tamamen silinir. Varsa geçmiş siparişler firmanın adını gösterir, yalnız ad kalır;
    // iletişim bilgisi ve not artık gerekmediği için silinir. Ürünleri tedarikçisiz kalır.
    public async Task Handle(DeleteSupplierCommand r, CancellationToken ct)
    {
        if (await _db.Suppliers.FirstOrDefaultAsync(s => s.Id == r.Id && s.IsActive, ct) is not { } supplier) return;
        if (await _db.StockOrders.AnyAsync(o => o.SupplierId == r.Id && o.ClosedAt == null, ct))
            throw new InvalidOperationException("Bu tedarikçide açık sipariş var. Önce siparişi kapat.");
        foreach (var item in await _db.StockItems.Where(i => i.SupplierId == r.Id).ToListAsync(ct)) item.SupplierId = null;
        if (await _db.StockOrders.AnyAsync(o => o.SupplierId == r.Id, ct))
        {
            (supplier.IsActive, supplier.Phone, supplier.Email, supplier.Note) = (false, null, null, null);
            supplier.UpdatedAt = DateTime.UtcNow;
        }
        else _db.Suppliers.Remove(supplier);
        await _db.SaveChangesAsync(ct);
    }
}
