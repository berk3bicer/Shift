using Shift.Domain.Common;

namespace Shift.Domain.Entities;

// Vardiyadan vardiyaya OPERASYONEL NOT (spec Modül 2.3 — [MVP] "Shift Notes" kısmı).
// "Sabah ekibi akşam ekibine" tarzı handoff akışı: bir şubenin bir gününe ait, serbest
// metinli, üst üste birikebilen notlar (feed). Sabah biri bırakır, akşam biri okur+ekler.
//
// NEDEN ayrı entity (Shift.Notes ile karıştırma):
//   - Shift.Notes      → BELİRLİ bir vardiya KAYDINA iliştirilmiş tekil alan.
//   - ShiftNote (bu)   → BAĞIMSIZ, şube+gün bazlı handoff AKIŞI (vardiya kaydına bağlı değil).
// İkisi farklı kavram; isim benzerliği var ama ilişki yok.
//
// Başlığı (devir, arıza, biten ürün, müşteri, olay) vardır; arıza ve biten ürün "halloldu" denene
// kadar açık kalır. Nottan görev açılabilir, okuyanlar ShiftNoteRead'de tutulur.
public class ShiftNote : BaseEntity, ITenantEntity
{
    public Guid TenantId { get; set; }

    // Notun ait olduğu şube. Şube silinse not geçmişi uçmasın → Restrict.
    public Guid BranchId { get; set; }
    public Branch Branch { get; set; } = null!;

    // Notun ait olduğu OPERASYONEL gün — yazıldığı an (CreatedAt) değil. Gece yarısını
    // aşan bir vardiyada 02:00'de yazılan not önceki güne ait olabilir; o yüzden ayrı alan.
    public DateOnly NoteDate { get; set; }

    // Serbest metin ("badem sütü bitti, sabah sipariş ver"; "14:00 rezervasyon var").
    public string Content { get; set; } = null!;

    public NoteCategory Category { get; set; }

    // Arızada cihaz, biten üründe ürün adı; aynı cihazın geçmişi bununla bulunur.
    public string? Subject { get; set; }

    // Çalışan ya da müşteri hakkında kişisel bilgi herkesin gördüğü deftere yazılmasın diye.
    public bool ManagersOnly { get; set; }

    public DateTime? ResolvedAt { get; set; }
    public Guid? ResolvedByUserId { get; set; }
    public User? ResolvedByUser { get; set; }

    // Nottan açılan görev. Görev silinirse not durur ve yeniden görev açılabilir.
    public Guid? TaskId { get; set; }
    public TaskItem? Task { get; set; }

    // Notu kim bıraktı (token'dan, client'tan değil). Personel silinse not durur → SetNull.
    // Ne zaman bıraktığı = BaseEntity.CreatedAt.
    public Guid? CreatedByUserId { get; set; }
    public User? CreatedByUser { get; set; }
}

public enum NoteCategory
{
    Handover = 0,    // Devir
    Equipment = 1,   // Arıza
    Supply = 2,      // Biten ürün
    Customer = 3,    // Müşteri
    Incident = 4     // Olay
}
