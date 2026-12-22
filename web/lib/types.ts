// Backend DTO'larının TypeScript karşılığı (System.Text.Json → camelCase).
// Tek gerçek kaynak backend; burada onu birebir yansıtıyoruz.

export interface LoginResponse {
  token: string;
  refreshToken: string;
  userId: string;
  tenantId: string;
}

export interface MeResponse {
  userId: string;
  tenantId: string;
  name: string | null;
  roles: string[]; // ["Owner"] | ["Manager"] ...
  branchId: string | null; // birincil şube (Staff clock-in için); Owner'da null
  branches: { id: string; name: string }[]; // çalıştığı şubeler; Owner'da boş
  email: string;
  emailVerified: boolean;
  subscription: SubscriptionStatus;
}

// Backend SubscriptionState (int) ile aynı sıra.
export const SubscriptionState = { Trial: 0, Active: 1, Grace: 2, ReadOnly: 3, Suspended: 4 } as const;
export type SubscriptionState = (typeof SubscriptionState)[keyof typeof SubscriptionState];

export interface SubscriptionStatus {
  state: SubscriptionState;
  endsAt: string; // gerçek UTC an
  daysLeft: number;
  canWrite: boolean;
}

export interface SubscriptionDto {
  businessName: string;
  status: SubscriptionStatus;
  branches: { id: string; name: string; people: number; monthly: number }[];
  monthlyTotal: number;
  tiers: { maxPeople: number | null; monthly: number }[];
  billing: { accountName: string | null; iban: string | null; contactEmail: string | null; contactPhone: string | null };
}

// Kurucunun yönetim ekranı (/yonetim). İşletmelerin ücret verisi bilerek YOK.
export interface AdminTenantDto {
  id: string;
  name: string;
  type: number;
  createdAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
  ownerVerified: boolean;
  ownerPhone: string | null;
  branches: number;
  people: number;
  monthly: number;
  lastSeenAt: string | null;
  status: SubscriptionStatus;
  setup: { emailVerified: boolean; branch: boolean; team: boolean; schedule: boolean; clockIn: boolean; done: boolean };
  callBackOn: string | null; // yyyy-mm-dd
  attention: number[]; // AttentionReason, öncelik sırasıyla; metinleri lib/attention.ts
}

export interface AdminMessageDto {
  id: string;
  tenantId: string;
  tenantName: string;
  from: string;
  kind: 0 | 1 | 2; // sorun · öneri · soru
  text: string;
  createdAt: string;
  handledAt: string | null;
}

export interface AdminHistoryDto {
  events: AdminEventDto[];
  notes: { id: string; text: string; by: string; createdAt: string }[];
  messages: AdminMessageDto[];
}

export interface AdminEventDto {
  id: string;
  type: number; // 0 süre · 1 ödeme · 2 askıya alındı · 3 açıldı
  days: number | null;
  months: number | null;
  amount: number | null;
  endsAt: string;
  note: string | null;
  by: string;
  createdAt: string;
}

export interface BranchDto {
  id: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
}

// Backend ShiftStatus enum: 0=Draft (taslak), 1=Published (yayında).
export enum ShiftStatus {
  Draft = 0,
  Published = 1,
  UpForGrabs = 2, // sahibi havuza sundu
  Filled = 3, // havuzdan alındı
}

export interface ShiftDto {
  id: string;
  branchId: string;
  userId: string | null; // null = açık vardiya (atanmamış)
  userFullName: string | null;
  positionId: string;
  positionName: string;
  positionColor: string | null;
  startTime: string; // ISO
  endTime: string; // ISO
  status: ShiftStatus;
  notes: string | null;
}

// Pozisyon (GET /api/positions). Oluştur modal'ının dropdown'u + renk/ad lookup.
export interface PositionDto {
  id: string;
  name: string;
  colorCode: string | null;
  hourlyRate: number | null;
  isActive: boolean;
}

// Backend RoleType enum'u (int). StaffDto.roles bu değerlerin listesi (number[]).
// TUZAK: login'deki me.roles STRING[] ("Owner"); burası INT. Karıştırma.
export enum RoleType {
  Owner = 0,
  Manager = 1,
  AssistantManager = 2,
  Staff = 3,
  Supplier = 4,
}

