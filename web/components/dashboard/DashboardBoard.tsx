import Link from "next/link";
import { NOTE_CATEGORY, dayLabel } from "@/lib/notes";
import { NoteCategory, ShiftStatus } from "@/lib/types";
import type { BranchDto, OpenCoverDto, ShiftDto, TimeOffRequestDto, ShiftNoteDto, StaffDto, PositionDto, PendingShiftSwapDto, ShiftTradeDto, SetupGuideDto, StockAttentionDto, TimeClockDto } from "@/lib/types";
import { ArrowRight, CalendarClock, CalendarDays, ChevronRight, Clock, Coffee, FileCheck, HeartHandshake, MoonStar, NotebookPen, Package, Send, Thermometer, Truck, UserPlus, UserSearch, QrCode } from "lucide-react";
import { Avatar, Badge, Card, ButtonLink } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Access } from "@/lib/roles";
import { canOpen } from "@/components/shell/nav";
import { addDaysIso, formatDayLong, formatDayRange, formatDayShort, formatInstantTime, formatTime, greeting, mondayOf } from "@/lib/date";
import { formatDuration } from "@/lib/format";
import { atClock } from "@/lib/day-close";
import DayTimeline from "./DayTimeline";
import type { DayWork } from "@/lib/day-work";
import DayWorkCard from "./DayWorkCard";
import LeaveCard from "./LeaveCard";
import Shortcuts from "./Shortcuts";
import MoreRows from "./MoreRows";
import PoolRequests from "./PoolRequests";
import TradeRequests from "./TradeRequests";
import InstallCard from "@/components/shell/InstallCard";
import PushCard from "@/components/shell/PushCard";
import SetupGuide from "./SetupGuide";

// Şu an oluyor, birisi bekliyor, plan işi.
const TODO_TILE = { now: "bg-danger-soft text-danger-ink", ask: "bg-accent-soft text-accent-ink", plan: "bg-info-soft text-info-ink" };
const TODO_SHOWN = 5;

const firstThree = (items: Iterable<string>) => {
  const all = [...items];
  return all.slice(0, 3).join(", ") + (all.length > 3 ? " ve diğerleri" : "");
};

