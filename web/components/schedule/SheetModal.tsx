"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Printer, Share2 } from "lucide-react";
import { Alert, Button, Checkbox, Modal, ModalBody, ModalFooter, Spinner } from "@/components/ui";
import { cn } from "@/lib/cn";
import { formatDayRange, formatInstant } from "@/lib/date";
import { buildScheduleGrid, gridPeople } from "@/lib/schedule-grid";
import { drawScheduleSheet } from "@/lib/schedule-sheet";
import { ShiftStatus, type PositionDto, type ShiftDto, type StaffDto } from "@/lib/types";

interface Sheet { url: string; file: File; portrait: boolean; withDrafts: boolean }

// Haftayı yazdır ya da paylaş: önizlemede ne görünüyorsa kâğıda ve gruba o gider.
export default function SheetModal({ shifts, staff, positions, days, branchId, branchName, onClose }: {
  shifts: ShiftDto[];
  staff: StaffDto[];
  positions: PositionDto[];
  days: string[];
  branchId: string;
  branchName: string;
  onClose: () => void;
}) {
  const draftCount = shifts.filter((s) => s.status === ShiftStatus.Draft).length;
  const [withDrafts, setWithDrafts] = useState(false);
  const [drawn, setDrawn] = useState<Sheet | null>(null);
  // Seçim değişince yenisi çizilene kadar eski görsel yazdırılamaz, inmez, paylaşılmaz.
  const sheet = drawn?.withDrafts === withDrafts ? drawn : null;
  const [error, setError] = useState<string | null>(null);
  const printed = useRef<HTMLImageElement>(null);
  const period = formatDayRange(days[0], days[days.length - 1]);

  // Pencere açıkken veri değişmez; yalnız taslak seçimi yeniden çizdirir.
  const input = useRef({ shifts, staff, positions, days, branchId, branchName, period });
  useEffect(() => {
    let alive = true;
    let url: string | null = null;
    (async () => {
      const { shifts, staff, positions, days, branchId, branchName, period } = input.current;
      const canvas = await drawScheduleSheet({
        title: branchName,
        period,
        note: withDrafts ? "Taslak içerir, kesinleşmedi" : undefined,
        stamp: `Hazırlanma: ${formatInstant(new Date().toISOString())}`,
        days,
        grid: buildScheduleGrid({ shifts: withDrafts ? shifts : shifts.filter((s) => s.status !== ShiftStatus.Draft), people: gridPeople(staff, branchId), positions, days }),
        homePosition: new Map(staff.map((m) => [m.id, m.positionId])),
      });
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
      if (!blob) throw new Error("Görsel hazırlanamadı.");
      if (!alive) return;
      url = URL.createObjectURL(blob);
      setDrawn({ withDrafts, url, file: new File([blob], `cizelge-${days[0]}.png`, { type: "image/png" }), portrait: canvas.height > canvas.width });
      setError(null);
    })().catch(() => {
      if (!alive) return;
      setDrawn(null);
      setError("Görsel hazırlanamadı. Sayfayı yenileyip tekrar dene.");
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [withDrafts]);

  const canShare = sheet !== null && typeof navigator.canShare === "function" && navigator.canShare({ files: [sheet.file] });
  // Telefonda asıl iş gruba atmak, bilgisayarda yazdırmak.
  const shareFirst = canShare && window.matchMedia("(pointer: coarse)").matches;

  async function print() {
    await printed.current?.decode().catch(() => undefined);
    window.print();
  }

  async function share() {
    if (!sheet) return;
    try {
      await navigator.share({ files: [sheet.file], title: `${branchName} ${period}` });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // vazgeçti
      setError("Paylaşılamadı. Görseli indirip gruba ekleyebilirsin.");
    }
  }

  const printButton = (
    <Button key="print" type="button" variant={shareFirst ? "secondary" : "primary"} leftIcon={<Printer />} disabled={!sheet} onClick={print}>
      Yazdır
    </Button>
  );
  const shareButton = canShare && (
    <Button key="share" type="button" variant={shareFirst ? "primary" : "secondary"} leftIcon={<Share2 />} onClick={share}>
      Paylaş
    </Button>
  );

  return (
    <Modal title="Yazdır ya da paylaş" description={`${branchName}, ${period}`} onClose={onClose} className="sm:max-w-4xl!">
      <ModalBody>
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}
        {draftCount > 0 && (
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-ink">
            <Checkbox checked={withDrafts} onChange={(e) => setWithDrafts(e.target.checked)} />
            <span>
              Taslakları da göster <span className="text-muted">({draftCount} vardiya, ekip henüz görmüyor)</span>
            </span>
          </label>
        )}
        <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface">
          {drawn ? (
            // eslint-disable-next-line @next/next/no-img-element -- tarayıcıda çizilen geçici görsel
            <img src={drawn.url} aria-busy={!sheet} alt={`${branchName}, ${period} haftasının çizelgesi`} className={cn("block h-auto w-full transition-opacity duration-150", !sheet && "opacity-30")} />
          ) : (
            !error && <Spinner />
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <a
          href={sheet?.url}
          download={sheet?.file.name}
          aria-disabled={!sheet}
          className={cn(
            "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-medium text-ink-soft transition-colors hover:bg-subtle hover:text-ink desk:h-9",
            !sheet && "pointer-events-none opacity-50",
          )}
        >
          <Download aria-hidden="true" className="size-4" />
          İndir
        </a>
        {shareFirst ? [printButton, shareButton] : [shareButton, printButton]}
      </ModalFooter>
      {sheet && createPortal(
        <>
          <style>{`
            .sheet-print { display: none; }
            @media print {
              @page { size: A4 ${sheet.portrait ? "portrait" : "landscape"}; margin: 8mm; }
              html, body { height: auto !important; min-height: 0 !important; background: #fff !important; }
              body > *:not(.sheet-print) { display: none !important; }
              .sheet-print { display: block; margin: 0 auto; max-width: 100%; max-height: ${sheet.portrait ? 278 : 191}mm; }
            }
          `}</style>
          {/* eslint-disable-next-line @next/next/no-img-element -- yalnız kâğıtta görünür */}
          <img ref={printed} src={sheet.url} alt="" className="sheet-print" />
        </>,
        document.body,
      )}
    </Modal>
  );
}
