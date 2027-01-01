import type { PayrollOptions, PayrollPreviewDto, PayrollReadDto } from "./payroll-file";
import type {
  StaffDto, ListTemplateDto, PersonDocumentsDto, ChecklistInput, CoverDto, OpenCoverDto, ScheduleTemplateDto, LaborCheckSettingsDto, ScheduleIssueDto, ShiftDto, NotificationDto, TradeShiftDto, CopyWeekResultDto, ShiftSwapDto, MyPulseDto, PulseSettingsDto, SaveTrainingCardInput, FavoriteTaskDto, ScheduleDocumentDto, SkillGapDto, StaffRowResult, TipPreviewDto, ScanResultDto } from "./types";
import type { StaffRowInput } from "./staff-list";
import type { PlanItem } from "./week-plan";
import type { SubscriptionStatus } from "./types";
import type { SaveStockItemInput, SaveStockOrderInput, SaveSupplierInput, StockMovementDto, StockOrderStatus } from "./types";
import type { SectorApplyInput, SectorApplyResult, SectorPackDto } from "./types";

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

// Bu dosyadaki bütün istekler buradan geçer: bağlantı yoksa tarayıcının İngilizce hatası
// ("Failed to fetch") yerine ne yapılacağını söyleyen metin ekrana çıkar.
async function fetch(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await globalThis.fetch(input, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiClientError(0, "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.");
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

export async function updateBranch(id: string, payload: { name: string; address: string | null }): Promise<void> {
  const res = await fetch(`/api/proxy/api/branches/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Şube kaydedilemedi");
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

// ── Ekip (Staff) — ekleme / davet / pasifleştir ──
// Tümü Owner/Manager-only backend uçlarına BFF proxy üzerinden gider (token sunucuda).
// DTO tuzağı: CreateStaff → {userId} döner (createBranch→branchId gibi ama userId).
// Rol POST'ta INT gönderilir (RoleType: Manager=1, AssistantManager=2, Staff=3, Trainer=5).

export async function createStaff(payload: {
  fullName: string;
  email: string | null; // null = kişi eklenir, posta gitmez
  role: number;
  branchIds: string[];
  allBranches: boolean;
  payHidden: boolean;
  customRoleId: string | null;
  positionId: string | null;
}): Promise<{ userId: string }> {
  const res = await fetch(`/api/proxy/api/staff`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Kişi eklenemedi");
  const data = await res.json();
  return { userId: data.userId };
}

// Arama penceresi kişileri de bulsun diye (yalnız ekibi görebilen açar).
export async function fetchStaffList(): Promise<StaffDto[]> {
  const res = await fetch(`/api/proxy/api/staff`, { cache: "no-store" });
  await ensureOk(res, "Ekip alınamadı");
  return res.json();
}

// Yüz yüze katılım kodu: 15 dakika geçerli, tek kullanımlık. Yalnız hesabı açılmamış kişiye.
export async function createInviteCode(userId: string): Promise<{ url: string; expiresAt: string }> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/invite-code`, { method: "POST" });
  await ensureOk(res, "Kod oluşturulamadı");
  return res.json();
}

// Hesabı açılmamış kişinin e-postasını yazar ya da düzeltir; davet postası da gider.
export async function setStaffEmail(userId: string, email: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/email`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  await ensureOk(res, "E-posta kaydedilemedi");
}

// Kişinin güncel durumu (kod açıkken "hesabını açtı mı" diye bakılır).
export async function fetchStaffMember(userId: string): Promise<{ isActive: boolean }> {
  const res = await fetch(`/api/proxy/api/staff/${userId}`, { cache: "no-store" });
  await ensureOk(res, "Kişi okunamadı");
  return res.json();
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

// Ayrılan kişinin bilgilerini kalıcı sil (yalnız sahip). Geri alınamaz.
export async function eraseStaff(userId: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/erase`, { method: "POST" });
  await ensureOk(res, "Bilgiler silinemedi");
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
// Dönen sayılar: açığa çıkan başlamamış vardiyalar ve "Atanmamış"a dönen bitmemiş görevler.
export async function deactivateStaff(userId: string): Promise<{ openedShifts: number; releasedTasks: number }> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/deactivate`, {
    method: "PATCH",
  });
  await ensureOk(res, "Personel pasifleştirilemedi");
  return res.json();
}

// E-posta doğrulama bağlantısını yeniden gönder (önceki bağlantı geçersiz olur).
export async function resendVerification(): Promise<void> {
  const res = await fetch(`/api/proxy/api/auth/resend-verification`, { method: "POST" });
  if (res.status === 429) throw new ApiClientError(429, "Çok sık denedin. 15 dakika sonra tekrar dene.");
  await ensureOk(res, "E-posta gönderilemedi");
}

// Doğrulanmamış e-postayı düzeltir; yeni adrese doğrulama bağlantısı gider.
export async function fixMyEmail(email: string, password: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/auth/email`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (res.status === 429) throw new ApiClientError(429, "Çok sık denedin. 15 dakika sonra tekrar dene.");
  await ensureOk(res, "E-posta kaydedilemedi");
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

// ── Abonelik ──
export async function redeemCode(code: string): Promise<{ days: number; status: SubscriptionStatus }> {
  const res = await fetch(`/api/proxy/api/subscription/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  await ensureOk(res, "Kod kullanılamadı");
  return res.json();
}

// Listeden toplu ekleme (hepsi personel rolüyle; e-postası olana davet gider). Sonuçlar satırlarla aynı sırada döner.
export async function inviteStaffList(branchId: string, rows: StaffRowInput[]): Promise<StaffRowResult[]> {
  const res = await fetch(`/api/proxy/api/staff/bulk`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, rows: rows.map((r) => ({ ...r, position: r.position.trim() || null })) }),
  });
  await ensureOk(res, "Kişiler eklenemedi");
  return res.json();
}

export async function closeSetupGuide(): Promise<void> {
  await ensureOk(await fetch(`/api/proxy/api/setup/close`, { method: "POST" }), "Kart kapatılamadı");
}

// ── Hazır kurulum ── type verilmezse işletmenin kendi alanı.
export async function getSectorPack(type?: number): Promise<SectorPackDto> {
  const res = await fetch(`/api/proxy/api/setup/sector${type === undefined ? "" : `?type=${type}`}`, { cache: "no-store" });
  await ensureOk(res, "Hazır kurulum okunamadı");
  return res.json();
}

export const applySectorPack = (body: SectorApplyInput) => send<SectorApplyResult>("setup/sector", "POST", body, "Kurulum eklenemedi");

// ── Vardiya (Shift) ──

export async function updateShift(
  shift: ShiftDto,
  overrides: { startTime?: string; endTime?: string; userId?: string | null; positionId?: string },
): Promise<{ warnings: string[] }> {
  const res = await fetch(`/api/proxy/api/shifts/${shift.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      positionId: overrides.positionId ?? shift.positionId,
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

// Aynı saatleri birden çok güne yazar; kişinin o saatte vardiyası olan günler atlanır.
export const createShiftDays = (body: {
  branchId: string;
  positionId: string;
  userId: string | null;
  days: string[];
  start: string;
  end: string;
  notes: string | null;
}) => send<{ shifts: { shiftId: string; day: string }[]; skippedDays: string[]; warnings: string[] }>("shifts/days", "POST", body, "Oluşturulamadı");

export async function deleteShift(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/shifts/${id}`, { method: "DELETE" });
  await ensureOk(res, "Silinemedi");
}

export async function publishWeek(
  branchId: string,
  rangeStartIso: string,
  rangeEndIso: string,
  laborReason?: string,
): Promise<{ publishedCount: number; notifiedUserCount: number }> {
  const res = await fetch(`/api/proxy/api/shifts/publish-week`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, rangeStart: rangeStartIso, rangeEnd: rangeEndIso, laborReason: laborReason ?? null }),
  });
  await ensureOk(res, "Yayınlanamadı");
  const data = await res.json();
  return { publishedCount: data.publishedCount ?? 0, notifiedUserCount: data.notifiedUserCount ?? 0 };
}

// Kanun denetimi: her plan değişikliğinden sonra yeniden okunur.
export async function fetchScheduleIssues(branchId: string, rangeStartIso: string, rangeEndIso: string): Promise<ScheduleIssueDto[]> {
  const qs = new URLSearchParams({ branchId, rangeStart: rangeStartIso, rangeEnd: rangeEndIso });
  const res = await fetch(`/api/proxy/api/shifts/compliance?${qs}`);
  await ensureOk(res, "Kanun denetimi okunamadı");
  return res.json();
}

export async function setLaborReason(branchId: string, issue: ScheduleIssueDto, reason: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/shifts/compliance/reason`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, userId: issue.userId, rule: issue.rule, period: issue.period, reason }),
  });
  await ensureOk(res, "Gerekçe kaydedilemedi");
}

export async function updateLaborCheckSettings(payload: LaborCheckSettingsDto): Promise<void> {
  const res = await fetch(`/api/proxy/api/shifts/compliance/settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Ayar kaydedilemedi");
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

// Boş metin cevabı siler.
export async function replyTask(id: string, text: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/tasks/${id}/reply`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  await ensureOk(res, "Cevap kaydedilemedi");
}

export async function createTask(payload: {
  branchId: string;
  title: string;
  description: string | null;
  priority: number;
  category: number;
  assignedUserId: string | null;
  assignedPositionId: string | null;
  dueDate: string | null; // yyyy-mm-dd
  noteId?: string; // vardiya defterindeki nottan açıldıysa
  requiresPhoto?: boolean; // fotoğrafsız tamamlanamaz
}): Promise<{ taskId: string }> {
  const res = await fetch(`/api/proxy/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload, dueDate: payload.dueDate && `${payload.dueDate}T00:00:00Z` }),
  });
  await ensureOk(res, "Oluşturulamadı");
  const data = await res.json();
  return { taskId: data.taskId };
}

export async function deleteTask(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/tasks/${id}`, { method: "DELETE" });
  await ensureOk(res, "Silinemedi");
}

// Yalnız tamamlanmış olanlar silinir.
export async function deleteDoneTasks(branchId: string, ids: string[]): Promise<void> {
  const res = await fetch(`/api/proxy/api/tasks/delete-done`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, ids }),
  });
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
  change: { isChecked: boolean; value?: number; skip?: boolean; note?: string },
): Promise<void> {
  const res = await fetch(`/api/proxy/api/checklistruns/${runId}/items/${itemId}/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(change),
  });
  await ensureOk(res, "İşaretlenemedi");
}

// Sınır dışı ölçümden sonra ne yapıldığı.
export async function correctReading(runId: string, itemId: string, note: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/checklistruns/${runId}/items/${itemId}/correction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ note }),
  });
  await ensureOk(res, "Not kaydedilemedi");
}

/** Maddeye not; boş metin notu siler. */
export async function commentChecklistItem(runId: string, itemId: string, text: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/checklistruns/${runId}/items/${itemId}/comment`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  await ensureOk(res, "Not kaydedilemedi");
}

export async function createChecklist(payload: ChecklistInput): Promise<{ checklistId: string }> {
  const res = await fetch(`/api/proxy/api/checklists`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Liste oluşturulamadı");
  const data = await res.json();
  return { checklistId: data.checklistId };
}

export async function updateChecklist(id: string, payload: ChecklistInput): Promise<void> {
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
  noteDate: string | null; // null: süren vardiyanın günü (gece kapanışı dünün notudur)
  content: string;
  category: number;
  subject: string | null;
  managersOnly: boolean;
}): Promise<{ noteId: string; noteDate: string }> {
  const res = await fetch(`/api/proxy/api/shiftnotes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Not eklenemedi");
  return res.json();
}

export async function readShiftNotes(branchId: string, noteIds: string[]): Promise<void> {
  const res = await fetch(`/api/proxy/api/shiftnotes/read`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, noteIds }),
  });
  await ensureOk(res, "Okundu bilgisi kaydedilemedi");
}

export async function resolveShiftNote(id: string, resolved: boolean): Promise<void> {
  const res = await fetch(`/api/proxy/api/shiftnotes/${id}/resolved`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resolved }),
  });
  await ensureOk(res, "Not güncellenemedi");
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
  workday: 0 | 1 | null;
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

export async function giveShift(shiftId: string, note: string): Promise<boolean> {
  const res = await fetch(`/api/proxy/api/shift-pool/give`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shiftId, note }),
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

// Az önce eklenen taslakları geri alır; bu arada yayınlananlara dokunmaz.
export async function deleteDrafts(branchId: string, shiftIds: string[]): Promise<number> {
  const res = await fetch(`/api/proxy/api/shifts/delete-drafts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, shiftIds }),
  });
  await ensureOk(res, "Geri alınamadı");
  return (await res.json()).deleted;
}