// int rol → KISA TR etiket (listede rozet). Bilinmeyen değer için "—".
// Rozet kısa kalır; "ne yapabilir" açıklaması sadece FORMDA (bkz. ASSIGNABLE_ROLES).
export const ROLE_LABELS: Record<number, string> = {
  [RoleType.Owner]: "Sahip",
  [RoleType.Manager]: "Yönetici",
  [RoleType.AssistantManager]: "Kıdemli",
  [RoleType.Staff]: "Personel",
  [RoleType.Supplier]: "Tedarikçi",
};

// Personel ekle formunda seçilebilir roller (Owner/Supplier backend'de reddedilir).
// value (int) DEĞİŞMEZ — backend yetki kovası (Manager=1, AsstMgr=2, Staff=3). Sadece
// görünen metin insani: label kısa ad, description "ne yapabilir" cümlesi.
// Sıra en yaygından (Personel) en yetkiliye (Yönetici); form varsayılanı yine Staff.
export const ASSIGNABLE_ROLES: { value: RoleType; label: string; description: string }[] = [
  { value: RoleType.Staff, label: "Personel", description: "Sadece kendi vardiyası, görevleri, giriş-çıkışı" },
  { value: RoleType.AssistantManager, label: "Kıdemli", description: "Vardiya ve görev yönetir, izin onaylayamaz" },
  { value: RoleType.Manager, label: "Yönetici", description: "İzin onaylar, personel ekler, rapor görür" },
];

// Şubenin dönen QR kodu (GET /api/timeclocks/qr?branchId=). ~20 sn'de yenilenir.
export interface ClockQrDto {
  token: string;
  stepSeconds: number;
  secondsLeft: number;
}

// Ekip üyesi (GET /api/staff). Atama dropdown'unu besler.
export interface StaffDto {
  id: string;
  fullName: string;
  email: string;
  positionId: string | null;
  positionName: string | null;
  roles: number[];
  isActive: boolean;
  hourlyRateOverride: number | null; // kişiye özel saat ücreti (null = pozisyon ücreti)
  branchIds: string[]; // çalıştığı/yönettiği şubeler (sahipte boş = hepsi)
  inviteAccepted: boolean; // pasif + true = ayrılmış (yeniden açılır); pasif + false = davet bekliyor
}

// Removed old TaskDto

export interface ProblemDetails {
  status: number;
  title: string;
  detail?: string;
  errors?: string[];
}

// ── Müsaitlik (Availability) ──
export enum DayOfWeek {
  Sunday = 0,
  Monday = 1,
  Tuesday = 2,
  Wednesday = 3,
  Thursday = 4,
  Friday = 5,
  Saturday = 6,
}

export interface AvailabilityDto {
  id: string;
  userId: string;
  userFullName: string | null;
  dayOfWeek: DayOfWeek;
  startTime: string; // "HH:mm" veya "HH:mm:ss"
  endTime: string;
  reason: string | null;
  status: AvailabilityStatus;
}

export enum AvailabilityStatus {
  Pending = 0, // personel bildirdi, yönetici kararı bekliyor
  Approved = 1, // müsaitliğe yazıldı
  Rejected = 2,
}

// Yöneticinin onay kuyruğu (GET /api/availabilities/pending).
export interface PendingAvailabilityDto {
  id: string;
  userId: string;
  userFullName: string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  reason: string | null;
  conflictCount: number; // o saatlere denk gelen ilerideki planlı vardiya sayısı
}

// ── İzin (Time Off) ──
export enum TimeOffStatus {
  Pending = 0,
  Approved = 1,
  Rejected = 2,
}

export enum TimeOffType {
  Annual = 0, // Yıllık izin
  Sick = 1,   // Hastalık
  Excuse = 2, // Mazeret
}

export interface TimeOffRequestDto {
  id: string;
  userId: string;
  userFullName: string | null;
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD"
  type: TimeOffType;
  status: TimeOffStatus;
  reason: string | null; // backend alanı 'Reason' (eski 'note' değil)
  decisionNote: string | null;
  decidedByUserId: string | null;
  decidedByUserFullName: string | null;
}

