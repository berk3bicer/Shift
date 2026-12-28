"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Plus, SearchX, Shuffle, Ticket, Trash2 } from "lucide-react";
import {
  Alert, Avatar, Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, ModalBody, ModalFooter, PageHeader,
  SegmentedControl, useConfirm,
} from "@/components/ui";
import { addCardCode, deleteCardCode, FREE_DAYS, markCodesSeen, setCardCodeNote, setCardCodeUsed } from "@/lib/admin";
import { cardCodeText, matchesCardCode, randomCardCode } from "@/lib/card-code";
import { formatInstant } from "@/lib/date";
import type { AdminCardCodeDto } from "@/lib/types";
import { useAdmin } from "./AdminShell";

type Tab = "used" | "unused";

// Basılı kartların kodları: hangisini kim kullandı, hangileri duruyor.
export function CodeList() {
  const { codes, openTenant } = useAdmin();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("used");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null); // kod kimliği ya da "all"
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [noting, setNoting] = useState<AdminCardCodeDto | null>(null);
  const { confirm, confirmDialog } = useConfirm();

  const used = codes.filter((c) => c.usedAt);
  // Birine verilenler (notu olanlar) üstte, elde duranlar altta.
  const unused = codes.filter((c) => !c.usedAt).sort((a, b) => Number(!!b.note) - Number(!!a.note));
  const given = unused.filter((c) => c.note).length;
  const unseen = used.filter((c) => !c.seenAt);
  const shown = (tab === "used" ? used : unused).filter((c) => matchesCardCode(query, c.code, c.tenantName, c.note));

  async function run(busy: string, action: () => Promise<unknown>, okText: string | null = null) {
    setBusyId(busy);
    setError(null);
    setDone(null);
    try {
      await action();
      setDone(okText);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "İşlem tamamlanamadı.");
    } finally {
      setBusyId(null);
    }
  }

  const seen = (busy: string, ids: string[]) => run(busy, () => markCodesSeen(ids));

  async function setUsed(c: AdminCardCodeDto, value: boolean) {
    const text = cardCodeText(c.code);
    if (!value) {
      const ok = await confirm({
        title: `${text} yeniden kullanılabilsin mi?`,
        description: c.markedByHand
          ? "Kod kullanılmayanlara döner."
          : `Kod kullanılmayanlara döner, başka bir işletme kullanabilir. ${c.tenantName ?? "Kullanan işletme"} aldığı ${c.days} günü kaybetmez.`,
        confirmLabel: "Kullanılmadı yap",
      });
      if (!ok) return;
    }
    await run(c.id, () => setCardCodeUsed(c.id, value), `${text} ${value ? "kullanıldı" : "kullanılmadı"} olarak işaretlendi.`);
  }

  async function remove(c: AdminCardCodeDto) {
    const text = cardCodeText(c.code);
    const ok = await confirm({
      title: `${text} silinsin mi?`,
      description: "Bu kod artık çalışmaz. Basılı bir karttaysa kartı alan kullanamaz.",
      confirmLabel: "Kodu sil",
      tone: "danger",
    });
    if (ok) await run(c.id, () => deleteCardCode(c.id), `${text} silindi.`);
  }

  const header = (
    <PageHeader
      title="Kart kodları"
      description={codes.length > 0 && `${codes.length} koddan ${used.length} tanesi kullanıldı, ${unused.length} tanesi kullanılmadı${given > 0 ? `, bunların ${given} tanesinde notun var` : ""}.`}
      actions={
        <>
          {unseen.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              leftIcon={<Check />}
              loading={busyId === "all"}
              disabled={busyId !== null}
              // Sunucu tek seferde en çok 500 kimlik alır.
              onClick={() => seen("all", unseen.slice(0, 500).map((c) => c.id))}
            >
              Hepsini gördüm
            </Button>
          )}
          <Button type="button" leftIcon={<Plus />} onClick={() => setAdding(true)}>
            Kod ekle
          </Button>
        </>
      }
    />
  );

  const dialogs = (
    <>
      {confirmDialog}
      {noting && (
        <CodeNote
          code={noting}
          onClose={() => setNoting(null)}
          onSaved={(text) => {
            setNoting(null);
            setError(null);
            setDone(text);
            router.refresh();
          }}
        />
      )}
      {adding && (
        <AddCode
          taken={codes.map((c) => c.code)}
          onClose={() => setAdding(false)}
          onAdded={(text) => {
            setAdding(false);
            setError(null);
            setDone(text);
            setTab("unused");
            setQuery("");
            router.refresh();
          }}
        />
      )}
    </>
  );

  if (codes.length === 0) {
    return (
      <>
        {dialogs}
        {header}
        <EmptyState bordered icon={<Ticket />} title="Henüz kod yok" description="Kod ekle düğmesiyle ilk kodu oluştur." />
      </>
    );
  }

  return (
    <>
      {dialogs}
      {header}
      {done && (
        <Alert tone="success" className="mb-4" onDismiss={() => setDone(null)}>
          {done}
        </Alert>
      )}
      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="İşletme, not ya da kod ara"
          placeholder="İşletme, not ya da kod ara"
          className="sm:w-72!"
        />
        <SegmentedControl<Tab>
          label="Kod durumu"
          value={tab}
          onChange={setTab}
          options={[
            { value: "used", label: "Kullanılan", count: used.length },
            { value: "unused", label: "Kullanılmayan", count: unused.length },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        query.trim() ? (
          <EmptyState bordered icon={<SearchX />} title="Sonuç yok" description="Başka bir ad, not ya da kodla ara." />
        ) : (
          <EmptyState bordered icon={<Ticket />} title={tab === "used" ? "Henüz kullanılan kod yok" : "Kullanılmayan kod kalmadı"} />
        )
      ) : tab === "used" ? (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {shown.map((c) => {
              const id = c.tenantId;
              const name = c.markedByHand ? cardCodeText(c.code) : (c.tenantName ?? "Silinmiş işletme");
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
                  {c.markedByHand ? (
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-subtle text-muted">
                      <Ticket className="size-4" />
                    </span>
                  ) : (
                    <Avatar name={c.tenantName} />
                  )}
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="flex items-center gap-2 text-sm font-medium text-ink">
                      <span className="min-w-0 break-words">{name}</span>
                      {!c.seenAt && <Badge tone="accent">Yeni</Badge>}
                    </p>
                    <p className="mt-0.5 text-[13px] tabular-nums text-muted">
                      {c.markedByHand ? `Elle işaretlendi, ${c.days} günlük kod` : `${cardCodeText(c.code)} kodunu kullandı, ${c.days} gün eklendi`}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted">{formatInstant(c.usedAt!)}</p>
                    {c.note && <NoteButton code={c} disabled={busyId !== null} onClick={() => setNoting(c)} />}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`${cardCodeText(c.code)}: kullanılmadı yap`}
                      loading={busyId === c.id && !!c.seenAt}
                      disabled={busyId !== null}
                      onClick={() => void setUsed(c, false)}
                    >
                      Kullanılmadı yap
                    </Button>
                    {id && (
                      <Button type="button" variant="ghost" size="sm" aria-label={`${name}: işletmeyi aç`} onClick={() => openTenant(id)}>
                        İşletmeyi aç
                      </Button>
                    )}
                    {!c.seenAt && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-label={`${name}: gördüm`}
                        loading={busyId === c.id}
                        disabled={busyId !== null}
                        onClick={() => seen(c.id, [c.id])}
                      >
                        Gördüm
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((c) => (
            <li key={c.id} className="rounded-lg border border-line bg-surface py-2 pl-4 pr-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="select-all wrap-anywhere text-sm font-medium tabular-nums text-ink">{cardCodeText(c.code)}</p>
                  <p className="text-xs text-muted">{c.days} gün</p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`${cardCodeText(c.code)}: kullanıldı işaretle`}
                  loading={busyId === c.id}
                  disabled={busyId !== null}
                  onClick={() => void setUsed(c, true)}
                >
                  Kullanıldı işaretle
                </Button>
                <IconButton type="button" label={`${cardCodeText(c.code)}: kodu sil`} disabled={busyId !== null} onClick={() => void remove(c)}>
                  <Trash2 />
                </IconButton>
              </div>
              <NoteButton code={c} disabled={busyId !== null} onClick={() => setNoting(c)} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// Notun kendisi düğmedir: dokununca düzenlenir. Not yoksa "Not ekle".
function NoteButton({ code, disabled, onClick }: { code: AdminCardCodeDto; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${cardCodeText(code.code)}: ${code.note ? `notu düzenle, ${code.note}` : "not ekle"}`}
      disabled={disabled}
      onClick={onClick}
      className={`-ml-2 mt-1 flex min-h-9 max-w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] leading-5 hover:bg-subtle disabled:opacity-60 ${code.note ? "text-ink" : "text-muted"}`}
    >
      <Pencil aria-hidden="true" className="size-3.5 shrink-0 text-muted" />
      <span className="min-w-0 wrap-anywhere">{code.note ?? "Not ekle"}</span>
    </button>
  );
}

function CodeNote({ code, onClose, onSaved }: { code: AdminCardCodeDto; onClose: () => void; onSaved: (message: string) => void }) {
  const [note, setNote] = useState(code.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = cardCodeText(code.code);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await setCardCodeNote(code.id, note);
      onSaved(note.trim() ? `${text} için not kaydedildi.` : `${text} kodunun notu silindi.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Not kaydedilemedi.");
      setBusy(false);
    }
  }

  return (
    <Modal title={`${text} için not`} size="sm" onClose={onClose} dismissible={!busy}>
      <form onSubmit={save} noValidate>
        <ModalBody className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Kart kime verildi" htmlFor="code-note" hint="Bu notu yalnız sen görürsün. Boş kaydedersen not silinir.">
            <Input id="code-note" value={note} maxLength={200} autoComplete="off" autoFocus placeholder="Örn. Merkez Market’e verildi" onChange={(e) => setNote(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
            Vazgeç
          </Button>
          <Button type="submit" loading={busy}>
            Kaydet
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function AddCode({ taken, onClose, onAdded }: { taken: string[]; onClose: () => void; onAdded: (message: string) => void }) {
  const [code, setCode] = useState("");
  const [days, setDays] = useState(String(FREE_DAYS));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function change(value: string) {
    setCode(value);
    setError(null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!code.trim()) return setError("Kodu yaz ya da rastgele üret.");
    setBusy(true);
    setError(null);
    try {
      await addCardCode(code, Number(days) || 0);
      onAdded(`${cardCodeText(code.replace(/[^A-Z0-9]/g, ""))} eklendi, ${days} gün verir.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kod eklenemedi.");
      setBusy(false);
    }
  }

  return (
    <Modal title="Kod ekle" size="sm" onClose={onClose} dismissible={!busy}>
      <form onSubmit={save} noValidate>
        <ModalBody className="space-y-4">
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Kod" htmlFor="card-code" hint="6 ile 16 harf ya da rakam. Türkçe harf olmaz.">
            <Input
              id="card-code"
              value={code}
              maxLength={24}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              onChange={(e) => change(e.target.value.toUpperCase())}
            />
          </Field>
          <Button type="button" variant="secondary" size="sm" leftIcon={<Shuffle />} onClick={() => change(cardCodeText(randomCardCode(taken)))}>
            Rastgele üret
          </Button>
          <Field label="Kaç gün versin" htmlFor="card-days">
            <Input id="card-days" type="number" inputMode="numeric" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
            Vazgeç
          </Button>
          <Button type="submit" loading={busy}>
            Kodu ekle
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
