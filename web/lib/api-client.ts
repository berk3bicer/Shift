import type { ShiftDto, NotificationDto, TradeShiftDto, CopyWeekResultDto, ShiftSwapDto } from "./types";

// Client (tarayıcı) tarafı mutation'lar — hepsi BFF proxy üzerinden (same-origin → CORS
// yok; token sunucuda eklenir). Server'daki api-server.ts'in client kardeşi.

export class ApiClientError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// Ortak hata fırlatıcı — !ok ise ProblemDetails'i çözüp ApiClientError atar.
async function ensureOk(res: Response, fallback: string): Promise<void> {
  if (res.ok) return;
  const problem = await res.json().catch(() => null);
  throw new ApiClientError(res.status, problem?.detail ?? problem?.title ?? `${fallback} (${res.status}).`);
}

// ── Kurulum Sihirbazı (Onboarding) ──
// Kayıt sonrası sahip şubesiz/pozisyonsuz düşer; wizard bunları client'tan kurar.
// DTO tuzağı: CreateBranch → {branchId}, CreatePosition → {positionId} döner
// (LIST uçları `id` döner — parse'ı buna göre ayrı tut).

export async function createBranch(payload: {
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}): Promise<{ branchId: string }> {
  const res = await fetch(`/api/proxy/api/branches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Şube oluşturulamadı");
  const data = await res.json();
  return { branchId: data.branchId };
}

export async function createPosition(payload: {
  name: string;
  colorCode: string | null;
  hourlyRate: number | null;
}): Promise<{ positionId: string }> {
  const res = await fetch(`/api/proxy/api/positions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Pozisyon oluşturulamadı");
  const data = await res.json();
  return { positionId: data.positionId };
}

// ── Ekip (Staff) — davet / yeniden-davet / pasifleştir ──
// Tümü Owner/Manager-only backend uçlarına BFF proxy üzerinden gider (token sunucuda).
// DTO tuzağı: CreateStaff → {userId} döner (createBranch→branchId gibi ama userId).
// Rol POST'ta INT gönderilir (RoleType: Manager=1, AssistantManager=2, Staff=3).

export async function createStaff(payload: {
  fullName: string;
  email: string;
  role: number;
  branchId: string;
  positionId: string | null;
}): Promise<{ userId: string }> {
  const res = await fetch(`/api/proxy/api/staff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Davet gönderilemedi");
  const data = await res.json();
  return { userId: data.userId };
}

// Eski davet linkini iptal eder, yenisini e-postalar. Backend {message} döner.
export async function resendInvite(userId: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/resend-invite`, {
    method: "POST",
  });
  await ensureOk(res, "Davet yeniden gönderilemedi");
}

// Personelin pozisyonunu değiştir (null = pozisyonsuz).
export async function changeStaffPosition(userId: string, positionId: string | null): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/position`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ positionId }),
  });
  await ensureOk(res, "Pozisyon değiştirilemedi");
}

// Pasifleştirilen personeli yeniden aç (şifresi kurulmuş olmalı).
export async function reactivateStaff(userId: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/reactivate`, { method: "PATCH" });
  await ensureOk(res, "Personel yeniden açılamadı");
}

// Pozisyonu düzenle / kullanımdan kaldır (isActive=false). Silme yok — geçmiş korunur.
export async function updatePosition(
  id: string,
  payload: { name: string; colorCode: string | null; hourlyRate: number | null; isActive: boolean },
): Promise<void> {
  const res = await fetch(`/api/proxy/api/positions/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Pozisyon kaydedilemedi");
}

// Silme DEĞİL — pasifleştirme (PATCH). Kayıt/geçmiş korunur, login kapanır. Backend
// self/son-owner/başka-tenant korumaları var → hatayı UI'a taşı.
export async function deactivateStaff(userId: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/deactivate`, {
    method: "PATCH",
  });
  await ensureOk(res, "Personel pasifleştirilemedi");
}

// E-posta doğrulama bağlantısını yeniden gönder (önceki bağlantı geçersiz olur).
export async function resendVerification(): Promise<void> {
  const res = await fetch(`/api/proxy/api/auth/resend-verification`, { method: "POST" });
  if (res.status === 429) throw new ApiClientError(429, "Çok sık denedin. 15 dakika sonra tekrar dene.");
  await ensureOk(res, "E-posta gönderilemedi");
}

