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
  permissions: number; // açabildiği işler (bkz. lib/permissions); personelde 0
  pilot?: boolean; // pilot sürümü: ücret, bordro, belge, bahşiş ve dosya yükleme kapalı
  roleName: string | null; // işletmenin kendi rolündeyse sahibin verdiği ad
  coversAll: boolean; // her şubeye bakıyor: pozisyon ve ortak kart/liste gibi kayıtları değiştirebilir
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
  branches: { id: string; name: string; people: number }[];
  billing: { accountName: string | null; iban: string | null; contactEmail: string | null; contactPhone: string | null };
  codeUsedAt: string | null;
  codeOpen: boolean;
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
  kvkkAcceptedAt: string | null; // sahibin KVKK metnini okuyup koşulları kabul ettiği an
  kvkkVersion: string | null;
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

// Sitedeki "Fiyat iste" formu. type ve needs değerleri: lib/price-request.ts.
export interface AdminPriceRequestDto {
  id: string;
  name: string;
  business: string;
  email: string;
  phone: string | null;
  people: number;
  branches: number;
  type: number;
  needs: number;
  message: string | null;
  createdAt: string;
  handledAt: string | null;
}

export interface AdminCardCodeDto {
  id: string;
  code: string; // çizgisiz; ekranda cardCodeText ile
  days: number;
  usedAt: string | null;
  tenantId: string | null; // kullanılmadıysa ya da işletme silindiyse boş
  tenantName: string | null;
  seenAt: string | null;
  note: string | null; // kart kime verildi
  markedByHand: boolean;
}

export interface AdminHistoryDto {
  events: AdminEventDto[];
  notes: { id: string; text: string; by: string; createdAt: string }[];
  messages: AdminMessageDto[];
}

export interface AdminEventDto {
  id: string;
  type: number; // 0 süre · 1 ödeme · 2 askıya alındı · 3 açıldı · 4 kart kodu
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
  poolNote?: string | null; // havuza bırakanın açıklaması; yalnız yöneticinin çizelge listesinde dolu
}

// Son dört haftada bir görevde sık kullanılan saat (GET /api/shifts/common-times).
export interface CommonTimeDto {
  positionId: string;
  start: string; // "HH:mm"
  end: string;
  count: number;
}

// Personelin gördüğü ekip çizelgesi (GET /api/shifts/team): kendi şubesinin yayınlanmış haftası.
// Taslak, ücret, izin ve başkasının notu gelmez.
export interface TeamScheduleDto {
  shifts: ShiftDto[];
  people: { id: string; fullName: string; positionId: string | null; resident: boolean }[];
  positions: { id: string; name: string; colorCode: string | null }[];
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
  Trainer = 5, // eğitmen: şube şube gezer, eğitir ve kontrol eder
  Custom = 6, // işletmenin kendi rolü: adı ve izinleri RoleDto'da
}

// int rol → KISA TR etiket (listede rozet). Bilinmeyen değer için "—".
// Rozet kısa kalır; "ne yapabilir" açıklaması sadece FORMDA (bkz. ASSIGNABLE_ROLES).
export const ROLE_LABELS: Record<number, string> = {
  [RoleType.Owner]: "İşletme sahibi",
  [RoleType.Manager]: "Yönetici",
  [RoleType.AssistantManager]: "Kıdemli",
  [RoleType.Staff]: "Personel",
  [RoleType.Supplier]: "Tedarikçi",
  [RoleType.Trainer]: "Eğitmen",
  [RoleType.Custom]: "Özel rol",
};

export const roleNameOf = (m: Pick<StaffDto, "roles" | "customRoleName">): string =>
  m.customRoleName ?? ROLE_LABELS[m.roles.length ? Math.min(...m.roles) : RoleType.Staff];

// İşletmenin kendi rolü (GET /api/roles, yalnız sahip).
export interface RoleDto {
  id: string;
  name: string;
  permissions: number;
  underManager: boolean; // iznine ve puantajına şube yöneticisi de karar verir
}

// Personel ekle formunda seçilebilir roller (Owner/Supplier backend'de reddedilir).
// value (int) DEĞİŞMEZ — backend yetki kovası (Manager=1, AsstMgr=2, Staff=3, Trainer=5). Sadece
// görünen metin insani: label kısa ad, description "ne yapabilir" cümlesi.
// Sıra en yaygından (Personel) en yetkiliye (Yönetici); form varsayılanı yine Staff.
export const ASSIGNABLE_ROLES: { value: RoleType; label: string; description: string }[] = [
  { value: RoleType.Staff, label: "Personel", description: "Sadece kendi vardiyası, görevleri, giriş-çıkışı" },
  { value: RoleType.AssistantManager, label: "Kıdemli", description: "Vardiya ve görev yönetir, izin onaylayamaz" },
  { value: RoleType.Trainer, label: "Eğitmen", description: "Şubelerde eğitim verir, listeleri ve defteri kontrol eder, görev açar. Çizelge, izin ve ücrete karışmaz" },
  { value: RoleType.Manager, label: "Yönetici", description: "Seçtiğin şubede çizelgeyi, izinleri ve ekibi yönetir" },
];

// Şubenin dönen QR kodu (GET /api/timeclocks/qr?branchId=). ~10 sn'de yenilenir.
export interface ClockQrDto {
  token: string;
  stepSeconds: number;
  secondsLeft: number;
}

// Şube ekranının kodu (GET /api/ekran). now: işletme duvar saati; release değişince ekran yenilenir.
export interface ClockScreenCodeDto extends ClockQrDto {
  branchId: string;
  branchName: string;
  now: string;
  release: string;
}

// Kurulu şube ekranı (GET /api/clock-screens?branchId=).
export interface ClockScreenDto {
  id: string;
  name: string;
  createdAt: string;
  createdByName: string | null;
  lastSeenAt: string | null;
}