// ── Yerine bul ──
async function coverRequest(path: string, method: string, body: unknown, fallback: string): Promise<Response> {
  const res = await fetch(`/api/proxy/api/shift-cover${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await ensureOk(res, fallback);
  return res;
}

export async function fetchCover(shiftId: string): Promise<CoverDto> {
  return (await coverRequest(`/${shiftId}`, "GET", undefined, "Liste alınamadı")).json();
}

export async function fetchOpenCovers(branchId: string): Promise<OpenCoverDto[]> {
  return (await coverRequest(`/open?branchId=${branchId}`, "GET", undefined, "Liste alınamadı")).json();
}

export async function askCover(shiftId: string, userIds: string[], note: string | null): Promise<number> {
  return (await (await coverRequest(`/${shiftId}/ask`, "POST", { userIds, note }, "Sorulamadı")).json()).asked;
}

export async function cancelCover(shiftId: string): Promise<void> {
  await coverRequest(`/${shiftId}/cancel`, "POST", undefined, "Vazgeçilemedi");
}

export async function respondCover(offerId: string, accept: boolean, arriveInMinutes: number): Promise<void> {
  await coverRequest(`/offers/${offerId}/respond`, "POST", { accept, arriveInMinutes }, "Yanıt gönderilemedi");
}

// ── Hafta şablonları ──
async function templateRequest(path: string, method: string, body: unknown, fallback: string): Promise<Response> {
  const res = await fetch(`/api/proxy/api/schedule-templates${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await ensureOk(res, fallback);
  return res;
}

export async function fetchTemplates(branchId: string): Promise<ScheduleTemplateDto[]> {
  return (await templateRequest(`?branchId=${branchId}`, "GET", undefined, "Şablonlar alınamadı")).json();
}

// templateId verilirse o şablonun içeriği bu haftayla değişir.
export async function saveTemplate(branchId: string, weekStart: string, name: string, templateId?: string): Promise<void> {
  await templateRequest("", "POST", { branchId, weekStart, name, templateId }, "Şablon kaydedilemedi");
}

export async function renameTemplate(id: string, name: string): Promise<void> {
  await templateRequest(`/${id}`, "PUT", { name }, "Ad değiştirilemedi");
}

export async function deleteTemplate(id: string): Promise<void> {
  await templateRequest(`/${id}`, "DELETE", undefined, "Şablon silinemedi");
}

// İhtiyaçtan hafta kurar: kişisiz taslaklar açılır, düzen şablon olarak da saklanır.
export async function planWeek(branchId: string, weekStart: string, name: string, items: PlanItem[]): Promise<CopyWeekResultDto> {
  return (await templateRequest("/plan", "POST", { branchId, weekStart, name, items }, "Hafta kurulamadı")).json();
}

export async function applyTemplate(id: string, weekStart: string): Promise<CopyWeekResultDto> {
  return (await templateRequest(`/${id}/apply`, "POST", { weekStart }, "Şablon uygulanamadı")).json();
}

export async function updatePublishReminder(days: number): Promise<void> {
  const res = await fetch(`/api/proxy/api/shifts/publish-reminder`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ days }),
  });
  await ensureOk(res, "Hatırlatma ayarı kaydedilemedi");
}