// ── Giriş-Çıkış (Time Clock) ──
export interface TimeClockDto {
  id: string;
  userId: string;
  userFullName: string | null;
  branchId: string;
  checkInTime: string; // ISO
  checkOutTime: string | null; // ISO (null = halen içeride/açık kayıt)
  method: string; // "QR" | "PIN" | "Manual" (backend ClockMethod)
  isLate: boolean;
  workedMinutes: number | null; // checkOutTime doluysa hesaplanır
  scheduledStart: string | null; // eşleşen planlı vardiya (plansız girişte null)
  scheduledEnd: string | null;
  lateApproved: boolean; // yönetici: geç giriş haberimdeydi (kesinti yok)
  earlyLeaveApproved: boolean;
  paidMinutes: number | null; // bordroya esas süre (tolerans + onay + yuvarlama + mola uygulanmış)
  breakMinutes: number; // otomatik düşülen mola
  corrected: boolean; // yönetici düzeltti
  correctionNote: string | null;
  originalCheckInTime: string | null;
  originalCheckOutTime: string | null;
}

// ── Mesai Hesaplama (Overtime) ──
export interface OvertimeSettingsDto {
  weeklyOvertimeThresholdHours: number;
  overtimeMultiplier: number;
  nightMultiplier: number;
  nightStart: string; // "HH:mm" — gece penceresi başı (backend zorunlu)
  nightEnd: string;   // "HH:mm" — gece penceresi sonu (backend zorunlu)
  weekendMultiplier: number;
  holidayMultiplier: number;
  lateGraceMinutes: number; // geç giriş toleransı (dk): içindeyse kesinti yok
  earlyLeaveGraceMinutes: number; // erken çıkış toleransı (dk)
  requireQrClock: boolean; // true → giriş/çıkış yalnız şubenin QR'ıyla
  clockRoundingMinutes: number; // 0 | 5 | 10 | 15: ücretlendirilen giriş-çıkış en yakın dakikaya
  autoBreakAfterHours: number; // ücrete esas süre bunu aşarsa mola düşülür (0 = kapalı)
  autoBreakMinutes: number;
  requireOvertimeApproval: boolean; // onaysız fazla mesaili haftası olan dönem kapatılamaz
  premiumOnlyAffectedHours: boolean; // gece/hafta sonu/tatil primi yalnız o saatlere
}

// Backend StaffOvertimeSummary ile birebir (tek personel, tek dönem; canlı hesap).
// Dönem (from/to) yanıtta YOK — çağıran zaten bilir, sayfa prop olarak taşır.
export interface OvertimeSummaryDto {
  userId: string;
  userFullName: string | null;
  totalHours: number;
  normalHours: number;
  overtimeHours: number;
  weeks: OvertimeWeekSnapshotDto[];
  appliedHourlyRate: number | null;
  overtimeMultiplier: number | null;
  nightPremium: number | null;
  weekendPremium: number | null;
  holidayPremium: number | null;
  grossAmount: number | null;
}

export interface OvertimeWeekSnapshotDto {
  approved?: boolean; // canlı özetten gelir (donmuş kayıtta yok): fazla mesai onayı
  weekStart: string;
  weekEnd: string;
  totalHours: number;
  normalHours: number;
  overtimeHours: number;
}

export interface OvertimeRecordDto {
  id: string;
  userId: string;
  userFullName: string | null;
  periodStart: string;
  periodEnd: string;
  totalHours: number;
  normalHours: number;
  overtimeHours: number;
  appliedHourlyRate: number | null;
  overtimeMultiplier: number | null;
  nightPremium: number | null;
  weekendPremium: number | null;
  holidayPremium: number | null;
  grossAmount: number | null;
  isLocked: boolean;
  lockedAt: string | null;
  unlockedAt: string | null;
  weeks?: OvertimeWeekSnapshotDto[]; // Sadece detayda gelir (jsonb)
}

// -----------------------------------------------------------------------------
// Görevler (Tasks / Kanban) Modülü (Gün 15)
// -----------------------------------------------------------------------------

export type TaskItemStatus = "ToDo" | "InProgress" | "Done";
export type TaskPriority = "Low" | "Medium" | "High";
export type TaskCategory = "Kitchen" | "Service" | "Cleaning" | "Other";

