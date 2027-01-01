import "server-only";
import { getToken } from "./session";
import type { PayrollFileDto } from "./payroll-file";
import { API_BASE_URL } from "./backend";
import type { AvailabilityDto, CommonTimeDto, PendingAvailabilityDto, BranchDto, ClockScreenDto, ClockRuleDto, DailyWorkDto, MeResponse, PositionDto, RoleDto, ProblemDetails, ScheduleIssueDto, ScheduleTemplateDto, SetupGuideDto, OpenCoverDto, MyCoverOfferDto, LaborCheckSettingsDto, ShiftDto, StaffDto, TaskItemDto, TeamScheduleDto, TimeOffRequestDto, TimeClockDto, OvertimeSettingsDto, OvertimeSummaryDto, OvertimeRecordDto, ChecklistDto, ChecklistRunDto, ChecklistRunSummaryDto, LogbookDto, MyChecklistDto, ShiftNoteDto, NoteSubjectDto, DaySummaryDto, AnnouncementDto, NotificationDto, ShiftPoolItemDto, ShiftPoolStateDto, MyPoolOfferDto, PendingShiftSwapDto, ShiftPoolSettingsDto, ShiftTradeDto, SubscriptionDto, TradeColleagueDto, MyPulseDto, PulseWeekDto, PulseSettingsDto, ThanksDto, TrainingBoardDto, MyTrainingDto, SkillGapDto, DocumentBoardDto, DocumentDetailDto, PersonDocumentsDto, StaffDetailDto, StaffListsDto, ScheduleDocumentDto, TipBoardDto, MyTipDto, MyHoursDto, PayVisibilityDto, ExpenseDto, PayItemsDto, MyPayItemsDto, AdvanceSettingsDto, TimesheetDto, MonthReadinessDto, LeaveBalanceDto, MyLeaveDto, FavoriteTaskDto, DayCloseDto, DayCloseHistoryDto, SectorPackDto, StockAttentionDto, StockBoardDto, StockOrderDto } from "./types";

// SUNUCU tarafı API istemcisi. Server component / route handler buradan .NET'i DOĞRUDAN
// çağırır (server-to-server → CORS YOK; backend'e dokunmadan). Token httpOnly cookie'den.

export class ApiError extends Error {
  constructor(
    public status: number,
    public problem: ProblemDetails | null,
    message: string,
  ) {
    super(message);
  }
}

// Token'lı temel istek. Oturum yoksa 401 fırlatır (çağıran login'e yönlendirir).
async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getToken();
  if (!token) throw new ApiError(401, null, "Oturum yok.");

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store", // auth'lu veri her zaman taze
  });

  if (!res.ok) {
    let problem: ProblemDetails | null = null;
    try {
      problem = (await res.json()) as ProblemDetails;
    } catch {
      // gövde JSON değilse yut
    }
    throw new ApiError(res.status, problem, problem?.title ?? `HTTP ${res.status}`);
  }

  // 204 vb. gövdesiz yanıtlar
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const getMe = () => apiFetch<MeResponse>("/api/auth/me");

export const getSubscription = () => apiFetch<SubscriptionDto>("/api/subscription");

export const getBranches = () => apiFetch<BranchDto[]>("/api/branches");

export const getClockScreens = (branchId: string) => apiFetch<ClockScreenDto[]>(`/api/clock-screens?branchId=${encodeURIComponent(branchId)}`);

export const getStaff = () => apiFetch<StaffDto[]>("/api/staff");

export const getRoles = () => apiFetch<RoleDto[]>("/api/roles"); // yalnız sahip

export const getPositions = () => apiFetch<PositionDto[]>("/api/positions");

export const getTasks = (branchId: string) =>
  apiFetch<TaskItemDto[]>(`/api/tasks?branchId=${branchId}`);

export const getChecklists = () => apiFetch<ChecklistDto[]>("/api/checklists");