export async function markNotificationAsRead(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/notifications/${id}/read`, { method: "POST" });
  await ensureOk(res, "Bildirim okundu işaretlenemedi");
}

// upTo: ekranda görünen en yeni bildirimin anı; o sırada düşen yeni bildirim okunmuş sayılmaz.
export async function markAllNotificationsAsRead(upTo: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/notifications/read-all`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ upTo }),
  });
  await ensureOk(res, "Bildirimler okundu işaretlenemedi");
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

// Bekleyen talebimden vazgeçerim.
export async function withdrawTimeOffRequest(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeoffrequests/mine/${id}/withdraw`, { method: "POST" });
  await ensureOk(res, "Talep geri çekilemedi");
}

// Yönetici onaylanmış izni iptal eder; kişiye bildirim gider.
export async function cancelTimeOff(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeoffrequests/${id}/cancel`, { method: "POST" });
  await ensureOk(res, "İzin iptal edilemedi");
}

// ── Giriş-Çıkış (Time Clock) ──

// Backend ClockInCommand(BranchId, Method, QrToken, Note). ClockMethod: QR=0 (şube QR'ı okutuldu,
// token şart), Manual=2 (panel/uygulama düğmesi; QR zorunluysa backend reddeder), Request=4 (onaya
// düşer). Giriş yapan KENDİ token'ıyla damgalanır.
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

// "Kodu okutamıyorum": şu anki saatle kaydedilir, onaya düşer. branchId boşsa çıkış.
export async function requestClock(branchId: string | null, note: string | null): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeclocks/${branchId ? "clock-in" : "clock-out"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(branchId ? { branchId, method: 4, note } : { request: true, note }),
  });
  await ensureOk(res, branchId ? "Giriş yapılamadı" : "Çıkış yapılamadı");
}

// Kod okutulmadan yapılan giriş/çıkışa karar; ret için neden zorunlu.
// change: geç çıkışa verilmiş karar sonradan çevriliyor.
// deduct yalnız bu onayla birlikte geçen, çıkışla kapanmış molayı etkiler.
export async function decideClockRequest(id: string, approve: boolean, note: string | null = null, change = false, deduct?: boolean): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeclocks/${id}/request`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approve, note, change, deduct }),
  });
  await ensureOk(res, "Karar kaydedilemedi");
}

// Yönetici, hiç yazılmamış girişi ekler. Saatler işletme duvar saati, neden zorunlu.
export async function addTimeClock(payload: { userId: string; branchId: string; checkInTime: string; checkOutTime: string | null; note: string }): Promise<void> {
  const res = await fetch(`/api/proxy/api/timeclocks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  await ensureOk(res, "Kayıt eklenemedi");
}