export interface TaskItemDto {
  id: string;
  title: string;
  description: string | null;
  status: number; // backend numeric enum (0=ToDo,1=InProgress,2=Done)
  priority: number; // 0=Düşük,1=Orta,2=Yüksek,3=Acil
  category: number; // 0=Temizlik..5=Eğitim
  
  // Atama (XOR)
  assignedUserId: string | null;
  assignedPositionId: string | null;
  
  // Projection için isimler
  assignedUserName: string | null;
  assignedPositionName: string | null;

  // Zaman damgaları
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  completedByUserId: string | null;
  photoUrl?: string; // (Gün 20) Fotoğraf eki mock URL'si
}

// -----------------------------------------------------------------------------
// Kontrol Listeleri (Checklists) Modülü (Gün 16)
// -----------------------------------------------------------------------------

export enum ChecklistType {
  Opening = 0, // Açılış
  Closing = 1, // Kapanış
  Custom = 2   // Diğer
}

// Backend ChecklistItemDto: (id, text, sortOrder). orderIndex/checklistId YOK.
export interface ChecklistItemDto {
  id: string;
  text: string;
  sortOrder: number;
}

// Backend ChecklistDto: (id, type, name, isActive, items). Alan adıyla eşleşir.
export interface ChecklistDto {
  id: string;
  type: ChecklistType;
  name: string;
  isActive: boolean;
  items: ChecklistItemDto[];
}

// Run LİSTE ucu hafif özet döner (madde YOK). "Bugün açılış yapıldı mı?" sorusu için.
// Maddeler ayrı detay ucunda (GetChecklistRun → ChecklistRunDto).
export interface ChecklistRunSummaryDto {
  id: string;
  checklistName: string;
  type: ChecklistType;
  runDate: string;
  completedAt: string | null;
  checkedCount: number;
  totalCount: number;
}

// Madde kanıt fotoğrafı (presigned indirme URL'li). Backend ChecklistItemAttachmentDto.
export interface ChecklistItemAttachmentDto {
  id: string;
  fileName: string | null;
  contentType: string | null;
  downloadUrl: string;
}

export interface ChecklistRunItemDto {
  id: string;
  text: string; // Snapshot
  sortOrder: number;
  isChecked: boolean;
  checkedByUserId: string | null;
  checkedByUserName: string | null;
  checkedAt: string | null;
  note: string | null;
  attachments: ChecklistItemAttachmentDto[]; // reload'da kalıcı kanıt fotoğrafları
}

export interface ChecklistRunDto {
  id: string;
  branchId: string;
  checklistId: string;
  checklistName: string;
  type: ChecklistType;
  runDate: string; // "YYYY-MM-DD"
  startedAt: string; // ISO datetime (backend CreatedAt)
  startedByUserId: string | null;
  startedByUserName: string | null;
  completedAt: string | null;
  completedByUserId: string | null;
  completedByUserName: string | null;
  checkedCount: number;
  totalCount: number;
  items: ChecklistRunItemDto[];
}

// -----------------------------------------------------------------------------
// Vardiya Defteri / Günlük Log (Shift Notes) Modülü (Gün 17)
// -----------------------------------------------------------------------------

export interface ShiftNoteDto {
  id: string;
  branchId: string;
  noteDate: string; // "YYYY-MM-DD" Operasyonel ait olduğu gün
  content: string;
  createdByUserId: string | null;
  createdByUserName: string | null; // backend DTO alanı (yazar silinmişse null)
  createdAt: string; // Gerçek yazıldığı UTC anı
}

// -----------------------------------------------------------------------------
// İletişim ve Duyuru (Announcements) Modülü (Gün 18)
// -----------------------------------------------------------------------------

// Alan adları backend AnnouncementDto ile birebir (camelCase): body/branchId/createdByUserName.
export interface AnnouncementDto {
  id: string;
  title: string;
  body: string;
  branchId: string | null; // null = tüm şubeler
  targetRole: number | null; // null = tüm roller
  createdByUserId: string | null;
  createdByUserName: string | null;
  createdAt: string;
}

// -----------------------------------------------------------------------------
// Vardiya Havuzu (Shift Pool) Modülü (Gün 30 backend, Faz 2 Tur #2 FE)
// -----------------------------------------------------------------------------