// Backend tek gün filtresini fromDate=toDate ile yapar (runDate param'ı YOK SAYILIYORDU).
// Liste hafif özet döner (madde yok) → maddeler için getChecklistRun detayına gidilir.
export const getChecklistRuns = (branchId: string, date: string, toDate = date) =>
  apiFetch<ChecklistRunSummaryDto[]>(
    `/api/checklistruns?branchId=${branchId}&fromDate=${date}&toDate=${toDate}`);
export const getLogbook = (branchId: string, from: string, to: string) =>
  apiFetch<LogbookDto>(`/api/checklistruns/logbook?branchId=${branchId}&from=${from}&to=${to}`);
export const getMyChecklists = () => apiFetch<MyChecklistDto[]>("/api/checklistruns/mine");

// Tek çalıştırmanın tam detayı (maddeler + kim/ne zaman + kanıt fotoğrafları).
export const getChecklistRun = (runId: string) =>
  apiFetch<ChecklistRunDto>(`/api/checklistruns/${runId}`);

// Backend gün filtresini fromDate/toDate aralığıyla yapar; tek gün için iki uç aynıdır.
export const getShiftNotes = (branchId: string, fromDate: string, toDate = fromDate) =>
  apiFetch<ShiftNoteDto[]>(`/api/shiftnotes?branchId=${branchId}&fromDate=${fromDate}&toDate=${toDate}`);
// Hallolmamış arıza ve biten ürünler; günü geçse de listede kalır.
export const getOpenNotes = (branchId: string) =>
  apiFetch<ShiftNoteDto[]>(`/api/shiftnotes?branchId=${branchId}&openOnly=true`);
export const searchNotes = (branchId: string, filters: Record<string, string>) =>
  apiFetch<ShiftNoteDto[]>(`/api/shiftnotes?${new URLSearchParams({ branchId, ...filters })}`);
export const getNoteSubjects = (branchId: string, category: number) =>
  apiFetch<NoteSubjectDto[]>(`/api/shiftnotes/subjects?branchId=${branchId}&category=${category}`);
export const getDaySummary = (branchId: string, date: string) =>
  apiFetch<DaySummaryDto>(`/api/shiftnotes/summary?branchId=${branchId}&date=${date}`);

// ── Vardiya nabzı ve takdir ──
export const getMyPulse = async () => (await apiFetch<MyPulseDto | undefined>("/api/pulse/mine")) ?? null;
export const getMyThanks = () => apiFetch<ThanksDto[]>("/api/pulse/thanks/mine");
export const getPulseWeek = (branchId: string, weekStart: string) =>
  apiFetch<PulseWeekDto>(`/api/pulse/week?branchId=${branchId}&weekStart=${weekStart}`);
export const getTrainingBoard = (branchId: string) => apiFetch<TrainingBoardDto>(`/api/training?branchId=${branchId}`);
export const getStockBoard = (branchId: string) => apiFetch<StockBoardDto>(`/api/stock?branchId=${branchId}`);
export const getStockAttention = (branchId: string) => apiFetch<StockAttentionDto>(`/api/stock/attention?branchId=${branchId}`);
export const getStockOrder = (id: string) => apiFetch<StockOrderDto>(`/api/stock/orders/${encodeURIComponent(id)}`);
export const getMyTraining = () => apiFetch<MyTrainingDto>("/api/training/mine");
export const getSkillGaps = (branchId: string, from: string, to: string) =>
  apiFetch<SkillGapDto[]>(`/api/training/gaps?${new URLSearchParams({ branchId, from, to })}`);