// "Bize yaz": mesaj kurucunun yönetim ekranına düşer. kind: 0 sorun, 1 öneri, 2 soru.
export async function sendFeedback(kind: number, text: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, text }),
  });
  await ensureOk(res, "Mesaj gönderilemedi");
}

// ── Vardiya (Shift) ──

export async function updateShift(
  shift: ShiftDto,
  overrides: { startTime?: string; endTime?: string; userId?: string | null },
): Promise<{ warnings: string[] }> {
  const res = await fetch(`/api/proxy/api/shifts/${shift.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      positionId: shift.positionId,
      userId: "userId" in overrides ? overrides.userId : shift.userId,
      startTime: overrides.startTime ?? shift.startTime,
      endTime: overrides.endTime ?? shift.endTime,
      notes: shift.notes,
    }),
  });
  await ensureOk(res, "İşlem başarısız");
  const data = await res.json().catch(() => ({}));
  return { warnings: Array.isArray(data?.warnings) ? data.warnings : [] };
}

export async function createShift(payload: {
  branchId: string;
  positionId: string;
  userId: string | null;
  startTime: string;
  endTime: string;
  notes: string | null;
}): Promise<{ shiftId: string; warnings: string[] }> {
  const res = await fetch(`/api/proxy/api/shifts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Oluşturulamadı");
  const data = await res.json();
  return { shiftId: data.shiftId, warnings: Array.isArray(data?.warnings) ? data.warnings : [] };
}

export async function deleteShift(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/shifts/${id}`, { method: "DELETE" });
  await ensureOk(res, "Silinemedi");
}

export async function publishWeek(
  branchId: string,
  rangeStartIso: string,
  rangeEndIso: string,
): Promise<{ publishedCount: number; notifiedUserCount: number }> {
  const res = await fetch(`/api/proxy/api/shifts/publish-week`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, rangeStart: rangeStartIso, rangeEnd: rangeEndIso }),
  });
  await ensureOk(res, "Yayınlanamadı");
  const data = await res.json();
  return { publishedCount: data.publishedCount ?? 0, notifiedUserCount: data.notifiedUserCount ?? 0 };
}

// ── Kanban görev ──
// Backend MoveTaskCommand TaskItemStatus enum'unu int olarak alır (0/1/2). newStatus number.
export async function moveTask(id: string, newStatus: number): Promise<void> {
  const res = await fetch(`/api/proxy/api/tasks/${id}/move`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ newStatus }),
  });
  await ensureOk(res, "Taşınamadı");
}

export async function createTask(payload: {
  branchId: string;
  title: string;
  description: string | null;
  priority: number;
  category: number;
  assignedUserId: string | null;
  assignedPositionId: string | null;
}): Promise<{ taskId: string }> {
  const res = await fetch(`/api/proxy/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, dueDate: null }),
  });
  await ensureOk(res, "Oluşturulamadı");
  const data = await res.json();
  return { taskId: data.taskId };
}

export async function deleteTask(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/tasks/${id}`, { method: "DELETE" });
  await ensureOk(res, "Silinemedi");
}

// ── Kontrol Listeleri (Checklists) ──

export async function startChecklistRun(payload: {
  branchId: string;
  checklistId: string;
  runDate: string; // YYYY-MM-DD
}): Promise<{ runId: string }> {
  const res = await fetch(`/api/proxy/api/checklistruns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Başlatılamadı");
  const data = await res.json();
  return { runId: data.runId };
}