// Havuz listesi item'ı (GET /api/shift-pool) — backend ShiftPoolItemDto ile birebir.
// Status: 1=Published(açık vardiya), 2=UpForGrabs(sunulmuş), 3=Filled.
export interface ShiftPoolItemDto {
  id: string;
  branchId: string;
  branchName: string;
  positionId: string;
  positionName: string;
  startTime: string; // ISO
  endTime: string; // ISO
  status: number;
  userFullName: string | null; // UpForGrabs'ta sunan kişi; açık vardiyada null
  notes: string | null;
}

// Havuza bıraktığım, henüz alınmamış vardiya (GET /api/shift-pool/mine).
export interface MyPoolOfferDto {
  shiftId: string;
  branchName: string;
  positionName: string;
  startTime: string; // ISO
  endTime: string; // ISO
  awaitingApproval: boolean; // yönetici onaylayınca havuza düşer
}

// Give/Take/Approve/Reject dönüşü — backend ShiftSwapDto ile birebir.
export interface ShiftSwapDto {
  id: string;
  shiftId: string;
  requestedByUserId: string;
  requestedByUserName: string;
  type: number;
  status: number;
  shiftStatus: number;
  createdAt: string;
}

// Backend NotificationListItem ile birebir: tek Message alanı (ayrı title YOK), userId
// taşınmaz (token'dan çözülür). Type değerleri NotificationType enum'ı (int):
// 0=ShiftPublished, 1=LateClockIn, 2=TaskAssigned, 3=TaskCompleted, 4=AnnouncementPosted.
export interface NotificationDto {
  id: string;
  message: string;
  type: number;
  relatedEntityId: string | null; // Tıklayınca gidilecek hedef (Örn: announcement id)
  isRead: boolean;
  createdAt: string;
}





// Havuz talebi (approve/reject yanıtı) — backend ShiftSwapDto.
// type: 0=Give(sunma) 1=Take(alma) olarak backend enum'una bakın; status: 0=Pending 1=Approved 2=Rejected.
export interface ShiftSwapDto {
  id: string;
  shiftId: string;
  requestedByUserId: string;
  requestedByUserName: string;
  type: number;
  status: number;
  shiftStatus: number;
  createdAt: string;
}

// Havuz onay modu (GET /api/shift-pool-settings). 0=Open 1=ApprovalRequired 2=Closed.
export interface ShiftPoolSettingsDto {
  approvalMode: number;
}

// Yönetici onay kuyruğu satırı (GET /api/shift-pool/pending) — backend PendingShiftSwapDto.
// type: 0=Give (sahibi vardiyayı havuza sundu), 1=Take (biri vardiyayı almak istiyor).
// Onay/red için kimlik: swapId (shiftId DEĞİL).
export interface PendingShiftSwapDto {
  swapId: string;
  type: number;
  shiftId: string;
  branchId: string;
  branchName: string;
  positionId: string;
  positionName: string;
  startTime: string;
  endTime: string;
  requestedByUserId: string;
  requestedByUserName: string;
  createdAt: string;
}

// ── Vardiya takası (personeller arası; yönetici onaylar) — backend ShiftTradeDto ──
// scope: 0=Tek vardiya, 1=Tüm hafta. status: 0=Karşı personel bekleniyor, 1=Yönetici onayı bekleniyor,
// 2=Onaylandı, 3=Reddedildi, 4=Vazgeçildi.
export interface TradeShiftDto {
  id: string;
  startTime: string;
  endTime: string;
  positionName: string;
  branchName: string;
}

export interface ShiftTradeDto {
  id: string;
  scope: number;
  status: number;
  requesterUserId: string;
  requesterName: string;
  targetUserId: string;
  targetName: string;
  weekStart: string | null; // "yyyy-MM-dd" (Pazartesi), yalnız hafta takasında
  note: string | null;
  createdAt: string;
  requesterShifts: TradeShiftDto[]; // talep edenin vereceği vardiyalar
  targetShifts: TradeShiftDto[]; // karşı personelin vereceği (boşsa devir)
}

export interface TradeColleagueDto {
  id: string;
  fullName: string;
  positionName: string | null;
}

export interface CopyWeekResultDto {
  copied: number;
  skipped: number;
  reasons: string[];
  warnings: string[];
}
