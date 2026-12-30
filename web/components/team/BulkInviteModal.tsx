"use client";

import { useId, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { BranchDto, PositionDto } from "@/lib/types";
import { StaffRowOutcome } from "@/lib/types";
import { inviteStaffList, ApiClientError } from "@/lib/api-client";
import { isNewPosition, parseStaffList, positionTitle, rowProblem, type StaffRowInput } from "@/lib/staff-list";
import { Alert, Button, Field, IconButton, Input, Modal, ModalBody, ModalFooter, Select, Textarea, useConfirm } from "@/components/ui";

type Row = StaffRowInput & { key: number; rejected: string | null };
const CHUNK = 10; // e-postalar sırayla gider: küçük parçalar ilerlemeyi gösterir ve istek uzamaz

let nextKey = 0;
const toRow = (r: StaffRowInput): Row => ({ ...r, key: nextKey++, rejected: null });
const EMPTY: StaffRowInput = { fullName: "", email: "", position: "" };

// Listeden toplu ekleme: yapıştır → tabloda düzelt → gönder. Eklenemeyen satır nedeniyle birlikte
// tabloda kalır, eklenen satır çıkar; aynı kişiye ikinci davet gitmez. E-posta isteğe bağlı.
export default function BulkInviteModal({
  branches,
  branchId: selected,
  positions,
  teamEmails,
  emailVerified,
  onClose,
  onSent,
}: {
  branches: BranchDto[];
  branchId: string | null; // menüde seçili şube
  positions: PositionDto[];
  teamEmails: string[];
  emailVerified: boolean;
  onClose: () => void;
  /** En az bir kişi eklenince çağrılır; added: davetsiz eklenen, mailFailed: eklendi ama e-postası gitmedi. */
  onSent: (invited: number, added: number, mailFailed: string[], allDone: boolean) => void;
}) {
  const listId = useId();
  const { confirm, confirmDialog } = useConfirm();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null); // null = yapıştırma adımı
  const [branchId, setBranchId] = useState(selected ?? branches[0]?.id ?? "");
  const [checked, setChecked] = useState(false); // sorunlar ilk gönderme denemesinden sonra da, yapıştırınca hemen de görünür
  const [sent, setSent] = useState<{ invited: number; added: number; mailFailed: string[] }>({ invited: 0, added: 0, mailFailed: [] }); // önceki gönderimler dahil
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const names = positions.filter((p) => p.isActive).map((p) => p.name);
  const sending = progress !== null;

  const problemOf = (row: Row, all: Row[]) => rowProblem(row, all, teamEmails) ?? row.rejected;
  const problems = rows?.filter((r) => problemOf(r, rows)).length ?? 0;
  // Posta gidecek satır varsa sahibin e-postası doğrulanmış olmalı.
  const blocked = !emailVerified && !!rows?.some((r) => r.email.trim());

  function openTable(parsed: StaffRowInput[]) {
    setError(null);
    setChecked(parsed.length > 0);
    setRows((parsed.length > 0 ? parsed : [EMPTY, EMPTY, EMPTY]).map(toRow));
  }

  function readText() {
    const parsed = parseStaffList(text, names);
    if (parsed.length === 0) { setError("Listeyi buraya yapıştır ya da elle yaz."); return; }
    openTable(parsed);
  }

  const edit = (key: number, patch: Partial<StaffRowInput>) =>
    setRows((cur) => cur!.map((r) => (r.key === key ? { ...r, ...patch, rejected: null } : r)));

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!rows) return;
    setError(null);
    setChecked(true);
    // Elle yazarken boş kalan satır eksik sayılmaz.
    const filled = rows.filter((r) => r.fullName.trim() || r.email.trim() || r.position.trim());
    setRows(filled.length > 0 ? filled : rows);
    if (filled.length === 0) { setError("En az bir kişi yaz."); return; }
    if (filled.some((r) => problemOf(r, filled))) { setError("Kırmızı satırları düzelt ya da çıkar, sonra gönder."); return; }

    const queue = filled.map((r) => ({ ...r, position: positionTitle(r.position) }));
    let left = queue;
    let invited = sent.invited;
    let added = sent.added;
    const mailFailed = [...sent.mailFailed];
    setProgress(0);
    try {
      for (let i = 0; i < queue.length; i += CHUNK) {
        const part = queue.slice(i, i + CHUNK);
        const results = await inviteStaffList(branchId, part);
        const rejected = new Map<number, string>();
        part.forEach((row, n) => {
          const r = results[n];
          if (r.outcome === StaffRowOutcome.Rejected) rejected.set(row.key, r.message ?? "Eklenemedi.");
          else if (r.outcome === StaffRowOutcome.MailFailed) mailFailed.push(row.fullName.trim());
          else if (r.outcome === StaffRowOutcome.Added) added++;
          else invited++;
        });
        const done = new Set(part.filter((r) => !rejected.has(r.key)).map((r) => r.key));
        left = left.filter((r) => !done.has(r.key)).map((r) => ({ ...r, rejected: rejected.get(r.key) ?? r.rejected }));
        setRows(left);
        setProgress(i + part.length);
      }
      if (left.length > 0) setError("Kalan satırlar eklenemedi. Nedeni altlarında yazıyor.");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Bağlantı koptu. Listede kalanları yeniden gönder.");
    } finally {
      setProgress(null);
      setSent({ invited, added, mailFailed });
      if (invited + added + mailFailed.length > 0) onSent(invited, added, mailFailed, left.length === 0);
    }
  }

  // Yanlışlıkla Esc'ye ya da pencerenin dışına basan kişi doldurduğu listeyi kaybetmesin.
  async function close() {
    const filled = text.trim() || rows?.some((r) => r.fullName.trim() || r.email.trim() || r.position.trim());
    if (filled && !(await confirm({
      title: "Liste silinsin mi?",
      description: "Gönderilmeyen satırlar kaybolur.",
      confirmLabel: "Listeyi sil",
      cancelLabel: "Listeye dön",
      tone: "danger",
    }))) return;
    onClose();
  }

  const count = rows?.filter((r) => r.fullName.trim() || r.email.trim()).length ?? 0;

  return (
    <>
      <Modal
        title="Listeden ekle"
        description={rows ? "Satırları kontrol et. Herkes personel rolüyle eklenir; e-postası olana davet gider." : "Excel'den, WhatsApp'tan ya da bir nottan yapıştır."}
        size="xl"
        onClose={close}
        dismissible={!sending}
      >
        <form onSubmit={send} className="flex min-h-0 flex-1 flex-col" noValidate>
          <ModalBody>
            {blocked && (
              <Alert tone="warning">Davet göndermek için önce e-postanı doğrula. Sana gönderdiğimiz bağlantıya tıkla. Beklemeden eklemek için e-postaları boşalt.</Alert>
            )}
            {error && <Alert tone="danger">{error}</Alert>}

            {rows === null ? (
              <Field label="Personel listesi" htmlFor="bulk-text" hint="Her satıra bir kişi. Sıra önemli değil; e-posta isteğe bağlı.">
                <Textarea
                  id="bulk-text"
                  data-autofocus
                  rows={9}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={"Ayşe Yılmaz, ayse@ornek.com, Satış\nCan Er, Kasiyer"}
                  spellCheck={false}
                />
              </Field>
            ) : (
              <>
                {branches.length > 1 && (
                  <Field label="Şube" htmlFor="bulk-branch">
                    <Select id="bulk-branch" wrapperClassName="sm:w-64!" value={branchId} disabled={sending} onChange={(e) => setBranchId(e.target.value)}>
                      {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </Select>
                  </Field>
                )}

                <datalist id={listId}>{names.map((n) => <option key={n} value={n} />)}</datalist>
                <ul className="space-y-3 sm:space-y-2">
                  {rows.map((row, i) => {
                    const problem = checked ? problemOf(row, rows) : null;
                    const isNew = isNewPosition(row.position, names);
                    const noteId = `${listId}-${row.key}`;
                    const who = row.fullName.trim() || `${i + 1}. satır`;
                    return (
                      <li key={row.key} className="border-b border-line pb-3 last:border-0 sm:border-0 sm:pb-0">
                        <div className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[1.1fr_1.3fr_0.9fr_auto]">
                          <Input
                            aria-label={`${i + 1}. satır, ad soyad`}
                            placeholder="Ad soyad"
                            value={row.fullName}
                            maxLength={200}
                            disabled={sending}
                            aria-invalid={!!problem && !row.fullName.trim()}
                            onChange={(e) => edit(row.key, { fullName: e.target.value })}
                          />
                          <Input
                            type="email"
                            aria-label={`${i + 1}. satır, e-posta`}
                            placeholder="E-posta (isteğe bağlı)"
                            className="col-span-2 sm:col-span-1"
                            value={row.email}
                            disabled={sending}
                            aria-invalid={!!problem && !!row.fullName.trim()}
                            aria-describedby={problem || isNew ? noteId : undefined}
                            onChange={(e) => edit(row.key, { email: e.target.value })}
                          />
                          <Input
                            list={listId}
                            aria-label={`${i + 1}. satır, pozisyon`}
                            placeholder="Pozisyon"
                            className="col-span-2 sm:col-span-1"
                            value={row.position}
                            maxLength={100}
                            disabled={sending}
                            onChange={(e) => edit(row.key, { position: e.target.value })}
                          />
                          <IconButton
                            type="button"
                            label={`${who} satırını çıkar`}
                            className="col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto"
                            disabled={sending}
                            onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                          >
                            <Trash2 />
                          </IconButton>
                        </div>
                        {(problem || isNew) && (
                          <p id={noteId} className={problem ? "mt-1 text-xs text-danger" : "mt-1 text-xs text-muted"}>
                            {problem ?? `"${row.position.trim()}" yeni pozisyon olarak eklenecek.`}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <Button type="button" variant="ghost" size="sm" leftIcon={<Plus />} disabled={sending} onClick={() => setRows([...rows, toRow(EMPTY)])}>
                  Satır ekle
                </Button>
              </>
            )}
          </ModalBody>
          <ModalFooter>
            {rows === null ? (
              <>
                <Button type="button" variant="secondary" onClick={() => openTable([])}>Elle yaz</Button>
                <Button type="button" onClick={readText}>Listeyi oku</Button>
              </>
            ) : (
              <>
                <p role="status" className="text-xs text-muted sm:mr-auto">
                  {sending ? `${progress} / ${count} kişi işlendi` : checked && problems > 0 ? `${problems} satır düzeltme bekliyor` : ""}
                </p>
                <Button type="button" variant="secondary" disabled={sending} onClick={() => { setRows(null); setError(null); }}>
                  Geri
                </Button>
                <Button type="submit" loading={sending} disabled={count === 0 || blocked}>
                  {count > 0 ? `${count} kişiyi ekle` : "Ekle"}
                </Button>
              </>
            )}
          </ModalFooter>
        </form>
      </Modal>
      {confirmDialog}
    </>
  );
}