// Backend route: checklistruns/{runId}/items/{itemId}/check  (check-item DEĞİL).
export async function checkChecklistItem(
  runId: string,
  itemId: string,
  isChecked: boolean,
): Promise<void> {
  const res = await fetch(`/api/proxy/api/checklistruns/${runId}/items/${itemId}/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isChecked }),
  });
  await ensureOk(res, "İşaretlenemedi");
}

// Backend CreateChecklistCommand.Items = string[] (madde metinleri; sıra=indeks).
// FE eskiden [{text,orderIndex}] yolluyordu → 400 ("could not be converted to String").
export async function createChecklist(payload: {
  name: string;
  type: number;
  items: string[];
}): Promise<{ checklistId: string }> {
  const res = await fetch(`/api/proxy/api/checklists`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Şablon oluşturulamadı");
  const data = await res.json();
  return { checklistId: data.checklistId };
}

export async function updateChecklist(id: string, payload: {
  name: string;
  type: number;
  items: string[];
}): Promise<void> {
  const res = await fetch(`/api/proxy/api/checklists/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Liste güncellenemedi");
}

export async function deleteChecklist(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/checklists/${id}`, { method: "DELETE" });
  await ensureOk(res, "Liste silinemedi");
}

// ── Vardiya Defteri (Shift Notes) ──

export async function createShiftNote(payload: {
  branchId: string;
  noteDate: string;
  content: string;
}): Promise<{ noteId: string }> {
  const res = await fetch(`/api/proxy/api/shiftnotes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Not eklenemedi");
  const data = await res.json();
  return { noteId: data.noteId };
}

export async function deleteShiftNote(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/shiftnotes/${id}`, { method: "DELETE" });
  await ensureOk(res, "Not silinemedi");
}

// ── İletişim ve Duyuru (Announcements) ──

export async function createAnnouncement(payload: {
  branchId: string;
  title: string;
  body: string;
  targetRole: number | null;
}): Promise<{ announcementId: string }> {
  const res = await fetch(`/api/proxy/api/announcements`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Duyuru paylaşılamadı");
  const data = await res.json();
  return { announcementId: data.announcementId };
}

// ── Vardiya Havuzu (Shift Pool) — Give/Take (Faz 2 Tur #2 FE) ──
// UserId token'dan (IDOR); client yalnızca shiftId söyler. ShiftId'nin sahibi/pozisyonu
// backend'de doğrulanır (403/400). Dönen değer: true → yönetici onayı bekleniyor (swap Pending).

export async function giveShift(shiftId: string): Promise<boolean> {
  const res = await fetch(`/api/proxy/api/shift-pool/give`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shiftId }),
  });
  await ensureOk(res, "Vardiya havuza sunulamadı");
  return ((await res.json()) as ShiftSwapDto).status === 0;
}

export async function takeShift(shiftId: string): Promise<boolean> {
  const res = await fetch(`/api/proxy/api/shift-pool/take`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shiftId }),
  });
  await ensureOk(res, "Vardiya alınamadı");
  return ((await res.json()) as ShiftSwapDto).status === 0;
}

// Sunan kişi, kimse almadan vazgeçer.
export async function withdrawShift(shiftId: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/shift-pool/withdraw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shiftId }),
  });
  await ensureOk(res, "Vardiya geri çekilemedi");
}

// Havuz talebini yönetici onaylar / reddeder (Owner, Manager).
export async function decideShiftSwap(id: string, decision: "approve" | "reject"): Promise<void> {
  const res = await fetch(`/api/proxy/api/shift-pool/${id}/${decision}`, { method: "POST" });
  await ensureOk(res, decision === "approve" ? "Talep onaylanamadı" : "Talep reddedilemedi");
}

// Havuz onay modunu değiştir (yalnız Owner). 0=Open 1=ApprovalRequired 2=Closed.
export async function updateShiftPoolSettings(approvalMode: number): Promise<void> {
  const res = await fetch(`/api/proxy/api/shift-pool-settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approvalMode }),
  });
  await ensureOk(res, "Havuz ayarı kaydedilemedi");
}

// ── Vardiya takası (personel önerir → karşı personel kabul eder → yönetici onaylar) ──

export async function createShiftTrade(payload: {
  targetUserId: string;
  scope: 0 | 1; // 0=tek vardiya, 1=tüm hafta
  requesterShiftId?: string | null;
  targetShiftId?: string | null; // boşsa devir (karşılık beklenmez)
  weekStart?: string | null; // "yyyy-MM-dd" Pazartesi (scope=1)
  note?: string | null;
}): Promise<void> {
  const res = await fetch(`/api/proxy/api/shift-trades`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Takas önerilemedi");
}

export async function respondShiftTrade(id: string, accept: boolean): Promise<void> {
  const res = await fetch(`/api/proxy/api/shift-trades/${id}/respond`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accept }),
  });
  await ensureOk(res, "Yanıt kaydedilemedi");
}

