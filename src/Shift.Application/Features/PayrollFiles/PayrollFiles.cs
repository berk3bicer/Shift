using System.Text.Json;
using System.Text.RegularExpressions;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Shift.Application.Common.Interfaces;
using Shift.Application.Common.Services;
using Shift.Application.Common.Services.Overtime;
using Shift.Application.Common.Services.Sheets;
using Shift.Domain.Entities;

namespace Shift.Application.Features.PayrollFiles;

// Bordro programı dosyası. Yüklenen dosya yalnız bellekte işlenir: saklanmaz, loglanmaz,
// hücre içeriği hata mesajına yazılmaz. Saklanan yalnız sütun eşleştirmesidir.
public partial class PayrollFileHandlers(IShiftDbContext db, ICurrentUserProvider currentUser, IOvertimeCalculator calculator) :
    IRequestHandler<PayrollFileQuery, PayrollFileDto>, IRequestHandler<SetPayrollPeopleCommand>,
    IRequestHandler<ReadPayrollFileQuery, PayrollReadDto>, IRequestHandler<PreviewPayrollFileQuery, PayrollPreviewDto>,
    IRequestHandler<FillPayrollFileCommand, PayrollDownload>, IRequestHandler<PreviewZirveQuery, PayrollPreviewDto>,
    IRequestHandler<ZirveFileQuery, PayrollDownload>, IRequestHandler<DeletePayrollLayoutCommand>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public async Task<PayrollFileDto> Handle(PayrollFileQuery q, CancellationToken ct)
    {
        var entries = await LoadAsync(q.Month, q.BranchId, ct);
        var mappings = await db.PayrollLayouts.OrderByDescending(l => l.UpdatedAt ?? l.CreatedAt)
            .Select(l => new PayrollLayoutDto(l.Id, l.Name)).ToListAsync(ct);
        return new(PayrollMonth.Of(q.Month), Ended(q.Month), entries.Count > 0 && entries.All(e => e.Closed),
            entries.Select(e => new PayrollPersonDto(
                e.Person.UserId, e.Person.FullName, e.Position, e.Person.Code, e.Person.Days.WorkedDays, e.Person.Days.Basis, e.Person.Days.BlankDays,
                e.Issues.Select(i => i.Text).ToList(), e.Issues.Any(i => i.Kind == Uncertain),
                PayrollFields.Values(e.Person, null).Where(v => !PayrollFields.IsIdentity(v.Key)).ToDictionary(),
                e.Active, e.EndDate, e.SuggestedEndDate)).ToList(),
            mappings);
    }

    public async Task Handle(SetPayrollPeopleCommand c, CancellationToken ct)
    {
        var ids = c.Items.Select(i => i.UserId).ToList();
        var users = await db.Users.Where(u => ids.Contains(u.Id)).ToDictionaryAsync(u => u.Id, ct);
        // Bilgileri silinen kişiye numara yazılmaz; son ayının dosyası için sayım ve ayrılış günü seçilebilir.
        if (users.Count != ids.Count || c.Items.Any(i => !string.IsNullOrWhiteSpace(i.Code) && users[i.UserId].ErasedAt != null))
            throw new KeyNotFoundException("Kişi bulunamadı.");
        foreach (var item in c.Items)
        {
            var user = users[item.UserId];
            if (item.Code is not null) user.PayrollCode = item.Code.Trim() is { Length: > 0 } code ? code : null;
            if (item.Basis is { } basis) user.PayrollBasis = basis;
            if (item.EndDate is { } end) await SetEndAsync(user, end, ct);
            user.UpdatedAt = DateTime.UtcNow;
        }

        // Numara işletmede tekildir (büyük/küçük harf farkı sayılmaz).
        var set = c.Items.Where(i => !string.IsNullOrWhiteSpace(i.Code)).Select(i => users[i.UserId]).ToList();
        if (set.Count > 0)
        {
            var others = await db.Users.Where(u => !ids.Contains(u.Id) && u.PayrollCode != null)
                .Select(u => new { u.FullName, u.PayrollCode }).ToListAsync(ct);
            var all = others.Select(o => (o.FullName, o.PayrollCode)).Concat(users.Values.Select(u => (u.FullName, u.PayrollCode)))
                .Where(x => x.PayrollCode != null).ToLookup(x => x.PayrollCode!, x => x.FullName, StringComparer.OrdinalIgnoreCase);
            if (set.FirstOrDefault(u => all[u.PayrollCode!].Count() > 1) is { } twice)
                throw new InvalidOperationException($"{twice.PayrollCode} numarası birden çok kişide: {string.Join(", ", all[twice.PayrollCode!])}.");
        }
        await db.SaveChangesAsync(ct);
    }

    private async Task SetEndAsync(User user, DateOnly end, CancellationToken ct)
    {
        if (user.IsActive || user.ErasedAt is null && user.DeactivatedAt is null && user.PasswordHash.Length == 0)
            throw new InvalidOperationException("Ayrıldığı gün yalnız ekipten ayrılmış kişiye yazılır.");
        if (end > DateOnly.FromDateTime(BusinessTime.Now()))
            throw new InvalidOperationException("Ayrıldığı gün ileri bir tarih olamaz.");
        if (end < user.EmploymentStartDate)
            throw new InvalidOperationException($"{user.FullName}: ayrıldığı gün işe girişten önce olamaz.");
        var after = end.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var later = await db.TimeClocks.Where(t => t.UserId == user.Id && t.CheckInTime >= after)
            .OrderByDescending(t => t.CheckInTime).Select(t => (DateTime?)t.CheckInTime).FirstOrDefaultAsync(ct);
        if (later is { } at)
            throw new InvalidOperationException(
                $"{user.FullName}: {DateText.Days(DateOnly.FromDateTime(at), DateOnly.FromDateTime(at))} günü çalışma kaydı var, ayrıldığı gün ondan önce olamaz.");
        user.EmploymentEndDate = end;
    }

    // Dosyayla ilgili her beklenmedik hata sabit bir cümleye döner: iç hata hücre içeriği taşıyabilir
    // ve 500'ler günlüğe yazılır.
    private static T Safe<T>(Func<T> work)
    {
        try { return work(); }
        catch (Exception e) when (e is not InvalidOperationException)
        {
            throw new InvalidOperationException("Dosya okunamadı. Excel'de açıp yeniden .xlsx ya da CSV olarak kaydet.");
        }
    }

    public async Task<PayrollReadDto> Handle(ReadPayrollFileQuery q, CancellationToken ct)
    {
        var saved = (await db.PayrollLayouts.OrderByDescending(l => l.UpdatedAt ?? l.CreatedAt).ToListAsync(ct))
            .Select(l => (Layout: l, Settings: JsonSerializer.Deserialize<PayrollLayoutSettings>(l.Settings, Json)!)).ToList();
        return Safe(() =>
        {
            var doc = SheetDocument.Read(q.Content, q.FileName, q.Sheet);
            // Daha önce kaydedilen düzenlerden başlığı birebir tutan.
            foreach (var (layout, s) in saved)
            {
                var candidate = q.Sheet is null && s.Sheet is { } name && name != doc.Sheet && doc.Sheets.Contains(name)
                    ? SheetDocument.Read(q.Content, q.FileName, name) : doc;
                var table = TableDetector.Detect(candidate, q.HeaderRow ?? s.HeaderRow, q.FirstRow ?? s.FirstRow);
                if (table.HeaderKey == layout.HeaderKey)
                    return Dto(candidate, table, c => s.Columns.TryGetValue(c.Index, out var f) ? new(f, true) : null,
                        layout, s.DayCodes, s.WriteZeros, s.DecimalSeparator);
            }
            var found = TableDetector.Detect(doc, q.HeaderRow, q.FirstRow);
            return Dto(doc, found, c => c.Suggestion is null ? null : new(c.Suggestion, c.Sure), null, found.DayCodes, false, ",");
        });

        static PayrollReadDto Dto(
            SheetDocument doc, TableInfo table, Func<TableColumn, PayrollSuggestion?> suggest,
            PayrollLayout? layout, DayCodes? codes, bool zeros, string separator)
            => new(doc.Kind == SheetKind.Xlsx ? "xlsx" : "text", doc.Sheets, doc.Sheet, table.HeaderRow, table.FirstRow,
                table.Columns.Select(c => new PayrollColumnDto(c.Index, c.Letter, c.Header, c.Sample, suggest(c))).ToList(),
                layout?.Id, layout?.Name, codes, zeros, separator, table.LooksLike);
    }

    private record Prepared(SheetDocument Doc, TableInfo Table, SheetMapping Map, PayrollPreviewDto Preview, IReadOnlyList<CellWrite> Writes);

    // Önizleme ve dosya aynı yoldan çıkar.
    private async Task<Prepared> PrepareAsync(byte[] content, string fileName, PayrollFillRequest o, CancellationToken ct)
    {
        var doc = Safe(() => SheetDocument.Read(content, fileName, o.Sheet));
        var entries = await LoadAsync(o.Month, o.BranchId, ct);
        return Safe(() =>
        {
            var map = new SheetMapping(o.HeaderRow, o.FirstRow, o.Columns);
            var table = TableDetector.Detect(doc, o.HeaderRow, o.FirstRow);
            var plan = SheetFill.Plan(doc, map, entries.Select(e => e.Person).ToList(),
                new FillOptions(o.DayCodes, o.WriteZeros, o.DecimalSeparator[0]), o.Rows, o.Exclude?.ToHashSet());

            var byId = entries.ToDictionary(e => e.Person.UserId);
            var included = plan.Rows.Where(r => r.UserId is not null).Select(r => byId[r.UserId!.Value]).ToList();
            // Gün sütunu ya da eksik gün alanı yoksa çalışılmayan günler dosyada görünmez.
            var offWritten = o.Columns.Values.Any(f => f is PayrollFields.Off or PayrollFields.Missing || PayrollFields.IsDay(f));
            var (blockers, warnings) = Gate(o.Month, included, offWritten);
            if (plan.UndecidedRows > 0)
                blockers.Add(new($"{plan.UndecidedRows} satırda eski rakam var: boşalt ya da bırak.", [], "stale"));
            blockers.AddRange(plan.Blockers.Select(b => new PayrollBlocker(b, [], "mapping")));
            warnings.AddRange(plan.Warnings);
            var filledRows = plan.Rows.Where(r => r.UserId is not null).Select(r => r.Row).ToList();
            if (SheetFill.Untouched(doc, table.Columns, map, filledRows) is { } untouched) warnings.Add(untouched);

            var columns = o.Columns.OrderBy(c => c.Key).Select(c => new PayrollPreviewColumn(
                c.Key, SheetDocument.Letter(c.Key), table.Columns.ElementAtOrDefault(c.Key)?.Header ?? "", c.Value)).ToList();
            var writes = plan.Writes.ToLookup(w => w.Row);
            var rows = plan.Rows.Select(r => new PayrollPreviewRow(
                r.Row, r.Label, r.UserId, r.UserId is { } id ? byId[id].Person.FullName : null,
                r.UserId is { } named && SearchText.Fold(byId[named].Person.FullName) != SearchText.Fold(r.Label), r.Note, r.SuggestedCode,
                r.Stale, o.Rows?.GetValueOrDefault(r.Row)?.Action, r.UserId is { } who ? Summary(byId[who].Person) : null,
                columns.ToDictionary(c => c.Index, c => doc.Text(r.Row, c.Index)),
                writes[r.Row].ToDictionary(w => w.Column, w => w.Value))).ToList();
            // Henüz seçilmemiş bir satır bu kişinin olabilir: "dosyada satırı yok" denmez.
            var open = plan.Rows.Where(r => r.UserId is null && r.Note != RowMatcher.Excluded && o.Rows?.ContainsKey(r.Row) != true).ToList();
            var openNames = open.Select(r => SearchText.Fold(r.Label)).ToHashSet();
            var codeColumn = map.Column(PayrollFields.Code);
            var openCodes = open.Select(r => codeColumn is { } c ? doc.Text(r.Row, c) : "").Where(c => c.Length > 0)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);
            var missing = plan.MissingPeople.Select(id => byId[id]).Select(e => new PayrollName(
                e.Person.UserId, e.Person.FullName, e.Position, e.Person.Code, e.Person.Days.WorkedDays,
                openNames.Contains(SearchText.Fold(e.Person.FullName)) || e.Person.Code is { } code && openCodes.Contains(code))).ToList();
            var preview = new PayrollPreviewDto(columns, rows, missing, warnings, blockers,
                FileMonth.Other(doc, o.HeaderRow, fileName, o.Month) is { } other ? DateText.Month(other) : null);
            return new Prepared(doc, table, map, preview, plan.Writes);
        });
    }

    private static void EnsureDownloadable(PayrollPreviewDto preview)
    {
        if (!preview.CanDownload) throw new InvalidOperationException(string.Join(" ", preview.Blockers.Select(b => b.Text)));
    }

    public async Task<PayrollPreviewDto> Handle(PreviewPayrollFileQuery q, CancellationToken ct)
        => (await PrepareAsync(q.Content, q.FileName, q.Options, ct)).Preview;

    public async Task<PayrollDownload> Handle(FillPayrollFileCommand c, CancellationToken ct)
    {
        var o = c.Options;
        var p = await PrepareAsync(c.Content, c.FileName, o, ct);
        EnsureDownloadable(p.Preview);
        var bytes = Safe(() => SheetFill.Apply(c.Content, p.Doc, p.Writes, o.DecimalSeparator[0]));

        var layout = await db.PayrollLayouts.FirstOrDefaultAsync(l => l.HeaderKey == p.Table.HeaderKey, ct);
        if (layout is null) db.PayrollLayouts.Add(layout = new PayrollLayout { HeaderKey = p.Table.HeaderKey });
        else layout.UpdatedAt = DateTime.UtcNow;
        layout.Name = LayoutName(p.Table.LooksLike, c.FileName);
        layout.Settings = JsonSerializer.Serialize(new PayrollLayoutSettings(
            p.Doc.Sheet, o.HeaderRow, o.FirstRow, o.Columns, o.DayCodes, o.WriteZeros, o.DecimalSeparator), Json);
        await db.SaveChangesAsync(ct);

        var extension = Path.GetExtension(c.FileName);
        if (extension.Length == 0) extension = p.Doc.Kind == SheetKind.Xlsx ? ".xlsx" : ".csv";
        return new(bytes, $"{Path.GetFileNameWithoutExtension(c.FileName)}-dolu{extension}");
    }

    // Dosya adındaki uzun rakam dizileri (kimlik numarası olabilir) saklanmaz.
    private static string LayoutName(string? looksLike, string fileName)
    {
        if (looksLike is not null) return $"{looksLike} düzeni";
        var name = Regex.Replace(Path.GetFileNameWithoutExtension(fileName), @"\d{7,}", "").Trim(' ', '-', '_');
        return name.Length == 0 ? "Müşavir dosyası" : name[..Math.Min(name.Length, 100)];
    }

    // ── Zirve ──

    private async Task<(PayrollPreviewDto Preview, List<PayrollPerson> People)> ZirveAsync(
        DateOnly month, Guid? branchId, IReadOnlyList<Guid>? exclude, CancellationToken ct)
    {
        var included = (await LoadAsync(month, branchId, ct)).Where(e => exclude?.Contains(e.Person.UserId) != true).ToList();
        var people = included.Select(e => e.Person).ToList();
        var (blockers, warnings) = Gate(month, included, offWritten: false);
        if (people.Count == 0) blockers.Add(new("Dosyaya girecek kişi yok.", [], "mapping"));
        if (people.Any(p => p.Days.ExcuseDays > 0))
            warnings.Add("Mazeret izni Zirve'nin Ücretli İzin sütununa yazıldı. Ücretsizse müşavirine söyle.");
        if (people.Where(p => p.Code is null).Select(p => p.FullName).ToList() is { Count: > 0 } nameless)
            warnings.Add($"{nameless.Count} kişinin personel numarası yok: Zirve'de sıra numarasıyla ya da elle eşleştir ({string.Join(", ", nameless)}).");

        var columns = ZirveFile.Titles.Select((t, i) => new PayrollPreviewColumn(i, SheetDocument.Letter(i), t, Field(i))).ToList();
        var rows = people.Select((p, i) => new PayrollPreviewRow(
            i + 2, p.FullName, p.UserId, p.FullName, false, null, null, false, null, Summary(p), new Dictionary<int, string>(),
            ZirveFile.Values(p).Select((v, c) => (v, c)).ToDictionary(x => x.c, x => (object?)x.v))).ToList();
        return (new PayrollPreviewDto(columns, rows, [], warnings, blockers), people);

        static string Field(int column) => new[]
        {
            PayrollFields.Code, PayrollFields.Worked, PayrollFields.National, PayrollFields.Religious, PayrollFields.Rest,
            PayrollFields.Sick, PayrollFields.Excuse, PayrollFields.Annual, PayrollFields.Unpaid, PayrollFields.Absent,
            PayrollFields.OvertimeHours, PayrollFields.Name
        }[column];
    }

    public async Task<PayrollPreviewDto> Handle(PreviewZirveQuery q, CancellationToken ct)
        => (await ZirveAsync(q.Month, q.BranchId, q.Exclude, ct)).Preview;

    public async Task<PayrollDownload> Handle(ZirveFileQuery q, CancellationToken ct)
    {
        var (preview, people) = await ZirveAsync(q.Month, q.BranchId, q.Exclude, ct);
        EnsureDownloadable(preview);
        return new(ZirveFile.Build(people), $"zirve_puantaj_{PayrollMonth.Of(q.Month):yyyy-MM}.xlsx");
    }

    public async Task Handle(DeletePayrollLayoutCommand c, CancellationToken ct)
    {
        var layout = await db.PayrollLayouts.FirstOrDefaultAsync(l => l.Id == c.Id, ct)
            ?? throw new KeyNotFoundException("Kayıtlı düzen bulunamadı.");
        db.PayrollLayouts.Remove(layout);
        await db.SaveChangesAsync(ct);
    }
}