// Kaydın değişiklik geçmişi, en yenisi başta.
export async function fetchClockHistory(id: string): Promise<import("./types").ClockChangeDto[]> {
  const res = await fetch(`/api/proxy/api/timeclocks/${id}/history`, { cache: "no-store" });
  await ensureOk(res, "Geçmiş alınamadı");
  return res.json();
}

// ── Şube ekranı ──

// Ekranın kendisi çağırır: oturum yok, kimlik cihazdaki çerez. 404 = bu cihaz ekran değil.
export async function fetchScreenCode(): Promise<import("./types").ClockScreenCodeDto> {
  const res = await fetch("/api/ekran", { cache: "no-store" });
  await ensureOk(res, "Kod alınamadı");
  return res.json();
}

export async function pairClockScreen(branchId: string, name: string): Promise<void> {
  const res = await fetch("/api/ekran", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, name }),
  });
  await ensureOk(res, "Şube ekranı kurulamadı");
}

// Bu cihazdaki ekranı kapatır. 401: yönetici önce giriş yapmalı.
export async function closeThisScreen(): Promise<void> {
  const res = await fetch("/api/ekran", { method: "DELETE" });
  await ensureOk(res, "Ekran kapatılamadı");
}

export async function removeClockScreen(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/clock-screens/${id}`, { method: "DELETE" });
  await ensureOk(res, "Ekran kaldırılamadı");
}

// QR okutma. Kodla: dışarıdaysa giriş, moladaysa dönüş, içerideyse "choose" + bilet (hiçbir şey yazılmaz).
// Seçim biletle gelir.
export async function scanClock(
  branchId: string,
  pass: { token: string } | { ticket: string; action: "out" | "break"; breakTypeId?: string },
): Promise<ScanResultDto> {
  const res = await fetch(`/api/proxy/api/timeclocks/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ branchId, ...pass }),
  });
  await ensureOk(res, "QR okutulamadı");
  return res.json();
}

// İnternet yokken telefonda bekletilen giriş ya da çıkış; onaya düşer.
export const sendOfflineClock = (body: { branchId: string; leaving: boolean; secondsAgo: number; token: string | null }) =>
  send("timeclocks/offline", "POST", body, "Gönderilemedi");

// ── Mola ──
// method: 2 düğme, 4 "Kodu okutamıyorum". QR ile mola yalnız okutmadan geçer.
export const startBreak = (method: 2 | 4, note: string | null = null, breakTypeId?: string) =>
  send("timeclocks/breaks/start", "POST", { method, note, breakTypeId }, "Molaya çıkılamadı");
export const endBreak = (method: 2 | 4, note: string | null = null) =>
  send("timeclocks/breaks/end", "POST", { method, note }, "Moladan dönüş kaydedilemedi");
export const cancelBreakRequest = () => send("timeclocks/breaks/request", "DELETE", undefined, "İstek geri alınamadı");
// deduct verilmezse molanın türündeki kural geçer.
export const decideClockBreak = (breakId: string, approve: boolean, note: string | null = null, deduct?: boolean) =>
  send(`timeclocks/breaks/${breakId}/request`, "PATCH", { approve, note, deduct }, "Karar kaydedilemedi");

// Yöneticinin elle mola düzeltmesi. Saatler işletme duvar saati, neden zorunlu.
type BreakInput = { startTime: string; endTime: string | null; note: string; breakTypeId?: string; deduct?: boolean };
export const addClockBreak = (timeClockId: string, input: BreakInput) =>
  send(`timeclocks/${timeClockId}/breaks`, "POST", input, "Mola eklenemedi");
export const updateClockBreak = (breakId: string, input: BreakInput) =>
  send(`timeclocks/breaks/${breakId}`, "PUT", input, "Mola kaydedilemedi");
export const deleteClockBreak = (breakId: string, note: string) =>
  send(`timeclocks/breaks/${breakId}`, "DELETE", { note }, "Mola silinemedi");

// "Yalnız QR" / "Düğmeler" ve mola kaydı. Mesai ayarlarından ayrı kaydedilir.
export const updateClockRule = (rule: { requireQrClock: boolean; trackBreaks: boolean }) =>
  send("timeclocks/rule", "PUT", rule, "Ayar kaydedilemedi");
// Listenin son hâli; sıra dizi sırasıdır, listede olmayan tür kaldırılır.
export const saveBreakTypes = (items: { id?: string; name: string; minutes: number; deduction: number }[]) =>
  send("timeclocks/break-types", "PUT", { items }, "Mola türleri kaydedilemedi");
export const updateDailyWork = (runsDailyWork: boolean) => send("account/daily-work", "PUT", { runsDailyWork }, "Seçim kaydedilemedi");

// Şubenin şu anki QR kodu (yönetici ekranı ~10 sn'de bir çağırır).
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
export async function updateStaffAccess(userId: string, access: { role: number; customRoleId: string | null; branchIds: string[]; allBranches: boolean; payHidden: boolean }): Promise<void> {
  const res = await fetch(`/api/proxy/api/staff/${userId}/access`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(access),
  });
  await ensureOk(res, "Rol ve şube kaydedilemedi");
}