export async function cancelShiftTrade(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/shift-trades/${id}/cancel`, { method: "POST" });
  await ensureOk(res, "Takas geri çekilemedi");
}

// Yönetici: onaylarsa vardiyalar gerçekten el değiştirir.
export async function decideShiftTrade(id: string, approve: boolean): Promise<void> {
  const res = await fetch(`/api/proxy/api/shift-trades/${id}/decide`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approve }),
  });
  await ensureOk(res, approve ? "Takas onaylanamadı" : "Takas reddedilemedi");
}

// Takas ekranı seçimleri (client'tan): meslektaşın takasa açık vardiyaları.
export async function fetchTradeShifts(userId: string): Promise<TradeShiftDto[]> {
  const res = await fetch(`/api/proxy/api/shift-trades/shifts?userId=${userId}`, { cache: "no-store" });
  await ensureOk(res, "Vardiyalar alınamadı");
  return res.json();
}

// Haftayı başka haftaya TASLAK olarak kopyala ("sonraki haftaya aktar"). Tarihler "yyyy-MM-dd" Pazartesi.
export async function copyWeek(branchId: string, sourceWeekStart: string, targetWeekStart: string): Promise<CopyWeekResultDto> {
  const res = await fetch(`/api/proxy/api/shifts/copy-week`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, sourceWeekStart, targetWeekStart }),
  });
  await ensureOk(res, "Hafta kopyalanamadı");
  return res.json();
}

export async function markNotificationAsRead(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/notifications/${id}/read`, { method: "POST" });
  await ensureOk(res, "Bildirim okundu işaretlenemedi");
}

// Zilin canlı tazelenmesi için client-side çekim (layout server prop'u yalnız ilk
// yüklemede gelir; yeni duyuru/bildirim F5'siz düşsün diye zil bunu aralıkla çağırır).
export async function fetchNotifications(): Promise<NotificationDto[]> {
  const res = await fetch(`/api/proxy/api/notifications`, { cache: "no-store" });
  await ensureOk(res, "Bildirimler alınamadı");
  return res.json();
}

// ── Müsaitlik (Availability) — route api/availabilities (çoğul) ──

export async function createAvailability(payload: {
  userId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  reason: string | null;
}): Promise<{ id: string }> {
  const res = await fetch(`/api/proxy/api/availabilities`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Eklenemedi");
  const data = await res.json();
  // Backend CreateAvailabilityResult.AvailabilityId döner (`id` DEĞİL). `data.id`
  // okumak undefined veriyordu → optimistic kart id'siz → React key uyarısı.
  return { id: data.availabilityId ?? data.id };
}

// Personel: her hafta müsait olmadığı saatleri bildirir (yönetici onayına düşer).
export async function requestAvailability(payload: {
  days: number[];
  startTime: string;
  endTime: string;
  reason: string | null;
}): Promise<void> {
  const res = await fetch(`/api/proxy/api/availabilities/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Gönderilemedi");
}

// Personel: bekleyen ya da reddedilen kendi talebini kaldırır.
export async function withdrawAvailability(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/availabilities/mine/${id}`, { method: "DELETE" });
  await ensureOk(res, "Kaldırılamadı");
}

// Yönetici: bekleyen talepleri sonuçlandırır.
export async function decideAvailabilities(ids: string[], approve: boolean): Promise<void> {
  const res = await fetch(`/api/proxy/api/availabilities/decide`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids, approve }),
  });
  await ensureOk(res, approve ? "Onaylanamadı" : "Reddedilemedi");
}

