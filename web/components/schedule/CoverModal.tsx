"use client";

import { useEffect, useState } from "react";
import { UserSearch } from "lucide-react";
import { ApiClientError, askCover, cancelCover, fetchCover } from "@/lib/api-client";
import { formatDayLong, formatTime } from "@/lib/date";
import { formatHours } from "@/lib/format";
import type { CoverCandidateDto, CoverDto, ShiftDto } from "@/lib/types";
import { Alert, Badge, Button, Checkbox, Field, Input, Modal, ModalBody, ModalFooter, Spinner } from "@/components/ui";

const GROUPS = [
  { title: "Uygun", hint: "Az saati olan üstte." },
  { title: "Olabilir", hint: "Bir nedeni var, yine de sorabilirsin." },
  { title: "Gelemez", hint: undefined },
];

// Yerine bul: uygun kişileri sırala, seçilenlere sor (ilk kabul eden alır) ya da doğrudan ata.
export default function CoverModal({
  shift,
  onAssign,
  onChanged,
  onClose,
}: {
  shift: ShiftDto;
  onAssign: (userId: string, name: string) => void;
  onChanged: () => void; // soruldu ya da vazgeçildi: çizelgedeki işaret yenilensin
  onClose: () => void;
}) {
  const [data, setData] = useState<CoverDto | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"ask" | "cancel" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    fetchCover(shift.id)
      .then((d) => {
        if (!alive) return;
        setData(d);
        // İlk açılışta uygun olanlar seçili gelir; soruldusa yönetici kimi ekleyeceğini kendisi seçer.
        if (!d.isOpen && !d.askBlocked) setPicked(new Set(d.candidates.filter((c) => c.group === 0 && c.canAsk).map((c) => c.userId)));
      })
      .catch((e) => {
        if (alive) setMessage({ ok: false, text: e instanceof ApiClientError ? e.message : "Liste alınamadı. Tekrar dene." });
      });
    return () => {
      alive = false;
    };
  }, [shift.id]);

  async function run(kind: "ask" | "cancel", work: () => Promise<string>) {
    setBusy(kind);
    setMessage(null);
    try {
      const text = await work();
      setPicked(new Set());
      setNote("");
      setData(await fetchCover(shift.id));
      setMessage({ ok: true, text });
      onChanged();
    } catch (e) {
      setMessage({ ok: false, text: e instanceof ApiClientError ? e.message : "İşlem yapılamadı. Tekrar dene." });
    } finally {
      setBusy(null);
    }
  }

  function toggle(id: string) {
    setPicked((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const askable = !!data && !data.askBlocked;

  function row(c: CoverCandidateDto) {
    const canPick = askable && c.canAsk && c.answer === null;
    return (
      <li key={c.userId} className="flex items-center gap-3 px-3.5 py-2.5">
        <label className={canPick ? "flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-3" : "flex min-h-10 min-w-0 flex-1 items-center gap-3"}>
          {canPick && <Checkbox checked={picked.has(c.userId)} disabled={!!busy} onChange={() => toggle(c.userId)} />}
          <span className="min-w-0">
            <span className="block text-sm font-medium text-ink">{c.fullName}</span>
            {c.notes.length > 0 && <span className="block text-xs text-muted">{c.notes.join(" · ")}</span>}
            {c.group < 2 && (
              <span className="block text-xs tabular-nums text-faint">
                Bu hafta {formatHours(c.weekHours)}, bununla {formatHours(c.weekHoursAfter)}
              </span>
            )}
          </span>
        </label>
        {c.answer === 0 && <Badge tone="warning">Yanıt bekleniyor</Badge>}
        {c.answer === 2 && <Badge>Gelemiyor</Badge>}
        {c.group < 2 && data?.canAssign && (
          <Button type="button" size="sm" variant="secondary" disabled={!!busy} aria-label={`${c.fullName}: doğrudan ata`} onClick={() => onAssign(c.userId, c.fullName)}>
            Ata
          </Button>
        )}
      </li>
    );
  }

  const waiting = data?.candidates.filter((c) => c.answer === 0).length ?? 0;

  return (
    <Modal
      size="lg"
      icon={<UserSearch />}
      title={shift.userId ? "Yerine kişi bul" : "Kişi bul"}
      description={`${formatDayLong(shift.startTime.slice(0, 10))} ${formatTime(shift.startTime)}–${formatTime(shift.endTime)}, ${shift.positionName}${shift.userFullName ? `. Şu an: ${shift.userFullName}` : ""}`}
      onClose={onClose}
      dismissible={!busy}
    >
      <ModalBody>
        {message && (
          <Alert tone={message.ok ? "success" : "danger"} onDismiss={() => setMessage(null)}>
            {message.text}
          </Alert>
        )}
        {!data && !message && (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        )}
        {data?.askBlocked && <Alert tone="info">{data.askBlocked}</Alert>}
        {data?.isOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-subtle px-3.5 py-3">
            <p className="min-w-0 flex-1 text-[13px] leading-5 text-ink-soft">
              {waiting > 0 ? `${waiting} kişiden yanıt bekleniyor. İlk kabul eden vardiyayı alır.` : "Sorduğun kimse gelemiyor. Listeden başkasını seçebilirsin."}
            </p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={busy === "cancel"}
              disabled={!!busy}
              onClick={() => void run("cancel", async () => { await cancelCover(shift.id); return "Soru geri çekildi. Vardiya olduğu gibi kaldı."; })}
            >
              Sormaktan vazgeç
            </Button>
          </div>
        )}

        {data && data.candidates.length === 0 && (
          <p className="rounded-lg border border-line bg-subtle px-3.5 py-3 text-[13px] text-muted">Bu şubede başka çalışan yok.</p>
        )}
        {data && GROUPS.map((g, i) => {
          const people = data.candidates.filter((c) => c.group === i);
          if (people.length === 0) return null;
          return (
            <section key={g.title}>
              <h3 className="text-sm font-semibold text-ink">
                {g.title} <span className="font-normal tabular-nums text-muted">{people.length}</span>
              </h3>
              {g.hint && <p className="text-xs text-muted">{g.hint}</p>}
              <ul className="mt-2 divide-y divide-line rounded-lg border border-line">{people.map(row)}</ul>
            </section>
          );
        })}

        {askable && picked.size > 0 && (
          <Field label="Not (isteğe bağlı)" htmlFor="cover-note" hint="Sorduğun kişiler görür. Kimin yerine olduğu yazılmaz.">
            <Input id="cover-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
      </ModalBody>
      {askable && data.candidates.some((c) => c.canAsk && c.answer === null) && (
        <ModalFooter>
          <Button
            type="button"
            loading={busy === "ask"}
            disabled={picked.size === 0 || !!busy}
            onClick={() => void run("ask", async () => {
              const n = await askCover(shift.id, [...picked], note.trim() || null);
              return `${n} kişiye soruldu. İlk kabul eden vardiyayı alır, sana bildirim gelir.`;
            })}
          >
            {picked.size > 0 ? `${picked.size} kişiye sor` : "Sorulacak kişi seç"}
          </Button>
        </ModalFooter>
      )}
    </Modal>
  );
}