export default function DashboardBoard({
  branch,
  todayShifts,
  weekShifts,
  unpublishedWeek,
  covers,
  noShows,
  noClockOut,
  screenDown,
  breakAsks,
  resting,
  clockRequests,
  documents,
  work,
  tomorrow,
  access,
  outReadings,
  pendingTimeOffs,
  approvedTimeOffs,
  pendingAvailabilities,
  recentNotes,
  openNotes,
  stock,
  struggling,
  staffList,
  positions,
  poolRequests,
  tradeRequests,
  guide,
  lastClose,
  now,
  userName,
  todayStr,
}: {
  branch: BranchDto;
  todayShifts: ShiftDto[];
  weekShifts: ShiftDto[];
  unpublishedWeek: { weekStart: string; drafts: number } | null;
  covers: OpenCoverDto[];
  noShows: string[]; // vardiyası başladı, giriş yapmadı (yalnız puantaj kullanılan günde)
  noClockOut: string[]; // vardiyası bitti, çıkış yapmadı
  screenDown: boolean; // vardiya sürerken şubedeki hiçbir ekran kod göstermiyor
  breakAsks: string[]; // molaya çıkmak için yanıt bekleyenler
  resting: { people: TimeClockDto[]; inside: string[]; serverNow: string } | null; // şu an molada olanlar; null: puantajı görme yetkim yok
  // Kararımı bekleyen diğer kayıtlar. late: kaç dakika geç çıktı, null: düğmeyle / kodsuz işlem. back: moladan dönüş.
  clockRequests: { name: string; late: number | null; back: boolean }[];
  documents: string[]; // süresi dolan ya da dolmak üzere olan belgeler, "Ad: belge"
  work: DayWork[];
  tomorrow: { text: string; href: string };
  access: Access; // açamayacağı sayfanın satırı ve kısayolu gösterilmez
  outReadings: number;
  pendingTimeOffs: TimeOffRequestDto[];
  approvedTimeOffs: TimeOffRequestDto[]; // bugün ve önümüzdeki altı gün
  pendingAvailabilities: number;
  recentNotes: ShiftNoteDto[]; // son bir hafta, yeni önce
  openNotes: ShiftNoteDto[]; // hallolmamış arıza ve biten ürünler
  stock: StockAttentionDto | null; // azalan ürünler ve günü gelen siparişler; null: stoğa bakmıyorum
  struggling: string[]; // son üç vardiya cevabının üçü de zor olanlar
  staffList: StaffDto[];
  positions: PositionDto[];
  poolRequests: PendingShiftSwapDto[];
  tradeRequests: ShiftTradeDto[];
  guide: SetupGuideDto | null; // yalnız sahip, kurulum bitene kadar
  lastClose: { date: string; at: string; openCount: number } | null; // dünün kapanışı, yalnız sahip ve yöneticiye
  now: string; // duvar saati
  userName: string;
  todayStr: string;
}) {
  const firstName = userName.trim().split(/\s+/)[0] ?? "";
  const drafts = weekShifts.filter((s) => s.status === ShiftStatus.Draft).length;
  // Boş vardiya bir yerde sayılır: taslaksa taslak satırında, yayındaysa kendi satırında.
  const open = weekShifts.filter((s) => !s.userId && s.startTime.slice(0, 10) >= todayStr);
  const draftOpen = open.filter((s) => s.status === ShiftStatus.Draft).length;
  const weekOpen = open.length - draftOpen;
  // Yanıtsız kalan varsa önce o; bağlantı vardiyanın kendi haftasını açar.
  const stuck = covers.filter((c) => c.waiting === 0).length;
  const firstCover = covers.find((c) => c.waiting === 0) ?? covers[0];
  // Sıra önem sırasıdır: şu an olan, birinin senden beklediği, sonra plan.
  const todo = [
    // Kişi şu an bekliyor: en üstte.
    breakAsks.length > 0 && { kind: "now" as const,
      href: "/timeclock",
      icon: Coffee,
      text: breakAsks.length === 1 ? `${breakAsks[0]} molaya çıkmak istiyor` : `${breakAsks.length} kişi molaya çıkmak istiyor`,
      hint: breakAsks.length === 1 ? "Onaylayınca molası başlar" : firstThree(new Set(breakAsks)),
    },
    screenDown && { kind: "now" as const,
      href: "/sube-ekrani",
      icon: QrCode,
      text: "Şube ekranı kapalı görünüyor",
      hint: "Ekip kod okutamaz; cihazı ve internetini kontrol et",
    },
    noShows.length > 0 && { kind: "now" as const,
      href: `/timeclock?from=${todayStr}&to=${todayStr}&durum=gelmeyen`,
      icon: Clock,
      text: noShows.length === 1 ? `${noShows[0]} giriş yapmadı` : `${noShows.length} kişi giriş yapmadı`,
      hint: noShows.length === 1 ? "Vardiyası başladı" : noShows.join(", "),
    },
    noClockOut.length > 0 && { kind: "now" as const,
      href: `/timeclock?from=${todayStr}&to=${todayStr}&durum=cikis-yok`,
      icon: Clock,
      text: noClockOut.length === 1 ? `${noClockOut[0]} çıkış yapmadı` : `${noClockOut.length} kişi çıkış yapmadı`,
      hint: noClockOut.length === 1 ? "Vardiyası bitti" : noClockOut.join(", "),
    },
    clockRequests.length > 0 && { kind: "ask" as const,
      href: "/timeclock",
      icon: clockRequests.every((r) => r.late === null) ? QrCode : Clock,
      text: clockRequests.length > 1 ? `${clockRequests.length} saat kaydı onayını bekliyor`
        : clockRequests[0].back ? `${clockRequests[0].name} moladan döndü`
        : clockRequests[0].late === null ? `${clockRequests[0].name} elle saat yazdırdı`
        : `${clockRequests[0].name} ${formatDuration(clockRequests[0].late)} geç çıktı`,
      hint: clockRequests.length > 1 ? firstThree(new Set(clockRequests.map((r) => r.name)))
        : clockRequests[0].back ? "Onayla ya da saatini düzelt"
        : clockRequests[0].late === null ? "Onayla, saatini düzelt ya da reddet"
        : "Bu süre onaylarsan süreye girer",
    },
    outReadings > 0 && { kind: "now" as const,
      href: "/checklists",
      icon: Thermometer,
      text: `${outReadings} ölçüm sınır dışında`,
      hint: "Ne yapıldığına bak ya da yeniden ölçtür",
    },
    covers.length > 0 && { kind: "plan" as const,
      href: `/schedule?week=${mondayOf(new Date(firstCover.startTime))}`,
      icon: UserSearch,
      text: `${covers.length} vardiyaya kişi aranıyor`,
      hint:
        `${covers.length > 1 ? "İlki " : ""}${formatDayShort(firstCover.startTime.slice(0, 10))} ${formatTime(firstCover.startTime)}, ` +
        (stuck === 0 ? "yanıt bekleniyor"
        : covers.length === 1 ? "sorduğun kimse gelemiyor"
        : `${stuck} tanesine sorduğun kimse gelemiyor`),
    },
    openNotes.length > 0 && { kind: "ask" as const,
      href: "/shift-notes",
      icon: NotebookPen,
      text: `${openNotes.length} arıza ya da biten ürün bekliyor`,
      hint: firstThree(new Set(openNotes.map((n) => n.subject ?? n.content))),
    },
    !!stock?.due.length && { kind: "ask" as const,
      href: stock.due.length === 1 ? `/stok/siparis/${stock.due[0].id}` : "/stok?bolum=siparisler",
      icon: Truck,
      text: stock.due.length > 1 ? `${stock.due.length} siparişin günü geldi`
        : stock.due[0].expectedOn < todayStr ? `${stock.due[0].supplierName} siparişi gecikti` : `${stock.due[0].supplierName} siparişi bugün geliyor`,
      hint: stock.due.length > 1 ? firstThree(new Set(stock.due.map((d) => d.supplierName))) : "Mal gelince stoğa ekle",
    },
    !!stock?.low.length && { kind: "plan" as const,
      href: "/stok",
      icon: Package,
      text: `${stock.low.length} ürün azaldı ya da bitti`,
      hint: firstThree(stock.low),
    },
    pendingAvailabilities > 0 && { kind: "ask" as const,
      href: "/availability",
      icon: CalendarClock,
      text: `${pendingAvailabilities} müsaitlik talebi bekliyor`,
      hint: "Onaylarsan müsaitliğe yazılır",
    },
    drafts > 0 && { kind: "plan" as const, href: "/schedule?taslak=1", icon: Send, text: `${drafts} vardiya yayınlanmadı`, hint: draftOpen > 0 ? `${draftOpen} tanesinde kimse yok` : "Ekip henüz görmüyor" },
    weekOpen > 0 && { kind: "plan" as const, href: "/schedule", icon: UserPlus, text: `${weekOpen} açık vardiya`, hint: "Bu hafta kimseye atanmadı" },
    weekShifts.length === 0 && !guide && { kind: "plan" as const, href: "/schedule", icon: CalendarDays, text: "Bu haftanın çizelgesi boş", hint: "Vardiya ekle ya da geçen haftayı kopyala" },
    weekShifts.length > 0 && unpublishedWeek && { kind: "plan" as const,
      href: `/schedule?week=${unpublishedWeek.weekStart}${unpublishedWeek.drafts > 0 ? "&taslak=1" : ""}`,
      icon: CalendarDays,
      text: `${formatDayRange(unpublishedWeek.weekStart, addDaysIso(unpublishedWeek.weekStart, 6))} haftası yayınlanmadı`,
      hint: unpublishedWeek.drafts > 0 ? `${unpublishedWeek.drafts} taslak bekliyor` : "Şablondan doldurabilir ya da bu haftayı aktarabilirsin",
    },
    documents.length > 0 && { kind: "ask" as const,
      href: "/documents",
      icon: FileCheck,
      text: `${documents.length} belgenin süresi doldu ya da doluyor`,
      hint: firstThree(documents),
    },
    struggling.length > 0 && { kind: "ask" as const,
      href: "/pulse",
      icon: HeartHandshake,
      text: `${struggling.join(", ")} üst üste zor vardiya geçirdi`,
      hint: "Kısa bir sohbet iyi gelebilir",
    },
  ].filter((x) => !!x).filter((x) => canOpen(access, x.href));
  const shown = todo.length > TODO_SHOWN + 1 ? TODO_SHOWN : todo.length; // tek satır için "1 konu daha" denmez
  const todoRow = ({ kind, href, icon: Icon, text, hint }: (typeof todo)[number]) => (
    <li key={text}>
      <Link href={href} className="group flex items-start gap-3 px-5 py-2.5 transition-colors hover:bg-subtle max-sm:px-4">
        <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", TODO_TILE[kind])}><Icon className="size-[18px]" strokeWidth={1.75} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-ink">{text}</span>
          <span className="block text-[13px] text-muted">{hint}</span>
        </span>
        <ChevronRight aria-hidden="true" className="mt-2.5 size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );
  const decisions = pendingTimeOffs.length + approvedTimeOffs.length + poolRequests.length + tradeRequests.length > 0;
  const asked = todo.length > 0 || decisions;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className="text-display text-ink">
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {formatDayLong(todayStr)}
            {/* Geniş ekranda şube adı kenar menüde yazıyor. */}
            <span className="hidden rail:inline"> · {branch.name}</span>
          </p>
          {lastClose && (
            <Link href={`/gunu-kapat?date=${lastClose.date}`} className="-ml-1.5 mt-0.5 inline-flex min-h-8 items-center gap-1.5 rounded-md px-1.5 text-[13px] text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink touch:min-h-11">
              <MoonStar aria-hidden="true" className="size-4 shrink-0" />
              <span>
                Dün <span className="tabular-nums">{atClock(formatInstantTime(lastClose.at))}</span> kapatıldı,{" "}
                {lastClose.openCount > 0 ? `${lastClose.openCount} iş açık kaldı` : "açık iş kalmadı"}
              </span>
            </Link>
          )}
        </div>
        <Shortcuts access={access} />
      </div>

      {/* Kurulum sürerken tek kart: ikisi üst üste binmesin. */}
      {!guide && <InstallCard />}
      {!guide && <PushCard />}

      {guide && (
        <SetupGuide
          guide={guide}
          branchId={branch.id}
          monday={mondayOf(new Date(`${todayStr}T00:00:00.000Z`))}
          positions={positions.filter((p) => p.isActive)}
        />
      )}

      {/* Solda şu an ne oluyor ve günün işleri, sağda senden beklenenler. Dar ekranda beklenenler ikinci sırada. */}
      <div className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-6", asked && "xl:grid-cols-[minmax(0,1fr)_20.5rem] xl:grid-rows-[auto_1fr]")}>
        <DayTimeline
          shifts={todayShifts}
          staff={staffList}
          positions={positions}
          today={todayStr}
          initialNow={now}
          tomorrow={tomorrow}
          canPlan={canOpen(access, "/schedule")}
          resting={resting}
          noShows={noShows}
        />
        {asked && (
          <div className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:col-start-2 xl:row-span-2 xl:row-start-1", todo.length > 0 && decisions && "md:max-xl:grid-cols-2")}>
            {todo.length > 0 && (
              <Card className="overflow-hidden pb-2">
                <h2 className="px-5 pb-1.5 pt-4 text-heading text-ink max-sm:px-4">Dikkat isteyenler</h2>
                <ul>{todo.slice(0, shown).map(todoRow)}</ul>
                {todo.length > shown && <MoreRows label={`${todo.length - shown} konu daha`}>{todo.slice(shown).map(todoRow)}</MoreRows>}
              </Card>
            )}
            {decisions && (
              <div className="space-y-6">
                <LeaveCard pending={pendingTimeOffs} approved={approvedTimeOffs} today={todayStr} />
                <PoolRequests requests={poolRequests} />
                <TradeRequests requests={tradeRequests} />
              </div>
            )}
          </div>
        )}
        <div className={cn("grid grid-cols-[minmax(0,1fr)] items-start gap-6", work.length > 0 && "md:grid-cols-2")}>
          {work.length > 0 && <DayWorkCard work={work} />}
          <Card className="overflow-hidden pb-2">
              <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-3">
                <h2 className="text-heading text-ink">Vardiya notları</h2>
                <ButtonLink href="/shift-notes" variant="ghost" size="sm" className="-mr-2.5" rightIcon={<ArrowRight />}>
                  Defter
                </ButtonLink>
              </div>
              {recentNotes.length === 0 && <p className="px-5 pb-2.5 pt-1 text-sm text-muted">Son bir haftada not yazılmadı.</p>}
              <ul>
                {recentNotes.slice(0, 3).map((note) => (
                  <li key={note.id} className="flex gap-3 px-5 py-2.5">
                    <Avatar name={note.createdByUserName} size="sm" className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
                      <span className="flex flex-wrap items-center gap-x-2">
                        {!note.readByMe && <span role="img" aria-label="Okunmadı" className="size-2 rounded-full bg-accent" />}
                        <span className="font-medium text-ink">{note.createdByUserName ?? "Bilinmeyen"}</span>
                        {note.category !== NoteCategory.Handover && (
                          <Badge tone={NOTE_CATEGORY[note.category].tone}>{NOTE_CATEGORY[note.category].label}</Badge>
                        )}
                      </span>
                      <span className="tabular-nums text-muted">
                        {note.noteDate === todayStr ? formatInstantTime(note.createdAt) : dayLabel(note.noteDate, todayStr)}
                      </span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{[note.subject, note.content].filter(Boolean).join(": ")}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
        </div>
      </div>
    </div>
  );
}