export async function deleteAvailability(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/availabilities/${id}`, { method: "DELETE" });
  await ensureOk(res, "Silinemedi");
}

// ── İzin (Time Off) ──

// Backend CreateTimeOffCommand(StartDate, EndDate, Type, Reason) — UserId YOK (token'dan).
// FE 'note' → backend 'reason'. userId gövdede gönderilmez (backend yok sayar; talep
// her zaman login olan kullanıcı içindir).
export async function createTimeOffRequest(payload: {
  userId: string;
  startDate: string;
  endDate: string;
  type: number;
  note: string | null;
}): Promise<{ id: string }> {
  const res = await fetch(`/api/proxy/api/timeoffrequests`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      startDate: payload.startDate,
      endDate: payload.endDate,
      type: payload.type,
      reason: payload.note,
    }),
  });
  await ensureOk(res, "Talep oluşturulamadı");
  const data = await res.json();
  return { id: data.timeOffRequestId ?? data.id };
}

export async function decideTimeOffRequest(
  id: string,
  decision: "Approve" | "Reject",
  note?: string,
): Promise<void> {
  // Backend DecideTimeOffBody(DecisionNote) — FE 'note' → 'decisionNote'.
  const path = decision === "Approve" ? "approve" : "reject";
  const res = await fetch(`/api/proxy/api/timeoffrequests/${id}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decisionNote: note }),
  });
  await ensureOk(res, "Karar işlenemedi");
}

// ── Giriş-Çıkış (Time Clock) ──

// Backend ClockInCommand(BranchId, Method, QrToken). ClockMethod: QR=0 (şube QR'ı okutuldu,
// token şart), PIN=1, Manual=2 (panel/uygulama düğmesi; QR zorunluysa backend reddeder).
// Giriş yapan KENDİ token'ıyla damgalanır.
export async function clockIn(branchId: string, method: number = 2): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeclocks/clock-in`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, method }),
  });
  await ensureOk(res, "Giriş yapılamadı");
}

export async function clockOut(): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeclocks/clock-out`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  await ensureOk(res, "Çıkış yapılamadı");
}

// QR okutma: açık kayıt varsa çıkış, yoksa giriş (backend karar verir).
export async function scanClock(
  branchId: string,
  token: string,
): Promise<{ action: "in" | "out"; at: string; isLate: boolean }> {
  const res = await fetch(`/api/proxy/api/timeclocks/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, token }),
  });
  await ensureOk(res, "QR okutulamadı");
  return res.json();
}

// Şubenin şu anki QR kodu (yönetici ekranı ~20 sn'de bir çağırır).
export async function fetchClockQr(branchId: string): Promise<import("./types").ClockQrDto> {
  const res = await fetch(`/api/proxy/api/timeclocks/qr?branchId=${encodeURIComponent(branchId)}`, {
    cache: "no-store",
  });
  await ensureOk(res, "QR kodu alınamadı");
  return res.json();
}

// Yönetici onayı: onaylı geç giriş / erken çıkışta bordroda kesinti olmaz.
export async function approveTimeClock(
  id: string,
  payload: { lateApproved: boolean; earlyLeaveApproved: boolean },
): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeclocks/${id}/approval`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Onay kaydedilemedi");
}

// Yönetici düzeltmesi: unutulan çıkışı gir / saati düzelt. Saatler işletme duvar saati
// ("yyyy-MM-ddTHH:mm:ss", Z'siz kabul edilir). Neden zorunlu; orijinal saatler saklanır.
export async function correctTimeClock(
  id: string,
  payload: { checkInTime: string; checkOutTime: string | null; note: string },
): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeclocks/${id}/correction`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Düzeltme kaydedilemedi");
}

// Kişinin rolü ve şubeleri (yalnız işletme sahibi).
export async function updateStaffAccess(userId: string, role: number, branchIds: string[]): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/access`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, branchIds }),
  });
  await ensureOk(res, "Rol ve şube kaydedilemedi");
}

// Kişiye özel saat ücreti (null = pozisyon ücretine dön).
export async function setStaffRate(userId: string, hourlyRate: number | null): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/rate`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hourlyRate }),
  });
  await ensureOk(res, "Ücret kaydedilemedi");
}

// Haftalık fazla mesai onayı (ayar açıksa dönem kapanışının şartı). weekStart = Pazartesi "yyyy-MM-dd".
export async function setOvertimeApproval(userId: string, weekStart: string, approved: boolean): Promise<void> {
  const res = await fetch(`/api/proxy/api/overtime/approvals`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, weekStart, approved }),
  });
  await ensureOk(res, "Onay kaydedilemedi");
}

// ── Mesai Ayarları (Overtime) ──

// Backend UpdateOvertimeSettingsCommand nightStart/nightEnd'i ZORUNLU "HH:mm" string
// bekler (validator TimeOnly.TryParse). Tolerans dakikaları + QR zorunluluğu da burada.
export async function updateOvertimeSettings(payload: {
  weeklyOvertimeThresholdHours: number;
  overtimeMultiplier: number;
  nightMultiplier: number;
  nightStart: string;
  nightEnd: string;
  weekendMultiplier: number;
  holidayMultiplier: number;
  lateGraceMinutes: number;
  earlyLeaveGraceMinutes: number;
  requireQrClock: boolean;
  clockRoundingMinutes: number;
  autoBreakAfterHours: number;
  autoBreakMinutes: number;
  requireOvertimeApproval: boolean;
  premiumOnlyAffectedHours: boolean;
}): Promise<void> {
  const res = await fetch(`/api/proxy/api/overtime-settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Ayarlar güncellenemedi");
}