export const getDocumentBoard = (branchId: string) => apiFetch<DocumentBoardDto>(`/api/documents?branchId=${branchId}`);
export const getMyDocuments = () => apiFetch<DocumentDetailDto[]>("/api/documents/mine");
export const getPersonDocuments = (userId: string) => apiFetch<PersonDocumentsDto>(`/api/documents/people/${userId}`);
export const getStaffDetail = (userId: string) => apiFetch<StaffDetailDto>(`/api/staff/${userId}`);
export const getStaffLists = (userId: string) => apiFetch<StaffListsDto>(`/api/staff/${userId}/lists`);
export const getScheduleDocuments = (branchId: string, from: string, to: string) =>
  apiFetch<ScheduleDocumentDto[]>(`/api/documents/schedule?${new URLSearchParams({ branchId, from, to })}`);
export const getTipBoard = (branchId: string) => apiFetch<TipBoardDto>(`/api/tips?branchId=${branchId}`);
export const getMyTips = () => apiFetch<MyTipDto[]>("/api/tips/mine");
export const getPulseSettings = () => apiFetch<PulseSettingsDto>("/api/pulse/settings");

export const getAnnouncements = (branchId: string) =>
  apiFetch<AnnouncementDto[]>(`/api/announcements?branchId=${branchId}`);

// Bana yönelik duyurular (personel ekranı).
export const getMyAnnouncements = () => apiFetch<AnnouncementDto[]>(`/api/announcements/mine`);

export const getNotifications = () =>
  apiFetch<NotificationDto[]>(`/api/notifications`);
export const markNotificationRead = (id: string) =>
  apiFetch<{ branchId: string | null }>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });

export function getShifts(branchId: string, rangeStartIso: string, rangeEndIso: string) {
  const qs = new URLSearchParams({
    branchId,
    rangeStart: rangeStartIso,
    rangeEnd: rangeEndIso,
  });
  return apiFetch<ShiftDto[]>(`/api/shifts?${qs.toString()}`);
}

export const getCommonTimes = (branchId: string, before: string) =>
  apiFetch<CommonTimeDto[]>(`/api/shifts/common-times?${new URLSearchParams({ branchId, before })}`);

export function getScheduleIssues(branchId: string, rangeStartIso: string, rangeEndIso: string) {
  const qs = new URLSearchParams({ branchId, rangeStart: rangeStartIso, rangeEnd: rangeEndIso });
  return apiFetch<ScheduleIssueDto[]>(`/api/shifts/compliance?${qs.toString()}`);
}

export const getOpenCovers = (branchId: string) => apiFetch<OpenCoverDto[]>(`/api/shift-cover/open?branchId=${branchId}`);
export const getMyCoverOffers = () => apiFetch<MyCoverOfferDto[]>("/api/shift-cover/mine");
export const getSetupGuide = () => apiFetch<SetupGuideDto>("/api/setup");
export const getSectorPack = () => apiFetch<SectorPackDto>("/api/setup/sector");
export const getPublishReminder = () => apiFetch<{ days: number }>("/api/shifts/publish-reminder");
export const getScheduleTemplates = (branchId: string) =>
  apiFetch<ScheduleTemplateDto[]>(`/api/schedule-templates?branchId=${branchId}`);
export const getLaborCheckSettings = () => apiFetch<LaborCheckSettingsDto>("/api/shifts/compliance/settings");

// ── Staff self-read (JWT userId ile handler'da sınırlı; Owner/Manager listelerinden AYRI) ──

// Staff'ın kendi vardiyaları — GET /api/shifts/mine (yalnızca çağıranın vardiyaları).
export const getMyShifts = (rangeStartIso: string, rangeEndIso: string) => {
  const qs = new URLSearchParams({ rangeStart: rangeStartIso, rangeEnd: rangeEndIso });
  return apiFetch<ShiftDto[]>(`/api/shifts/mine?${qs.toString()}`);
};

// Personelin çalıştığı şubenin yayınlanmış haftası, ekibin tamamı.
export const getTeamSchedule = (branchId: string, rangeStartIso: string, rangeEndIso: string) => {
  const qs = new URLSearchParams({ branchId, rangeStart: rangeStartIso, rangeEnd: rangeEndIso });
  return apiFetch<TeamScheduleDto>(`/api/shifts/team?${qs.toString()}`);
};