// Ekip üyesi (GET /api/staff). Atama dropdown'unu besler.
export interface StaffDto {
  id: string;
  fullName: string;
  email: string | null; // hesabı açılmamış kişinin e-postası olmayabilir
  positionId: string | null;
  positionName: string | null;
  roles: number[];
  isActive: boolean;
  hourlyRateOverride: number | null; // kişiye özel saat ücreti (null = pozisyon ücreti)
  branchIds: string[]; // çalıştığı/yönettiği şubeler (sahipte boş = hepsi)
  allBranches: boolean; // bütün şubelere bakar, sonradan açılanlar dahil
  payHidden: boolean; // yöneticiye ücret ve bordro kapalı (yalnız sahibe gelir)
  kvkkAcceptedAt: string | null; // KVKK metnini en son okuduğunu belirttiği an
  erasedAt: string | null; // bilgileri silindi: yalnız eski vardiya ve saatlerin sahibi olarak listede
  customRoleId: string | null; // işletmenin kendi rolü (roles: [6])
  customRoleName: string | null;
  canDecide: boolean; // bu kişi için karar verebilir miyim (onay, düzeltme, pasifleştirme); kuralı sunucuda
  inviteAccepted: boolean; // pasif + true = ayrılmış (yeniden açılır); pasif + false = hesabı açılmamış
  openList?: { kind: number; done: number; total: number } | null; // süren işe giriş / çıkış listesi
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
  Cancelled = 3, // kişi geri çekti ya da yönetici onaylı izni iptal etti
}

export enum TimeOffType {
  // Numaralar sunucudaki TimeOffType ile aynı (tests/rules.test.ts denetler)
  Annual = 0, // Yıllık izin
  Unpaid = 1, // Ücretsiz izin
  Sick = 2,   // Hastalık
  Excuse = 3, // Mazeret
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
  deductedDays?: number | null; // onaylı yıllık izinde bakiyeden düşen gün
}

// ── Giriş-Çıkış (Time Clock) ──
// Saatler işletme duvar saati. waiting: istek onay bekliyor (mola başlamadı); endPending: dönüş onay bekliyor.
export interface ClockBreakDto {
  id: string;
  requestedAt: string | null;
  startTime: string | null;
  endTime: string | null;
  startMethod: string;
  endMethod: string | null;
  endPending: boolean;
  waiting: boolean;
  requestNote: string | null;
  rejected: boolean;
  rejectNote: string | null;
  corrected: boolean;
  correctionNote: string | null;
  // Molaya çıkıldığı andaki tür; tür sonradan değişse de bu kalır.
  typeId: string | null;
  typeName: string;
  plannedMinutes: number;
  deduction: BreakDeduction;
  deductedMinutes: number; // bu moladan fiilen düşen
}

// 0 = düşülmez, 1 = tamamı düşülür, 2 = yalnız süreyi aşan kısım düşülür.
export type BreakDeduction = 0 | 1 | 2;

export interface BreakTypeDto {
  id: string;
  name: string;
  minutes: number;
  deduction: BreakDeduction;
}

// Günlük işlerin bildirimi kime gidiyor (yalnız sahip).
export interface DailyWorkDto {
  runsDailyWork: boolean;
  branches: { branchId: string; name: string; managers: string[] }[];
}

// Giriş-çıkış ekranının kuralı. needsApproval: düğmeyle / kodsuz işlem onaya düşer mi (sahipte false).
export interface ClockRuleDto {
  requireQr: boolean;
  trackBreaks: boolean;
  needsApproval: boolean;
  breakNeedsApproval: boolean; // müdürün molası onay beklemeden başlayabilir
  serverNow: string; // işletme duvar saati, saniyeli (geri sayım için)
  breakTypes: BreakTypeDto[];
}

// QR okutmanın sonucu. "choose": hiçbir şey yazılmadı, seçim bu biletle gönderilir.
export interface ScanResultDto {
  action: "in" | "out" | "break" | "back" | "choose";
  at: string;
  isLate: boolean;
  lateLeaveMinutes: number | null;
  breakMinutes: number | null;
  ticket: string | null;
}

// Giriş-çıkış arasından sayılan süreye giden adımlar; sayılar backend PaidStepKind ile aynı.
export const PaidStepKind = { LateLeave: 0, LateIn: 1, EarlyLeave: 2, Rounding: 3, Break: 4, AutoBreak: 5 } as const;
export type PaidStepKind = (typeof PaidStepKind)[keyof typeof PaidStepKind];

export interface TimeClockDto {
  steps: { kind: PaidStepKind; minutes: number }[]; // fark yoksa boş
  breaks: ClockBreakDto[];
  id: string;
  userId: string;
  userFullName: string | null;
  branchId: string;
  checkInTime: string; // ISO
  checkOutTime: string | null; // ISO (null = halen içeride/açık kayıt)
  method: string; // backend ClockMethod; ekrandaki adı lib/clock-source.ts
  isLate: boolean;
  workedMinutes: number | null; // checkOutTime doluysa hesaplanır
  scheduledStart: string | null; // eşleşen planlı vardiya (plansız girişte null)
  scheduledEnd: string | null;
  lateApproved: boolean; // yönetici: geç giriş haberimdeydi (kesinti yok)
  earlyLeaveApproved: boolean;
  paidMinutes: number | null; // bordroya esas süre (tolerans + onay + yuvarlama + mola uygulanmış)
  breakMinutes: number; // düşülen mola (kaydedilen ve otomatik)
  corrected: boolean; // yönetici düzeltti
  correctionNote: string | null;
  originalCheckInTime: string | null;
  originalCheckOutTime: string | null;
  checkOutMethod: string | null;
  codeUserId: string | null; // okutulan kodu panelden açan kişi (şube ekranında null)
  codeUserName: string | null;
  checkOutCodeUserId: string | null;
  checkOutCodeUserName: string | null;
  checkInPending: boolean; // kod okutulmadan yapıldı, karar bekliyor
  checkOutPending: boolean;
  requestNote: string | null;
  rejected: boolean; // saatlere sayılmaz, yalnız Puantaj'da görünür
  rejectNote: string | null;
  lateLeaveFrom: string | null; // geç çıkış: planın bittiği an (null = zamanında çıktı ya da kural işlemedi)
  lateLeaveApproved: boolean | null; // null = karar bekliyor, false = vardiya sonrası süre ücrete girmez
  lateLeaveNote: string | null;
  hasHistory: boolean; // yöneticinin yaptığı en az bir değişiklik var
}