// ── Bordro (Payroll / OvertimeRecord) ──

// Dönem kapat. Backend CloseOvertimePeriodCommand {UserId, From, To} bekler ve
// From/To DateOnly'dir → "yyyy-MM-dd" gönder (ISO datetime DEĞİL; datetime DateOnly'ye
// bind OLMAZ, sessizce 0001-01-01 çöp kayıt yazılırdı). Anahtarlar from/to olmalı.
export async function closePeriod(payload: {
  userId: string;
  from: string; // "2026-06-01"
  to: string;   // "2026-06-30"
}): Promise<{ recordId: string }> {
  const res = await fetch(`/api/proxy/api/overtime/close`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Dönem kapatılamadı");
  return res.json();
}

export async function unlockRecord(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/overtime/records/${id}/unlock`, { method: "POST" });
  await ensureOk(res, "Kilit açılamadı");
}

// Gerçek CSV export: backend /records/export ucundan indir (InvariantCulture, BOM,
// sadece kilitli kayıtlar — Logo/Mikro/Paraşüt import için). Client-side CSV ÜRETME;
// brüt/prim hesabı tek kaynaktan (backend snapshot) gelsin. Dosyayı blob ile indirir.
export async function exportOvertimeCsv(from: string, to: string): Promise<void> {
  const qs = new URLSearchParams({ from, to });
  const res = await fetch(`/api/proxy/api/overtime/records/export?${qs.toString()}`);
  await ensureOk(res, "CSV dışa aktarılamadı");

  const blob = await res.blob();
  // Dosya adını backend Content-Disposition'dan al (bordro_<from>_<to>.csv).
  const disp = res.headers.get("Content-Disposition") ?? "";
  const match = disp.match(/filename="?([^"]+)"?/);
  const fileName = match?.[1] ?? `bordro_${from}_${to}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ── Fotoğraf eki (presigned URL akışı) ──
// AttachmentOwnerType: Task=0, ChecklistRunItem=1.
// 1) upload-url al → 2) dosyayı (proxy üzerinden) yükle → 3) confirm ile kalıcı kaydet.
// Anlık önizleme için objectURL döner (reload'da List+downloadUrl ile gelir — Adım C).
export async function uploadPhoto(
  file: File,
  entityType: "task" | "checklist",
  entityId: string,
): Promise<string> {
  const ownerType = entityType === "task" ? 0 : 1;

  const urlRes = await fetch(`/api/proxy/api/attachments/upload-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ownerType, ownerId: entityId, contentType: file.type, fileName: file.name }),
  });
  await ensureOk(urlRes, "Yükleme adresi alınamadı");
  const { key, uploadUrl, method } = await urlRes.json();

  // Mock presigned URL backend'in kendi ucuna işaret eder (localhost:5203) → CORS'tan
  // kaçınmak için proxy üzerinden gönder (mutlak adresi /api/proxy önekine çevir).
  const proxied = uploadUrl.replace(/^https?:\/\/[^/]+/, "/api/proxy");
  const putRes = await fetch(proxied, { method: method ?? "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!putRes.ok) throw new ApiClientError(putRes.status, "Dosya yüklenemedi.");

  const confirmRes = await fetch(`/api/proxy/api/attachments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ownerType, ownerId: entityId, storageKey: key, contentType: file.type, fileName: file.name }),
  });
  await ensureOk(confirmRes, "Fotoğraf kaydedilemedi");

  return URL.createObjectURL(file);
}