// İşletmenin kendi rolleri (yalnız sahip). id yoksa yeni rol.
export async function saveRole(id: string | null, body: { name: string; permissions: number; underManager: boolean }): Promise<void> {
  const res = await fetch(`/api/proxy/api/roles${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  await ensureOk(res, "Rol kaydedilemedi");
}

export async function deleteRole(id: string): Promise<void> {
  const res = await fetch(`/api/proxy/api/roles/${id}`, { method: "DELETE" });
  await ensureOk(res, "Rol silinemedi");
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
// bekler (validator TimeOnly.TryParse). Tolerans dakikaları da burada; giriş-çıkış yöntemi ayrı (updateClockRule).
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
  clockRoundingMinutes: number;
  autoBreakAfterHours: number;
  autoBreakMinutes: number;
  requireOvertimeApproval: boolean;
  premiumOnlyAffectedHours: boolean;
  requireLateLeaveApproval: boolean;
  lateLeaveGraceMinutes: number;
}): Promise<void> {
  const res = await fetch(`/api/proxy/api/overtime-settings`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    // Form nesnesinde duran yöntem alanları gönderilmez (ayrı uçları var).
    body: JSON.stringify({ ...payload, requireQrClock: undefined, trackBreaks: undefined }),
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
// AttachmentOwnerType: Task=0, ChecklistRunItem=1, TrainingCard=2.
// 1) upload-url al → 2) dosyayı (proxy üzerinden) yükle → 3) confirm ile kalıcı kaydet.
// Anlık önizleme için objectURL döner (reload'da List+downloadUrl ile gelir — Adım C).
const MAX_PHOTO_BYTES = 15 * 1024 * 1024; // API ile aynı: PhotoRules.MaxBytes

// Telefon fotoğrafının içinde çekildiği yerin konumu yazar ve dosya 5-12 MB'tır. Yeniden çizilen kopya
// gider: konum silinir, mobil internette çabuk yüklenir. Tarayıcı açamazsa (Chrome'da HEIC) özgün hâli gider.
export async function cleanPhoto(file: File, max = 2000): Promise<Blob> {
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = "white"; // JPEG'de saydamlık yok
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return (await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85))) ?? file;
  } catch {
    return file;
  }
}

export async function uploadPhoto(
  original: File,
  entityType: "task" | "checklist" | "training",
  entityId: string,
): Promise<string> {
  const file = await cleanPhoto(original);
  if (file.size > MAX_PHOTO_BYTES) throw new ApiClientError(413, "Fotoğraf en çok 15 MB olabilir.");
  const ownerType = { task: 0, checklist: 1, training: 2 }[entityType];

  const urlRes = await fetch(`/api/proxy/api/attachments/upload-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ownerType, ownerId: entityId, contentType: file.type, fileName: original.name }),
  });
  await ensureOk(urlRes, "Yükleme adresi alınamadı");
  const { key, uploadUrl, method } = await urlRes.json();

  // Mock presigned URL backend'in kendi ucuna işaret eder (localhost:5203) → CORS'tan
  // kaçınmak için proxy üzerinden gönder (mutlak adresi /api/proxy önekine çevir).
  const proxied = uploadUrl.replace(/^https?:\/\/[^/]+/, "/api/proxy");
  const putRes = await fetch(proxied, { method: method ?? "PUT", headers: { "Content-Type": file.type }, body: file });
  await ensureOk(putRes, "Fotoğraf yüklenemedi");

  const confirmRes = await fetch(`/api/proxy/api/attachments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ownerType, ownerId: entityId, storageKey: key, contentType: file.type, fileName: original.name }),
  });
  await ensureOk(confirmRes, "Fotoğraf kaydedilemedi");

  return URL.createObjectURL(file);
}

// ── Vardiya nabzı ve takdir ──

const sendJson = (path: string, method: string, body: unknown) =>
  fetch(`/api/proxy/api/pulse${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Biten vardiyanın sorusu; sorulacak bir şey yoksa null. */
export async function fetchMyPulse(): Promise<MyPulseDto | null> {
  const res = await fetch(`/api/proxy/api/pulse/mine`, { cache: "no-store" });
  await ensureOk(res, "Soru yüklenemedi");
  return res.status === 204 ? null : res.json();
}

export async function savePulse(payload: { timeClockId: string; score: number; comment: string | null; ownerOnly: boolean }): Promise<void> {
  await ensureOk(await sendJson("/mine", "PUT", payload), "Cevabın kaydedilemedi");
}

export async function deletePulse(timeClockId: string): Promise<void> {
  await ensureOk(await fetch(`/api/proxy/api/pulse/mine/${timeClockId}`, { method: "DELETE" }), "Cevabın silinemedi");
}

export async function sayThanks(payload: { branchId: string; userId: string; workDate: string; message: string }): Promise<void> {
  await ensureOk(await sendJson("/thanks", "POST", payload), "Teşekkür gönderilemedi");
}

export async function updatePulseSettings(payload: PulseSettingsDto): Promise<void> {
  await ensureOk(await sendJson("/settings", "PUT", payload), "Ayar kaydedilemedi");
}

export async function updatePayVisibility(showPayToStaff: boolean): Promise<void> {
  const res = await fetch("/api/proxy/api/overtime/pay-visibility", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ showPayToStaff }),
  });
  await ensureOk(res, "Ayar kaydedilemedi");
}

// ── Eğitim kartları ve beceri tablosu ──