// Staff'a atanmış görevler — GET /api/tasks/mine. status opsiyonel (0/1/2).
export const getMyTasks = (status?: number) => {
  const qs = status !== undefined ? `?status=${status}` : "";
  return apiFetch<TaskItemDto[]>(`/api/tasks/mine${qs}`);
};

// Vardiya havuzu — GET /api/shift-pool (caller'ın pozisyon+şubesine göre; param yok).
// Yönetici onay kuyruğu (Owner/Manager): bekleyen havuz talepleri.
export const getPendingShiftSwaps = () => apiFetch<PendingShiftSwapDto[]>(`/api/shift-pool/pending`);
export const getShiftPoolSettings = () => apiFetch<ShiftPoolSettingsDto>(`/api/shift-pool-settings`);
// Takas: benim açtığım/bana gelen talepler, seçilebilir meslektaşlar, yönetici onay kuyruğu.
export const getMyShiftTrades = () => apiFetch<ShiftTradeDto[]>(`/api/shift-trades/mine`);
export const getTradeColleagues = () => apiFetch<TradeColleagueDto[]>(`/api/shift-trades/colleagues`);
export const getPendingShiftTrades = () => apiFetch<ShiftTradeDto[]>(`/api/shift-trades/pending`);
export const getMyPoolOffers = () => apiFetch<MyPoolOfferDto[]>(`/api/shift-pool/mine`);
export const getShiftPool = () => apiFetch<ShiftPoolItemDto[]>(`/api/shift-pool`);
// Okunamazsa havuz açık ve onaysız sayılır; asıl kuralı her istekte sunucu uygular.
export const getShiftPoolState = () =>
  apiFetch<ShiftPoolStateDto>(`/api/shift-pool/state`).catch(() => ({ closed: false, needsApproval: false }));

// Staff'ın kendi puantaj kayıtları — GET /api/timeclocks/mine (açık kayıt + geçmiş).
export const getClockRule = () => apiFetch<ClockRuleDto>("/api/timeclocks/rule");
export const getDailyWork = () => apiFetch<DailyWorkDto>("/api/account/daily-work");
// withOpen: aralıktan önce açılıp çıkışı unutulmuş ya da karar bekleyen kayıt da gelir.
const clockRange = (from: string, to: string, withOpen: boolean) =>
  `from=${from}T00:00:00Z&to=${to}T23:59:59Z${withOpen ? "&withOpen=true" : ""}`;
export const getMyTimeClocks = (from: string, to: string, withOpen = false) =>
  apiFetch<TimeClockDto[]>(`/api/timeclocks/mine?${clockRange(from, to, withOpen)}`);

// Backend controller'ı AvailabilitiesController → route api/availabilities (çoğul).
export const getMyAvailabilities = () => apiFetch<AvailabilityDto[]>(`/api/availabilities/mine`);
export const getPendingAvailabilities = () => apiFetch<PendingAvailabilityDto[]>(`/api/availabilities/pending`);
// Yalnız ONAYLI kayıtlar döner.
export const getAvailabilities = (userId?: string) => {
  const qs = userId ? `?userId=${userId}` : "";
  return apiFetch<AvailabilityDto[]>(`/api/availabilities${qs}`);
};

/** Bir kişinin izinleri. Yalnız sahip ve yönetici okuyabilir. */
export const getTimeOffOf = (userId: string) => apiFetch<TimeOffRequestDto[]>(`/api/timeoffrequests?userId=${userId}`);
export const getTimeOffRequests = () => apiFetch<TimeOffRequestDto[]>("/api/timeoffrequests/pending");

export const getApprovedTimeOff = (from: string, to: string) =>
  apiFetch<TimeOffRequestDto[]>(`/api/timeoffrequests/approved?from=${from}&to=${to}`);