// Kaydın geçmişi; sayılar backend TimeClockChangeKind ile aynı.
export enum ClockChangeKind {
  Added = 0,
  Corrected = 1,
  RequestApproved = 2,
  RequestRejected = 3,
  LateLeaveApproved = 4,
  LateLeaveRejected = 5,
  LateInApproved = 6,
  EarlyOutApproved = 7,
  ApprovalRemoved = 8,
  BreakAdded = 9,
  BreakCorrected = 10,
  BreakDeleted = 11,
}

export interface ClockChangeDto {
  kind: ClockChangeKind;
  at: string; // gerçek an (UTC)
  byName: string | null;
  fromIn: string | null; // duvar saati; mola satırlarında molanın saatleri
  fromOut: string | null;
  toIn: string | null;
  toOut: string | null;
  note: string | null;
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
  requireQrClock: boolean; // true → giriş/çıkış yalnız şubenin QR'ıyla (ayrı uçtan değişir)
  trackBreaks: boolean; // mola kaydı açık (ayrı uçtan değişir)
  clockRoundingMinutes: number; // 0 | 5 | 10 | 15: ücretlendirilen giriş-çıkış en yakın dakikaya
  autoBreakAfterHours: number; // ücrete esas süre bunu aşarsa mola düşülür (0 = kapalı)
  autoBreakMinutes: number;
  requireOvertimeApproval: boolean; // onaysız fazla mesaili haftası olan dönem kapatılamaz
  premiumOnlyAffectedHours: boolean; // gece/hafta sonu/tatil primi yalnız o saatlere
  requireLateLeaveApproval: boolean; // vardiya bitiminden payı aşan süre onaylanana kadar ücrete girmez
  lateLeaveGraceMinutes: number;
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

// Personelin kendi ayı ("Saatlerim"). Kapanan ayda donmuş bordro rakamı, yoksa canlı hesap.
export interface MyHoursDto {
  from: string;
  to: string;
  totalHours: number;
  normalHours: number;
  overtimeHours: number;
  weeks: { weekStart: string; totalHours: number; overtimeHours: number }[];
  isClosed: boolean;
  hasEarlier: boolean;
  payVisible: boolean; // işletme kazancı gösteriyor mu
  pay: MyPayDto | null; // gizliyse ya da saat ücreti girilmemişse null
  items: MyPayItemDto[]; // bu ayın geçerli avans, kesinti ve ek ödemeleri
  payable: number | null; // kazanç görünmüyorsa null
  approval: TimesheetApprovalDto;
  days: { day: string; paidMinutes: number }[]; // onaylanan şeyin gün gün hali
  paidLeaveDays: number; // o aya düşen yıllık izin; ücreti saatlere dahil değildir
}

export interface MyPayDto {
  hourlyRate: number;
  overtimeMultiplier: number;
  normal: number;
  overtime: number;
  night: number;
  weekend: number;
  holiday: number;
  total: number;
}

export interface PayVisibilityDto {
  showPayToStaff: boolean;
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
  // O ayın geçerli ek ödeme, avans ve kesintisi; payable = brüt + ek − avans − kesinti (brüt yoksa null).
  bonus?: number;
  advance?: number;
  deduction?: number;
  payable?: number | null;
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
  branchId: string;
  title: string;
  description: string | null;
  status: number; // backend numeric enum (0=ToDo,1=InProgress,2=Done)
  priority: number; // 0=Düşük,1=Orta,2=Yüksek,3=Acil
  category: number; // 0=Temizlik..5=Eğitim
  dueDate: string | null; // son gün (saat taşımaz)
  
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
  requiresPhoto: boolean; // yönetici istediyse fotoğrafsız tamamlanamaz
  photoUrl?: string | null; // son yüklenen fotoğrafın süreli bağlantısı
  reply?: string | null; // görevi yapanın cevabı
  replyByUserName?: string | null;
}

// -----------------------------------------------------------------------------
// Kontrol Listeleri (Checklists) Modülü (Gün 16)
// -----------------------------------------------------------------------------

export enum ChecklistType {
  Opening = 0, // Açılış
  Closing = 1, // Kapanış
  Custom = 2   // Gün içi
}

// Backend ChecklistItemDto: (id, text, sortOrder). orderIndex/checklistId YOK.
export interface ChecklistItemDto {
  id: string;
  text: string;
  sortOrder: number;
  kind: number; // 0 işaretle, 1 sayı yaz, 2 fotoğraf
  unit: string | null;
  min: number | null; // sayı maddesinin sınırı; işletme yazar
  max: number | null;
}

export type ChecklistItemInput = { text: string; kind: number; unit: string | null; min: number | null; max: number | null };

// Oluşturma/güncelleme gövdesi.
export interface ChecklistInput {
  name: string;
  type: number;
  items: ChecklistItemInput[];
  days: number;
  branchId: string | null;
  positionId: string | null;
  dueTime: string | null; // "HH:mm:ss"
  notifyMissed: boolean;
  inLogbook: boolean;
}

export interface ChecklistDto {
  id: string;
  type: ChecklistType;
  name: string;
  isActive: boolean;
  items: ChecklistItemDto[];
  days: number; // 0. bit Pazartesi … 6. bit Pazar; 0 = elle başlatılır
  branchId: string | null; // null = bütün şubeler
  branchName: string | null;
  positionId: string | null; // null = bütün pozisyonlar
  positionName: string | null;
  dueTime: string | null;
  notifyMissed: boolean;
  inLogbook: boolean; // hijyen defterinde görünür
  canEdit: boolean; // ortak listeyi yalnız bütün şubelere bakan değiştirir
}

// Vardiyam gereği bana düşen, bitmemiş liste (GET /api/checklistruns/mine).
export interface MyChecklistDto {
  runId: string;
  name: string;
  type: ChecklistType;
  branchName: string;
  dueAt: string;
  done: number;
  total: number;
}

// Run LİSTE ucu hafif özet döner (madde YOK). "Bugün açılış yapıldı mı?" sorusu için.
// Maddeler ayrı detay ucunda (GetChecklistRun → ChecklistRunDto).
export interface ChecklistRunSummaryDto {
  id: string;
  checklistName: string;
  type: ChecklistType;
  runDate: string;
  completedAt: string | null;
  checkedCount: number; // yapılamayanlar dahil
  totalCount: number;
  checklistId: string;
  dueAt: string | null; // vardiyaya bağlı değilse null
  outCount: number; // son ölçümü sınır dışında kalan madde sayısı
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
  kind: number; // 0 işaretle, 1 sayı yaz, 2 fotoğraf
  unit: string | null;
  value: number | null;
  isSkipped: boolean; // yapılamadı; nedeni note'ta
  min: number | null;
  max: number | null;
  readings: ChecklistReadingDto[]; // bütün ölçümler, eskiden yeniye
  comment: string | null; // personelin notu (note ise "yapılamadı" nedeni)
  commentByUserName: string | null;
}

// Tek ölçüm: silinmez, değeri değişmez. correction: sınır dışıysa ne yapıldığı.
export interface ChecklistReadingDto {
  value: number;
  isOut: boolean;
  correction: string | null;
  byName: string | null;
  at: string;
}

// Hijyen defteri dökümü (GET /api/checklistruns/logbook).
export interface LogbookItemDto {
  text: string;
  kind: number;
  unit: string | null;
  min: number | null;
  max: number | null;
  isChecked: boolean;
  isSkipped: boolean;
  note: string | null;
  byName: string | null;
  at: string | null;
  photoCount: number;
  readings: ChecklistReadingDto[];
}

export interface LogbookRunDto {
  runId: string;
  checklistId: string;
  name: string;
  type: ChecklistType;
  day: string;
  completedAt: string | null;
  items: LogbookItemDto[];
}

export interface LogbookDto {
  businessName: string;
  branchName: string;
  branchAddress: string | null;
  runs: LogbookRunDto[];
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
  dueAt: string | null;
  assignees: { userId: string; fullName: string }[];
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
  category: NoteCategory;
  subject: string | null; // arızada cihaz, biten üründe ürün
  managersOnly: boolean;
  resolvedAt: string | null;
  resolvedByName: string | null;
  task: NoteTaskDto | null; // nottan açılan görev
  readByMe: boolean;
  readers: string[]; // yalnız yazana ve kıdemli/yöneticiye dolu gelir
}

export enum NoteCategory {
  Handover = 0,
  Equipment = 1,
  Supply = 2,
  Customer = 3,
  Incident = 4,
}

export interface NoteTaskDto {
  id: string;
  title: string;
  status: number;
  assignee: string | null;
  dueDate: string | null;
}

export interface NoteSubjectDto {
  subject: string;
  count: number;
  lastDate: string;
  isOpen: boolean;
}

export interface DaySummaryDto {
  shiftCount: number;
  openShiftCount: number;
  plannedHours: number;
  hasClock: boolean; // o gün hiç giriş kaydı yoksa kimse eksik sayılmaz
  workedHours: number;
  insideCount: number;
  late: { name: string; minutes: number }[];
  notClockedIn: string[];
  notClockedOut: string[];
  brokenClocks: string[]; // giriş–çıkış arası inandırıcı değil, toplama girmez
  checklistDone: number;
  checklistTotal: number;
  unfinishedChecklists: string[];
  outReadings: number;
  uncorrectedReadings: number;
  tasksDone: number;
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
  updatedAt: string | null; // düzenlendiyse
  canEdit: boolean; // düzenle ve sil
  workDay: string | null; // yyyy-MM-dd: yalnız o gün çalışanlara gitti
  recipientCount: number; // yazan hariç; okuma kaydından önceki duyuruda 0
  readCount: number;
  unread: boolean; // bana geldi, henüz açmadım
}

/** Duyuru kime: bütün şube, bir rol ya da bugün/yarın çalışanlar (0/1). */
export interface AnnouncementTarget {
  targetRole: number | null;
  workday: 0 | 1 | null;
}

export interface AnnouncementAudienceDto {
  names: string[]; // yazan hariç
  unreached: string[]; // hesabı olmadığı için göremeyecekler
}

export interface AnnouncementReaderDto {
  fullName: string;
  readAt: string | null;
}

// Sık verilen görevin kişisiz, tarihsiz kopyası (işletmenin ortak listesi).
export interface FavoriteTaskDto {
  id: string;
  title: string;
  description: string | null;
  priority: number;
  category: number;
  requiresPhoto: boolean;
  assignedPositionId: string | null;
  assignedPositionName: string | null;
}

// ── Günü kapat ──
export type DayCloseKey = "openClocks" | "pendingClocks" | "noShows" | "checklists" | "tasks" | "notes" | "tomorrow";

export interface DayCloseItem {
  key: DayCloseKey;
  count: number; // gerçek sayı; rows en çok 20
  ok: boolean;
  rows: { id: string | null; text: string; detail: string | null }[];
  // yalnız "tomorrow"
  published?: boolean | null;
  draftCount?: number | null;
  openShiftCount?: number | null;
  firstStart?: string | null; // "HH:mm"
  people?: number | null;
}

export interface DayCloseDto {
  date: string;
  isToday: boolean;
  canClose: boolean;
  openCount: number; // yarının çizelgesi sayılmaz
  closed: {
    id: string;
    byName: string | null;
    at: string;
    note: string | null;
    carriedCount: number;
    openCount: number;
    canReopen: boolean;
    items: DayCloseItem[];
  } | null;
  items: DayCloseItem[];
}

export interface DayCloseHistoryDto {
  date: string;
  closed: boolean;
  id: string | null;
  byName: string | null;
  at: string | null;
  openCount: number | null;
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
  positionColor: string | null;
  askedByMe: boolean; // almak istedim, yönetici onayı bekliyor
}

// Havuza bıraktığım, henüz alınmamış vardiya (GET /api/shift-pool/mine).
export interface MyPoolOfferDto {
  shiftId: string;
  branchName: string;
  positionName: string;
  startTime: string; // ISO
  endTime: string; // ISO
  awaitingApproval: boolean; // yönetici onaylayınca havuza düşer
  note: string | null; // bırakırken yazdığım açıklama
  positionColor: string | null;
}

// Personelin havuz için bilmesi gerekenler (GET /api/shift-pool/state).
export interface ShiftPoolStateDto {
  closed: boolean;
  needsApproval: boolean;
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
  // Yalnız birden çok şubesi olanda dolu. Metin şubeyi zaten söylüyorsa ad gelmez.
  branchId: string | null;
  branchName: string | null;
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
  warnings: string[]; // onaylanırsa doğacak kanun uyarıları
  note: string | null; // talebi açanın açıklaması
  offeredBy: string | null; // alma talebinde: vardiyayı havuza bırakan
  offerNote: string | null;
  positionColor: string | null;
}

// Çizelgenin kanun denetimi (GET /api/shifts/compliance). rule: lib/labor-rules.ts.
export interface ScheduleIssueDto {
  userId: string;
  userFullName: string;
  rule: number;
  period: string; // yyyy-MM-dd: uyarının günü ya da haftası
  value: number;
  message: string;
  isLimit: boolean; // false → yalnız fazla mesai bilgisi
  needsReason: boolean; // işletme sıkı denetimi seçtiyse sınır aşımı gerekçe ister
  blocksPublish: boolean; // gerekçe yazılmadan taslaklar yayınlanamaz
  reason: string | null;
  reasonBy: string | null;
  shiftIds: string[]; // çizelgede işaretlenecek vardiyalar
}

// Kanun denetiminin sıkılığı (GET/PUT /api/shifts/compliance/settings).
export interface LaborCheckSettingsDto {
  mode: number; // 0 kapalı, 1 yalnız bilgi, 2 gerekçe zorunlu
  toleranceMinutes: number;
  disabledRules: number[];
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
  positionColor: string | null;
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
  warnings: string[]; // onaylanırsa doğacak kanun uyarıları (yalnız yönetici listesinde dolu)
}

export interface TradeColleagueDto {
  id: string;
  fullName: string;
  positionName: string | null;
}

// Yerine bul: aday listesi (GET /api/shift-cover/{shiftId}). group: 0 uygun, 1 olabilir, 2 gelemez.
// answer: null sorulmadı, 0 yanıt bekleniyor, 2 gelemiyor.
export interface CoverCandidateDto {
  userId: string;
  fullName: string;
  positionName: string | null;
  group: number;
  notes: string[];
  weekHours: number;
  weekHoursAfter: number;
  canAsk: boolean;
  answer: number | null;
}

export interface CoverDto {
  shiftId: string;
  startTime: string;
  endTime: string;
  positionName: string;
  currentUserName: string | null;
  askBlocked: string | null; // neden ekibe sorulamıyor; null = sorulabilir
  canAssign: boolean;
  isOpen: boolean;
  note: string | null;
  candidates: CoverCandidateDto[];
}

export interface OpenCoverDto {
  shiftId: string;
  startTime: string;
  asked: number;
  waiting: number;
}

// Personele sorulan, hâlâ açık vardiya (GET /api/shift-cover/mine).
export interface MyCoverOfferDto {
  id: string;
  branchName: string;
  positionName: string;
  positionColor: string | null;
  startTime: string;
  endTime: string;
  note: string | null;
}

// Kayıtlı hafta şablonu (GET /api/schedule-templates?branchId=).
export interface ScheduleTemplateDto {
  id: string;
  name: string;
  shiftCount: number;
  personCount: number;
  openCount: number;
  hours: number;
}

export interface CopyWeekResultDto {
  copied: number;
  skipped: number;
  reasons: string[];
  warnings: string[];
  shiftIds: string[]; // eklenenler; "Geri al" bunları siler
}

// ── Kolay kurulum (/api/setup, /api/staff/bulk) ──

// Ana sayfadaki "Başlangıç" kartı; adımlar gerçek kayıtlardan okunur. draftWeek: yayın bekleyen ilk haftanın Pazartesi'si.
export interface SetupGuideDto {
  show: boolean;
  team: boolean;
  checklists: boolean;
  week: boolean;
  published: boolean;
  clockIn: boolean;
  draftWeek: string | null;
  opens: string; // işletmenin alanının saatleri, "HH:mm"; ikisi eşitse 24 saat açık
  closes: string;
}

// ── Sektöre göre hazır kurulum (/api/setup/sector) ──
export interface SectorPackDto {
  type: number; // BusinessType
  name: string;
  note: string | null;
  opens: string;
  closes: string;
  positions: { name: string; colorCode: string | null; exists: boolean }[];
  lists: {
    name: string;
    type: number; // ChecklistType
    position: string | null; // paketteki pozisyon adı; null = herkes
    days: number;
    inLogbook: boolean;
    items: ChecklistItemInput[];
    exists: boolean;
  }[];
  tasks: { title: string; category: number; position: string | null; exists: boolean }[];
  cards: { title: string; day: number | null; steps: string[]; neededOnShift: boolean; position: string | null; exists: boolean }[];
}

export interface SectorApplyInput {
  type: number;
  positions: string[];
  lists: string[];
  tasks: string[];
  cards: string[];
}

// Gerçekten eklenen sayılar.
export interface SectorApplyResult {
  positions: number;
  lists: number;
  tasks: number;
  cards: number;
}

export const StaffRowOutcome = { Invited: 0, MailFailed: 1, Rejected: 2, Added: 3 } as const; // Added: eklendi, e-postası yok, davet gitmedi

export interface StaffRowResult {
  outcome: number; // StaffRowOutcome
  message: string | null;
}

// ── Vardiya nabzı ve takdir (/api/pulse) ──

// Son vardiyanın sorusu; cevap verildiyse score dolu. managers/owners: cevabı görecek kişiler.
export interface MyPulseDto {
  timeClockId: string;
  workDate: string;
  branchName: string;
  managers: string[];
  owners: string[];
  score: number | null;
  comment: string | null;
  ownerOnly: boolean;
}

export interface PulseReasonDto {
  shiftCount: number;
  openShiftCount: number;
  missing: string[];
  lateCount: number;
}

export interface PulseAnswerDto {
  id: string;
  userId: string;
  name: string;
  workDate: string;
  score: number;
  comment: string | null;
  ownerOnly: boolean;
}

export interface ThanksDto {
  id: string;
  toUserId: string;
  toName: string;
  fromName: string;
  workDate: string;
  message: string;
  createdAt: string;
}

export interface PulseMemberDto {
  userId: string;
  name: string;
  shiftCount: number; // o hafta bitirdiği vardiya
  lastWorkDate: string | null;
  lastThankedAt: string | null;
}

export interface PulseWeekDto {
  enabled: boolean;
  weekStart: string;
  average: number | null;
  previousAverage: number | null;
  shiftCount: number;
  days: { date: string; average: number; count: number; reason: PulseReasonDto | null }[];
  answers: PulseAnswerDto[];
  watch: { userId: string; name: string; scores: number[] }[];
  thanks: ThanksDto[];
  team: PulseMemberDto[];
}

export interface PulseSettingsDto {
  pulseEnabled: boolean;
  thanksReminder: boolean;
}

// ── Eğitim kartları ve beceri tablosu (/api/training) ──

export interface TrainingPhotoDto {
  id: string;
  url: string;
}

export interface TrainingCardDto {
  id: string;
  branchId: string | null; // null → bütün şubeler
  positionId: string | null; // null → herkes öğrenir
  positionName: string | null;
  title: string;
  steps: string[];
  videoUrl: string | null;
  day: number | null; // ilk iki haftanın kaçıncı günü
  neededOnShift: boolean; // çizelgede her an bilen biri aransın
  photos: TrainingPhotoDto[];
}

export interface TrainingMarkDto {
  cardId: string;
  readyAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
}

export interface TrainingPersonDto {
  userId: string;
  name: string;
  positionId: string | null;
  positionName: string | null;
  startedOn: string; // yyyy-MM-dd
  canMark: boolean;
  marks: TrainingMarkDto[];
}

export interface TrainingBoardDto {
  cards: TrainingCardDto[];
  people: TrainingPersonDto[];
}

export interface MyTrainingDto {
  dayNo: number;
  cards: { card: TrainingCardDto; readyAt: string | null; approvedAt: string | null; approvedBy: string | null }[];
  waiting: { cardId: string; cardTitle: string; userId: string; name: string; readyAt: string }[];
}

export interface SaveTrainingCardInput {
  id: string | null;
  branchId: string | null;
  positionId: string | null;
  title: string;
  steps: string[];
  videoUrl: string | null;
  day: number | null;
  neededOnShift: boolean;
}

export interface SkillGapDto {
  cardId: string;
  title: string;
  knownBy: string[]; // boşsa henüz kimse işaretlenmemiş
  gaps: { start: string; end: string; onShift: string[] }[];
}

// ── Personel belge takibi (/api/documents): durum, son tarih ve dosyalar tek kayıtta ──

export const DocumentState = { Missing: 0, Ok: 1, Expiring: 2, Expired: 3, Pending: 4 } as const;
export const DocumentFileStatus = { Accepted: 0, Pending: 1, Rejected: 2 } as const;

export interface DocumentTypeDto {
  id: string;
  name: string;
  positionId: string | null; // null → herkesten istenir
  positionName: string | null;
  hasExpiry: boolean;
  warnOnSchedule: boolean;
  fileCount: number; // silme onayında yazar
}

export interface DocumentStateDto {
  id: string | null; // kayıt yoksa null
  typeId: string | null; // null → listede olmayan "başka belge"
  name: string;
  state: number; // DocumentState
  expiresOn: string | null; // yyyy-MM-dd
  onPaper: boolean; // elden alındı
  pending: boolean; // bakılmayı bekleyen dosyası var
  fileCount: number;
  hasExpiry: boolean;
}

export interface DocumentFileDto {
  id: string;
  name: string;
  contentType: string;
  size: number;
  uploadedAt: string;
  uploadedByName: string | null;
  status: number; // DocumentFileStatus
  proposedExpiresOn: string | null;
  rejectNote: string | null;
}

export type DocumentDetailDto = DocumentStateDto & { files: DocumentFileDto[]; previous?: DocumentFileDto[] };

export interface PersonDocumentsDto {
  userId: string;
  canEdit: boolean;
  documents: DocumentDetailDto[];
}

export interface DocumentPersonDto {
  userId: string;
  name: string;
  positionName: string | null;
  documents: DocumentStateDto[];
}

export interface DocumentBoardDto {
  types: DocumentTypeDto[];
  people: DocumentPersonDto[];
}

// ── Kişi sayfası: ayrıntı ve işe giriş / çıkış listesi ──

export type StaffDetailDto = StaffDto & {
  employmentStartDate: string | null;
  employmentEndDate: string | null;
  phoneNumber?: string | null;
};

export const StaffListKind = { Entry: 0, Exit: 1 } as const;

export interface StaffListStepDto {
  id: string | null; // otomatik satırda yok
  title: string;
  note: string | null;
  done: boolean;
  doneAt: string | null;
  doneByName: string | null;
  auto: boolean;
  target: "info" | "documents" | "payroll" | null;
}

export interface StaffListDto {
  id: string;
  kind: number; // StaffListKind
  startedAt: string;
  closedAt: string | null;
  closedByName: string | null;
  leavingOn: string | null; // yyyy-MM-dd
  steps: StaffListStepDto[];
}

export interface StaffListsDto {
  open: StaffListDto | null;
  closed: StaffListDto[];
}

export interface ListTemplateDto {
  items: { id: string | null; title: string; note: string | null }[];
  isSuggested: boolean;
}

export interface ScheduleDocumentDto {
  typeId: string;
  name: string;
  people: string[];
}

// ── Bahşiş paylaşımı (/api/tips): tek havuz, saat × puan ──
export interface TipShareDto {
  userId: string;
  name: string;
  hours: number;
  points: number;
  amount: number;
  isAdjusted: boolean; // saat ya da puan elle değiştirildi
}

export interface TipPoolDto {
  id: string;
  from: string; // yyyy-mm-dd
  to: string; // dahil
  amount: number;
  createdAt: string;
  createdBy: string;
  paidAt: string | null;
  shares: TipShareDto[];
}

export interface TipPositionDto {
  id: string;
  name: string;
  points: number;
}

export interface TipBoardDto {
  pools: TipPoolDto[];
  positions: TipPositionDto[];
}

export interface TipPersonDto {
  userId: string;
  name: string;
  positionName: string | null;
  hours: number;
  points: number;
}

export interface TipPreviewDto {
  people: TipPersonDto[];
  openClocks: string[]; // çıkışı eksik olduğu için saati sayılmayanlar
  overlaps: { from: string; to: string; amount: number }[];
}

export interface MyTipDto {
  id: string;
  branchName: string;
  from: string;
  to: string;
  poolAmount: number;
  peopleCount: number;
  totalWeight: number;
  hours: number;
  points: number;
  amount: number;
  isAdjusted: boolean;
  paidAt: string | null;
}

// ── Ay sonu: avans ve ek ödeme ──
export const PayKind = { Advance: 0, Deduction: 1, Bonus: 2 } as const;
export type PayKind = (typeof PayKind)[keyof typeof PayKind];
export const PayStatus = { Requested: 0, Active: 1, Rejected: 2, Cancelled: 3 } as const;
export type PayStatus = (typeof PayStatus)[keyof typeof PayStatus];

export interface MyPayItemDto {
  id: string;
  kind: PayKind;
  amount: number;
  month: string; // ayın ilk günü
  givenOn: string;
  note: string | null;
  status: PayStatus;
  decisionNote: string | null;
  partNo: number;
  partCount: number;
  title: string | null; // yalnız ek ödemede
}

export interface ExpenseDto {
  id: string;
  title: string;
  amount: number;
  spentOn: string;
  branchId: string | null; // null = bütün işletme
  branchName: string | null;
  note: string | null;
  createdBy: string | null;
  cancelled: boolean;
  createdAt: string;
}

export interface PayItemDto extends MyPayItemDto {
  userId: string;
  fullName: string;
  byStaff: boolean;
  decidedBy: string | null;
  decidedAt: string | null;
  groupId: string | null;
  monthClosed: boolean;
  createdAt: string;
}

export interface PayItemsDto {
  month: string;
  canEdit: boolean;
  items: PayItemDto[]; // seçili ayın kalemleri ve (hangi ayda olursa olsun) bekleyen talepler
  paidLeaves: { userId: string; days: number }[];
}

export interface MyPayItemsDto {
  allowRequests: boolean;
  pending: MyPayItemDto | null;
  items: MyPayItemDto[];
}

export interface AdvanceSettingsDto {
  allowAdvanceRequests: boolean;
}

// ── Ay sonu: puantaj cetveli ──
export const TimesheetState = { NotSent: 0, Waiting: 1, Approved: 2, Disputed: 3, Outdated: 4 } as const;
export type TimesheetState = (typeof TimesheetState)[keyof typeof TimesheetState];
export const TimesheetFlag = { None: 0, MissingOut: 1, Pending: 2, Absent: 3, Disputed: 4, LeaveClash: 5, MissedShift: 6, Unplanned: 7 } as const;
export type TimesheetFlag = (typeof TimesheetFlag)[keyof typeof TimesheetFlag];
export const HolidayKind = { None: 0, Half: 1, Full: 2 } as const;
export type HolidayKind = (typeof HolidayKind)[keyof typeof HolidayKind];

export interface TimesheetApprovalDto {
  id: string | null;
  state: TimesheetState;
  sentAt: string | null;
  respondedAt: string | null;
  note: string | null;
  disputedDay: string | null;
}

export interface TimesheetCellDto {
  date: string;
  minutes: number;
  breakMinutes: number;
  firstIn: string | null;
  lastOut: string | null;
  leave: TimeOffType | null;
  flag: TimesheetFlag;
  /** Ondalık saat; günlerin toplamı ay toplamına birebir eşittir. */
  hours: number;
  away: boolean; // izinli ama türü bakana kapalı
}

export interface TimesheetPersonDto {
  userId: string;
  fullName: string;
  positionName: string | null;
  cells: TimesheetCellDto[];
  workedDays: number;
  totalHours: number;
  normalHours: number | null; // saatlerin bir kısmı kapsam dışındaysa null
  overtimeHours: number | null;
  holidayDays: number;
  annualLeaveDays: number;
  sickDays: number;
  unpaidDays: number;
  excuseDays: number;
  awayDays: number; // türü bakana kapalı izin günleri
  absentDays: number;
  isClosed: boolean;
  approval: TimesheetApprovalDto;
  canSend: boolean;
  employmentStartDate: string | null;
  employmentEndDate: string | null;
  payrollCode: string | null;
  weeklyRestDay: number | null; // 0=Pazar..6, null=değişken
  branchNames: string[];
  branchHours: { name: string; hours: number }[]; // yalnız birden çok şubede çalışanda dolu
}

// Bakılması gereken tek gün: açık kayıt, itiraz ya da uyarı.
export interface TimesheetOpenDto {
  userId: string;
  fullName: string;
  date: string | null; // null: itiraz ayın geneline
  flag: TimesheetFlag;
  checkIn: string | null;
  checkOut: string | null;
  branchId: string | null; // null: bakanın yetkisi dışındaki şube
}

export interface TimesheetDto {
  month: string;
  from: string;
  to: string;
  businessName: string;
  branchName: string | null;
  days: { date: string; dayOfWeek: number; holiday: HolidayKind }[];
  people: TimesheetPersonDto[];
  draft: string | null; // "Taslak: 3 açık kayıt var"; null: kesin
  open: TimesheetOpenDto[];
  preparedBy: string;
  preparedAt: string; // duvar saati
  scopeNote: string | null; // hangi şubelerin saatleri; tek şubede null
  notices: TimesheetOpenDto[]; // çıktıyı taslak yapmayan, bakılması iyi olan günler
  seesLeaveType: boolean;
  seesSick: boolean;
}

export interface MonthReadinessDto {
  month: string;
  missingOut: { userId: string; fullName: string; days: string[] }[];
  pendingClock: { userId: string; fullName: string; days: string[] }[];
  overtimeWaiting: { weeks: number; people: string[] };
  noRate: string[];
  advanceRequests: number;
  approvals: { total: number; approved: number; waiting: number; disputed: number; notSent: number; outdated: number };
  businessName: string;
}

// ── Ay sonu: yıllık izin bakiyesi ──
export interface LeaveBalanceDto {
  userId: string;
  fullName: string;
  positionName: string | null;
  employmentStartDate: string | null;
  leaveMinimumTwenty: boolean;
  weeklyRestDay: number | null; // 0=Pazar..6, null=değişken
  hasOpening: boolean;
  openingDate: string | null;
  openingDays: number | null;
  remaining: number | null;
  usedThisLeaveYear: number;
  planned: number;
  nextDate: string | null;
  nextDays: number | null;
  canEdit: boolean;
}

export const LeaveKind = { Opening: 0, Entitlement: 1, Leave: 2, Adjustment: 3 } as const;
export type LeaveKind = (typeof LeaveKind)[keyof typeof LeaveKind];

export interface LeaveCardDto {
  businessName: string;
  userId: string;
  fullName: string;
  positionName: string | null;
  employmentStartDate: string | null;
  leaveMinimumTwenty: boolean;
  weeklyRestDay: number | null;
  remaining: number | null;
  movements: {
    kind: LeaveKind;
    date: string;
    days: number; // işaretli
    balance: number; // yürüyen bakiye
    year: number | null; // kaçıncı yılın hakkı
    startDate: string | null;
    endDate: string | null;
    timeOffRequestId: string | null;
    entryId: string | null;
    note: string | null;
    addedBy: string | null;
  }[];
}

export interface TimeOffPreviewDto {
  days: number;
  remaining: number | null;
  remainingAfter: number | null;
  sameDays: { fullName: string; startDate: string; endDate: string }[] | null;
  shiftCount: number | null;
}

export interface MyLeaveDto {
  remaining: number | null;
  planned: number;
  nextDate: string | null;
  nextDays: number | null;
  hasSetup: boolean;
}

// ── Stok ve sipariş (/api/stock) ──

export const StockState = { Unknown: 0, Ok: 1, Low: 2, Out: 3 } as const;
export type StockState = (typeof StockState)[keyof typeof StockState];

export const StockMovementKind = { Count: 0, Received: 1, Waste: 2 } as const;
export type StockMovementKind = (typeof StockMovementKind)[keyof typeof StockMovementKind];

export const StockOrderStatus = { Draft: 0, Sent: 1, Partial: 2, Received: 3, Cancelled: 4 } as const;
export type StockOrderStatus = (typeof StockOrderStatus)[keyof typeof StockOrderStatus];

export interface StockItemDto {
  id: string;
  name: string;
  group: string | null; // depodaki yeri
  unit: string; // bütün miktarlar bu birimdedir
  packName: string | null; // koliyle alınıyorsa "koli"
  packSize: number | null;
  supplierId: string | null;
  minLevel: number; // buna inince azaldı; 0: uyarma
  parLevel: number; // sipariş buraya tamamlar; 0: öneri yok
  onHand: number | null; // null: hiç sayılmadı
  countedAt: string | null;
  countedBy: string | null;
  onOrder: number; // yolda olan
  suggested: number;
  state: StockState;
  reportedOut: boolean; // ekip vardiya defterine bitti yazdı
}

export interface SupplierDto {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  deliveryDays: number; // 0. bit Pazartesi; 0: belli değil
  note: string | null;
}

export interface StockOrderLineDto {
  id: string;
  itemId: string;
  name: string;
  unit: string;
  packName: string | null;
  packSize: number | null;
  quantity: number;
  received: number;
}

export interface StockOrderDto {
  id: string;
  number: number;
  supplierId: string;
  supplierName: string;
  status: StockOrderStatus;
  expectedOn: string | null; // yyyy-MM-dd
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  sentAt: string | null;
  closedAt: string | null;
  receipts: number; // kaç kez mal işlendi
  lines: StockOrderLineDto[];
}

export interface StockBoardDto {
  items: StockItemDto[];
  suppliers: SupplierDto[];
  orders: StockOrderDto[];
}

export interface StockMovementDto {
  id: string;
  kind: StockMovementKind;
  delta: number;
  after: number;
  at: string;
  by: string | null;
  note: string | null;
  orderNumber: number | null;
}

export interface StockAttentionDto {
  low: string[];
  due: { id: string; supplierName: string; expectedOn: string }[];
}

export type SaveStockItemInput = Pick<StockItemDto, "name" | "group" | "unit" | "packName" | "packSize" | "supplierId" | "minLevel" | "parLevel" | "onHand"> & {
  id: string | null;
  branchId: string;
};
export type SaveSupplierInput = Omit<SupplierDto, "id"> & { id: string | null; branchId: string };
export interface SaveStockOrderInput {
  id: string | null;
  branchId: string;
  supplierId: string;
  lines: { itemId: string; quantity: number }[];
  expectedOn: string | null;
  note: string | null;
}