const sendTraining = (path: string, method: string, body?: unknown) =>
  fetch(`/api/proxy/api/training${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });

export async function saveTrainingCard(payload: SaveTrainingCardInput): Promise<string> {
  const res = await sendTraining("/cards", "PUT", payload);
  await ensureOk(res, "Kart kaydedilemedi");
  return (await res.json()).id;
}

export async function deleteTrainingCard(id: string): Promise<void> {
  await ensureOk(await sendTraining(`/cards/${id}`, "DELETE"), "Kart silinemedi");
}

export async function deleteTrainingPhoto(id: string): Promise<void> {
  await ensureOk(await sendTraining(`/photos/${id}`, "DELETE"), "Fotoğraf silinemedi");
}

export async function markTrainingReady(cardId: string, ready: boolean): Promise<void> {
  await ensureOk(await sendTraining("/ready", "POST", { cardId, ready }), "Kaydedilemedi");
}

export async function approveTraining(cardId: string, userId: string, approved: boolean): Promise<void> {
  await ensureOk(await sendTraining("/approve", "POST", { cardId, userId, approved }), "Onay kaydedilemedi");
}

export async function fetchSkillGaps(branchId: string, from: string, to: string): Promise<SkillGapDto[]> {
  const res = await fetch(`/api/proxy/api/training/gaps?${new URLSearchParams({ branchId, from, to })}`, { cache: "no-store" });
  await ensureOk(res, "Beceri bilgisi okunamadı");
  return res.json();
}

// ── Stok ve sipariş ──

async function stock(path: string, method: string, fallback: string, body?: unknown): Promise<Response> {
  const res = await fetch(`/api/proxy/api/stock${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  await ensureOk(res, fallback);
  return res;
}

export const saveStockItem = async (input: SaveStockItemInput): Promise<string> =>
  (await (await stock("/items", "PUT", "Ürün kaydedilemedi", input)).json()).id;

export const addStockItems = async (input: { branchId: string; names: string[]; group: string | null; unit: string; supplierId: string | null }): Promise<number> =>
  (await (await stock("/items/list", "POST", "Ürünler eklenemedi", input)).json()).added;

export const copyStock = async (fromBranchId: string, toBranchId: string): Promise<number> =>
  (await (await stock("/copy", "POST", "Liste alınamadı", { fromBranchId, toBranchId })).json()).added;

export async function deleteStockItem(id: string): Promise<void> {
  await stock(`/items/${id}`, "DELETE", "Ürün silinemedi");
}

export const fetchStockHistory = async (id: string): Promise<StockMovementDto[]> =>
  (await stock(`/items/${id}/history`, "GET", "Hareketler okunamadı")).json();

export async function wasteStock(itemId: string, quantity: number, note: string | null): Promise<void> {
  await stock("/waste", "POST", "Fire yazılamadı", { itemId, quantity, note });
}

export const countStock = async (branchId: string, lines: { itemId: string; quantity: number }[]): Promise<{ counted: number; changed: number; low: number }> =>
  (await stock("/count", "POST", "Sayım kaydedilemedi", { branchId, lines })).json();

export const saveSupplier = async (input: SaveSupplierInput): Promise<string> =>
  (await (await stock("/suppliers", "PUT", "Tedarikçi kaydedilemedi", input)).json()).id;

export async function deleteSupplier(id: string): Promise<void> {
  await stock(`/suppliers/${id}`, "DELETE", "Tedarikçi silinemedi");
}

export const saveStockOrder = async (input: SaveStockOrderInput): Promise<string> =>
  (await (await stock("/orders", "PUT", "Sipariş kaydedilemedi", input)).json()).id;

export async function sendStockOrder(id: string): Promise<void> {
  await stock(`/orders/${id}/send`, "POST", "Sipariş işaretlenemedi");
}

export const receiveStockOrder = async (input: { id: string; seen: number; lines: { lineId: string; quantity: number }[]; close: boolean }): Promise<{ status: StockOrderStatus; resolvedNotes: number }> =>
  (await stock("/orders/receive", "POST", "Gelen mal işlenemedi", input)).json();

export async function cancelStockOrder(id: string): Promise<void> {
  await stock(`/orders/${id}`, "DELETE", "Sipariş iptal edilemedi");
}

// ── Personel belge takibi ──

const sendDocuments = (path: string, method: string, body?: unknown) =>
  fetch(`/api/proxy/api/documents${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });

export async function saveDocumentType(payload: {
  id: string | null; name: string; positionId: string | null; hasExpiry: boolean; warnOnSchedule: boolean;
}): Promise<void> {
  await ensureOk(await sendDocuments("/types", "PUT", payload), "Belge kaydedilemedi");
}

export async function deleteDocumentType(id: string): Promise<void> {
  await ensureOk(await sendDocuments(`/types/${id}`, "DELETE"), "Belge silinemedi");
}

export async function markDocument(payload: {
  userId: string; typeId?: string | null; documentId?: string | null; received: boolean; expiresOn: string | null;
}): Promise<void> {
  await ensureOk(await sendDocuments("/mark", "POST", payload), "Kaydedilemedi");
}

export const fetchPersonDocuments = (userId: string) =>
  send<PersonDocumentsDto>(`documents/people/${userId}`, "GET", undefined, "Belgeler okunamadı");
export const decideDocumentFile = (fileId: string, body: { accept: boolean; fileIds: string[]; expiresOn?: string | null; note?: string | null }) =>
  send(`documents/files/${fileId}/decide`, "POST", body, "Karar işlenemedi");
export const deleteDocumentFile = (fileId: string) => send(`documents/files/${fileId}`, "DELETE", undefined, "Dosya silinemedi");
export const setDocumentExpiry = (documentId: string, expiresOn: string | null) =>
  send(`documents/${documentId}/expiry`, "PUT", { expiresOn }, "Tarih kaydedilemedi");
export const deleteDocument = (documentId: string) => send(`documents/${documentId}`, "DELETE", undefined, "Belge silinemedi");
export const documentFileUrl = (fileId: string, download = false) =>
  `/api/proxy/api/documents/files/${fileId}${download ? "?download=1" : ""}`;

/** mine: personelin kendi gönderimi (onaya düşer). fields: userId, typeId | documentId | title, expiresOn, newVersion. */
export async function uploadDocumentFile(mine: boolean, file: Blob, name: string, fields: Record<string, string>): Promise<void> {
  const body = new FormData();
  body.append("file", file, name);
  Object.entries(fields).forEach(([key, value]) => body.append(key, value));
  const res = await fetch(`/api/proxy/api/documents/${mine ? "mine/files" : "files"}`, { method: "POST", body });
  if (res.status === 413) throw new ApiClientError(413, "Dosya 10 MB'tan büyük.");
  await ensureOk(res, "Dosya yüklenemedi");
}

// ── İşe giriş ve çıkış listesi ──

export const startStaffList = (userId: string, kind: number, leavingOn?: string | null) =>
  send(`staff/${userId}/lists`, "POST", { kind, leavingOn: leavingOn ?? null }, "Liste başlatılamadı");
export const setLeavingOn = (listId: string, leavingOn: string | null) => send(`staff/lists/${listId}`, "PUT", { leavingOn }, "Tarih kaydedilemedi");
export const closeStaffList = (listId: string) => send(`staff/lists/${listId}/close`, "POST", undefined, "Liste kapatılamadı");
export const deleteStaffList = (listId: string) => send(`staff/lists/${listId}`, "DELETE", undefined, "Liste silinemedi");
export const addListStep = (listId: string, title: string) => send(`staff/lists/${listId}/steps`, "POST", { title }, "Satır eklenemedi");
export const setListStep = (stepId: string, done: boolean) => send(`staff/list-steps/${stepId}`, "PUT", { done }, "Kaydedilemedi");
export const deleteListStep = (stepId: string) => send(`staff/list-steps/${stepId}`, "DELETE", undefined, "Satır silinemedi");
export const fetchListTemplate = (kind: number) => send<ListTemplateDto>(`staff/list-template?kind=${kind}`, "GET", undefined, "Liste okunamadı");
export const saveListTemplate = (kind: number, items: ListTemplateDto["items"]) =>
  send(`staff/list-template?kind=${kind}`, "PUT", { items }, "Liste kaydedilemedi");

export async function fetchScheduleDocuments(branchId: string, from: string, to: string): Promise<ScheduleDocumentDto[]> {
  const res = await fetch(`/api/proxy/api/documents/schedule?${new URLSearchParams({ branchId, from, to })}`, { cache: "no-store" });
  await ensureOk(res, "Belge bilgisi okunamadı");
  return res.json();
}

// ── Bahşiş paylaşımı ──

const sendTips = (path: string, method: string, body?: unknown) =>
  fetch(`/api/proxy/api/tips${path}`, {
    method,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });

export async function fetchTipPreview(branchId: string, from: string, to: string): Promise<TipPreviewDto> {
  const res = await fetch(`/api/proxy/api/tips/preview?${new URLSearchParams({ branchId, from, to })}`, { cache: "no-store" });
  await ensureOk(res, "Çalışma saatleri okunamadı");
  return res.json();
}

export async function distributeTips(payload: {
  branchId: string; from: string; to: string; amount: number; people: { userId: string; hours: number; points: number }[];
}): Promise<string> {
  const res = await sendTips("", "POST", payload);
  await ensureOk(res, "Bahşiş dağıtılamadı");
  return (await res.json()).id;
}

export async function markTipsPaid(id: string, paid: boolean): Promise<void> {
  await ensureOk(await sendTips(`/${id}/paid`, "PUT", { paid }), "Kaydedilemedi");
}

export async function deleteTips(id: string): Promise<void> {
  await ensureOk(await sendTips(`/${id}`, "DELETE"), "Dağıtım silinemedi");
}

export async function setTipPoints(positionId: string, points: number): Promise<void> {
  await ensureOk(await sendTips("/points", "PUT", { positionId, points }), "Puan kaydedilemedi");
}

// ── Ay sonu: avans ve ek ödeme, puantaj cetveli, izin bakiyesi ──

// Gövdesi JSON olan ortak istek; yanıt gövdesizse undefined döner.
async function send<T = void>(path: string, method: string, body: unknown, fallback: string): Promise<T> {
  const res = await fetch(`/api/proxy/api/${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  await ensureOk(res, fallback);
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const addPayItem = (body: { userId: string; kind: number; amount: number; givenOn: string; month: string; parts: number; note: string | null; title: string | null }) =>
  send("pay-items", "POST", body, "Kalem eklenemedi");
export const addExpense = (body: { title: string; amount: number; spentOn: string; branchId: string | null; note: string | null }) =>
  send("expenses", "POST", body, "Gider eklenemedi");
export const cancelExpense = (id: string) => send(`expenses/${id}/cancel`, "POST", undefined, "Gider iptal edilemedi");
export const requestAdvance = (body: { amount: number; note: string | null }) => send("pay-items/advances", "POST", body, "Talep gönderilemedi");
export const withdrawAdvance = (id: string) => send(`pay-items/${id}/withdraw`, "POST", undefined, "Talep geri çekilemedi");
export const decideAdvance = (id: string, body: { approve: boolean; amount?: number; month?: string; parts: number; note: string | null }) =>
  send(`pay-items/${id}/decide`, "POST", body, "Karar kaydedilemedi");
export const cancelPayItem = (id: string, wholeGroup: boolean) =>
  send<{ cancelled: number; kept: number }>(`pay-items/${id}/cancel`, "POST", { wholeGroup }, "Kalem iptal edilemedi");
export const updateAdvanceSettings = (allowAdvanceRequests: boolean) =>
  send("pay-items/settings", "PUT", { allowAdvanceRequests }, "Ayar kaydedilemedi");

/** userIds verilmezse onaylayabildiğin herkese gider. */
export const sendTimesheets = (month: string, userIds?: string[]) =>
  send<{ sent: number; skipped: { name: string; reason: string }[] }>("timesheets/send", "POST", { month: `${month}-01`, userIds }, "Cetvel gönderilemedi");
export const respondTimesheet = (id: string, body: { approve: boolean; note?: string; day?: string }) =>
  send(`timesheets/${id}/respond`, "POST", body, "Yanıtın gönderilemedi");

export async function exportTimesheet(month: string, branchId: string | undefined, draft: boolean): Promise<void> {
  const res = await fetch(`/api/proxy/api/timesheets/export?month=${month}-01${branchId ? `&branchId=${branchId}` : ""}`);
  await ensureOk(res, "Excel indirilemedi");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `puantaj_${month}${draft ? "_taslak" : ""}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const fetchLeaveCard = (userId: string) => send<import("./types").LeaveCardDto>(`leave/${userId}/card`, "GET", undefined, "İzin kartı alınamadı");
export const saveLeaveSetup = (userId: string, body: { employmentStartDate: string; leaveMinimumTwenty: boolean; weeklyRestDay: number | null; openingDays?: number }) =>
  send(`leave/${userId}/setup`, "PUT", body, "Bilgiler kaydedilemedi");
export const addLeaveAdjustment = (userId: string, days: number, note: string) =>
  send(`leave/${userId}/adjustments`, "POST", { days, note }, "Düzeltme eklenemedi");
export const removeLeaveAdjustment = (id: string) => send(`leave/adjustments/${id}`, "DELETE", undefined, "Düzeltme silinemedi");

export function fetchTimeOffPreview(query: { userId?: string; startDate: string; endDate: string; type: number; exceptId?: string }) {
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
  return send<import("./types").TimeOffPreviewDto>(`timeoffrequests/preview?${qs}`, "GET", undefined, "Gün sayısı hesaplanamadı");
}
export const recordTimeOff = (body: { userId: string; startDate: string; endDate: string; type: number; days?: number; note: string | null }) =>
  send<{ timeOffRequestId: string }>("timeoffrequests/record", "POST", body, "İzin işlenemedi");
export const approveTimeOff = (id: string, days: number | undefined) =>
  send(`timeoffrequests/${id}/approve`, "POST", { days }, "Karar işlenemedi");


// ── Silme ve düzeltme ──
export const fetchAnnouncementAudience = (branchId: string, target: import("./types").AnnouncementTarget) => {
  const qs = new URLSearchParams({ branchId });
  if (target.targetRole !== null) qs.set("targetRole", String(target.targetRole));
  if (target.workday !== null) qs.set("workday", String(target.workday));
  return send<import("./types").AnnouncementAudienceDto>(`announcements/audience?${qs}`, "GET", undefined, "Kime gideceği alınamadı");
};
export const fetchAnnouncementReaders = (id: string) =>
  send<import("./types").AnnouncementReaderDto[]>(`announcements/${id}/readers`, "GET", undefined, "Okuyanlar alınamadı");
export const readAnnouncements = (ids: string[]) => send("announcements/read", "POST", { ids }, "Duyuru okundu yapılamadı");
export const deleteAnnouncement = (id: string) => send(`announcements/${id}`, "DELETE", undefined, "Duyuru silinemedi");
export const updateAnnouncement = (id: string, payload: { title: string; body: string }) => send(`announcements/${id}`, "PUT", payload, "Duyuru kaydedilemedi");
export const deleteNotification = (id: string) => send(`notifications/${id}`, "DELETE", undefined, "Bildirim silinemedi");
export const deleteReadNotifications = () => send("notifications/read", "DELETE", undefined, "Bildirimler silinemedi");
// deleted false: geçmişte kullanıldığı için yalnız kullanımdan kalktı.
export const deletePosition = (id: string) =>
  send<{ deleted: boolean }>(`positions/${id}`, "DELETE", undefined, "Pozisyon silinemedi");
export const deleteChecklistRun = (runId: string) => send(`checklistruns/${runId}`, "DELETE", undefined, "Liste silinemedi");
export const deleteBranch = (id: string) => send(`branches/${id}`, "DELETE", undefined, "Şube silinemedi");

// ── Favori görevler ──
export type FavoriteInput = Omit<FavoriteTaskDto, "id" | "assignedPositionName">;

export const addFavorite = (payload: FavoriteInput) => send("tasks/favorites", "POST", payload, "Favorilere eklenemedi");
export const updateFavorite = (id: string, payload: FavoriteInput) => send(`tasks/favorites/${id}`, "PUT", payload, "Favori kaydedilemedi");
export const deleteFavorite = (id: string) => send(`tasks/favorites/${id}`, "DELETE", undefined, "Favori silinemedi");
export const createTasksFromFavorites = (payload: { branchId: string; favoriteIds: string[]; dueDate: string | null; assignedUserId: string | null }) =>
  send("tasks/from-favorites", "POST", { ...payload, dueDate: payload.dueDate && `${payload.dueDate}T00:00:00Z` }, "Görevler eklenemedi");

// ── Günü kapat ──
export const closeDay = (payload: { branchId: string; date: string; note: string | null; carryTasks: boolean }) =>
  send("day-close", "POST", payload, "Gün kapatılamadı");
export const reopenDay = (id: string) => send(`day-close/${id}`, "DELETE", undefined, "Gün yeniden açılamadı");

// ── Bordro dosyası ──
export const savePayrollPeople = (items: { userId: string; code?: string; basis?: number; endDate?: string }[]) =>
  send("payroll-file/people", "PUT", { items }, "Kaydedilemedi");

// Yüklenen dosya sunucuda tutulmaz: her istekte yeniden gider.
async function postFile(path: string, file: File, fields: Record<string, string>, fallback: string): Promise<Response> {
  const body = new FormData();
  body.append("file", file);
  Object.entries(fields).forEach(([name, value]) => body.append(name, value));
  const res = await fetch(`/api/proxy/api/payroll-file/${path}`, { method: "POST", body });
  await ensureOk(res, fallback);
  return res;
}

export async function readPayrollFile(file: File, at: { sheet?: string; headerRow?: number; firstRow?: number } = {}): Promise<PayrollReadDto> {
  const fields = Object.fromEntries(Object.entries(at).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]])));
  return (await postFile("read", file, fields, "Dosya okunamadı")).json();
}

export const previewPayrollFile = async (file: File, options: PayrollOptions): Promise<PayrollPreviewDto> =>
  (await postFile("preview", file, { options: JSON.stringify(options) }, "Önizleme hazırlanamadı")).json();

export const previewZirve = (body: { month: string; branchId: string | null; exclude: string[] }) =>
  send<PayrollPreviewDto>("payroll-file/zirve/preview", "POST", body, "Önizleme hazırlanamadı");

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function fillPayrollFile(file: File, options: PayrollOptions, name: string): Promise<void> {
  saveBlob(await (await postFile("fill", file, { options: JSON.stringify(options) }, "Dosya hazırlanamadı")).blob(), name);
}

export const deletePayrollMapping = (id: string) => send(`payroll-file/mappings/${id}`, "DELETE", undefined, "Düzen silinemedi");

export async function downloadZirve(month: string, branchId: string | null, exclude: string[]): Promise<void> {
  const query = new URLSearchParams([["month", month], ...(branchId ? [["branchId", branchId]] : []), ...exclude.map((id) => ["exclude", id])]);
  const res = await fetch(`/api/proxy/api/payroll-file/zirve?${query}`);
  await ensureOk(res, "Dosya hazırlanamadı");
  saveBlob(await res.blob(), `zirve_puantaj_${month.slice(0, 7)}.xlsx`);
}