// İzinler sayfası: sonuçlanmış talepler (onaylanan, reddedilen, iptal edilen).
export const getDecidedTimeOff = (from: string, to: string) =>
  apiFetch<TimeOffRequestDto[]>(`/api/timeoffrequests/approved?from=${from}&to=${to}&withClosed=true`);
// Staff'ın kendi izin geçmişi — /mine (her yetkili çağırabilir, token'dan userId).
export const getMyTimeOffRequests = () => apiFetch<TimeOffRequestDto[]>("/api/timeoffrequests/mine");

// Puantaj ekranı: reddedilen girişler de gelir (saatlere sayılmaz).
export const getTimeClocks = (branchId: string, from: string, to: string, withOpen = false) =>
  apiFetch<TimeClockDto[]>(`/api/timeclocks?branchId=${branchId}&${clockRange(from, to, withOpen)}&withRejected=true`);
// Kod okutulmadan yapılmış, karar bekleyen giriş-çıkışlar (tarihten bağımsız).
export const getClockRequests = (branchId: string) => apiFetch<TimeClockDto[]>(`/api/timeclocks?branchId=${branchId}&pending=true`);

export const getOvertimeSettings = () => apiFetch<OvertimeSettingsDto>("/api/overtime-settings");

// Backend tek personelin özetini döner (userId ZORUNLU; boşsa 400). Tek obje.
export const getOvertimeSummary = (userId: string, from: string, to: string) => {
  const qs = new URLSearchParams({ userId, from, to });
  return apiFetch<OvertimeSummaryDto>(`/api/overtime/summary?${qs.toString()}`);
};

// Kendi ayım (?month=yyyy-MM). Kimlik token'dan.
export const getMyHours = (month: string) => apiFetch<MyHoursDto>(`/api/overtime/mine?month=${month}-01`);
export const getPayVisibility = () => apiFetch<PayVisibilityDto>("/api/overtime/pay-visibility");

export const getOvertimeRecords = (userId?: string, from?: string, to?: string) => {
  const qs = new URLSearchParams();
  if (userId) qs.set("userId", userId);
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  return apiFetch<OvertimeRecordDto[]>(`/api/overtime/records?${qs.toString()}`);
};

// ── Ay sonu (month: "yyyy-MM") ──
export const getReadiness = (month: string) => apiFetch<MonthReadinessDto>(`/api/overtime/readiness?month=${month}-01`);
export const getPayItems = (month: string) => apiFetch<PayItemsDto>(`/api/pay-items?month=${month}-01`);
export const getExpenses = (month: string) => apiFetch<ExpenseDto[]>(`/api/expenses?month=${month}-01`);
export const getMyPayItems = () => apiFetch<MyPayItemsDto>("/api/pay-items/mine");
export const getAdvanceSettings = () => apiFetch<AdvanceSettingsDto>("/api/pay-items/settings");
export const getTimesheet = (month: string, branchId?: string) =>
  apiFetch<TimesheetDto>(`/api/timesheets?month=${month}-01${branchId ? `&branchId=${branchId}` : ""}`);
export const getLeaveBalances = () => apiFetch<LeaveBalanceDto[]>("/api/leave/balances");
export const getMyLeave = () => apiFetch<MyLeaveDto>("/api/leave/mine");

export const getFavoriteTasks = () => apiFetch<FavoriteTaskDto[]>("/api/tasks/favorites");

export const getDayClose = (branchId: string, date: string) =>
  apiFetch<DayCloseDto>(`/api/day-close?branchId=${branchId}&date=${date}`);
export const getDayCloseHistory = (branchId: string) =>
  apiFetch<DayCloseHistoryDto[]>(`/api/day-close/history?branchId=${branchId}`);

export const getPayrollFile = (month: string, branchId?: string) =>
  apiFetch<PayrollFileDto>(`/api/payroll-file?month=${month}-01${branchId ? `&branchId=${branchId}` : ""}`);
