"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, Download, Sheet } from "lucide-react";
import {
  Alert, Button, ButtonLink, Card, EmptyState, Field, Input, PageHeader, PeriodLabel, PeriodNav, SegmentedControl, Select, Spinner, useConfirm,
} from "@/components/ui";
import {
  deletePayrollMapping, downloadZirve, fillPayrollFile, previewPayrollFile, previewZirve, readPayrollFile, savePayrollPeople,
} from "@/lib/api-client";
import { formatMonthYear } from "@/lib/date";
import { shiftMonth } from "@/lib/hours";
import {
  filledName, initialPicks, mappingProblem, peopleProblems, personLabel, pickedColumns, pickedMonth,
  type DayCodes, type PayrollFileDto, type PayrollOptions, type PayrollPreviewDto, type PayrollReadDto, type RowChoice,
} from "@/lib/payroll-file";
import ColumnsForm, { type FileSettings } from "./ColumnsForm";
import FileDrop from "./FileDrop";
import Fold from "./Fold";
import PeopleStep from "./PeopleStep";
import RowQuestions from "./RowQuestions";
import SummaryTable from "./SummaryTable";
import PreviewTable from "./PreviewTable";
import Step from "./Step";

const ASK_TEXT = "Programından bu ayın boş puantaj Excel ya da CSV dosyasını gönderir misin?";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : "İşlem yapılamadı.");

type Upload = { file: File; read: PayrollReadDto; settings: FileSettings };

export default function PayrollFileBoard({
  data,
  month,
  isCurrent,
  branches,
  branchId,
  branchName,
}: {
  data: PayrollFileDto;
  month: string; // yyyy-MM
  isCurrent: boolean;
  branches: number;
  branchId: string | null; // null: bütün şubeler
  branchName: string | null;
}) {
  const router = useRouter();
  const { confirm, confirmDialog } = useConfirm();
  const first = `${month}-01`;
  const monthLabel = formatMonthYear(first);
  const href = (m: string, all = !branchId) => `/cetvel/bordro-dosyasi?month=${m}${all ? "" : "&sube=tek"}`;

  const [step, setStep] = useState<2 | 3>(2);
  const [editPeople, setEditPeople] = useState(false);
  const [path, setPath] = // Kayıtlı düzeni olan her ay aynı yolu izler: yükle, özete bak, indir.
  useState<"template" | "zirve" | null>(data.mappings.length > 0 ? "template" : null);
  // Dosya yalnız burada, tarayıcı belleğinde durur.
  const [upload, setUpload] = useState<Upload | null>(null);
  const [rows, setRows] = useState<Record<string, RowChoice>>({});
  const [exclude, setExclude] = useState<string[]>([]);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"read" | "save" | "download" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<{ key: string; preview?: PayrollPreviewDto; error?: string } | null>(null);
  const working = useRef(false); // çift dokunuşta ikinci istek gitmesin

  const people = peopleProblems(data.people, exclude);
  const current = !people.ready || editPeople ? 1 : step;

  const options: PayrollOptions | null = upload && {
    month: first,
    branchId,
    sheet: upload.read.sheet,
    headerRow: upload.read.headerRow,
    firstRow: upload.read.firstRow,
    columns: pickedColumns(upload.settings.picks),
    dayCodes: Object.values(pickedColumns(upload.settings.picks)).some((f) => f.startsWith("day:")) ? (upload.settings.dayCodes as DayCodes) : null,
    writeZeros: upload.settings.writeZeros,
    decimalSeparator: upload.settings.decimalSeparator,
    rows,
    exclude,
  };

  // Önizleme: girdisi değiştikçe yeniden istenir, geç gelen eski yanıt atılır.
  const body = current !== 3 ? null : path === "zirve" ? { month: first, branchId, exclude } : options;
  const key = body && JSON.stringify([path, body, upload?.file.name, upload?.file.lastModified, attempt]);
  const latest = useRef({ body, file: upload?.file });
  useEffect(() => {
    latest.current = { body, file: upload?.file };
  });
  useEffect(() => {
    const { body, file } = latest.current;
    if (!key || !body) return;
    let stale = false;
    const request = path === "zirve" ? previewZirve(body as { month: string; branchId: string | null; exclude: string[] }) : previewPayrollFile(file!, body as PayrollOptions);
    request.then(
      (preview) => { if (!stale) setShown({ key, preview }); },
      (e) => { if (!stale) setShown({ key, error: errMsg(e) }); },
    );
    return () => { stale = true; };
  }, [key, path, data]);

  const fresh = shown?.key === key ? shown : null;
  const preview = fresh?.preview ?? shown?.preview; // yenilenirken eskisi soluk durur

  async function run(what: NonNullable<typeof busy>, action: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(what);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errMsg(e));
      window.scrollTo({ top: 0 });
      if (what === "save") router.refresh();
    } finally {
      working.current = false;
      setBusy(null);
    }
  }

  const change = (apply: () => void) => {
    setDownloaded(false);
    apply();
  };

  const save = (items: { userId: string; code?: string; basis?: number; endDate?: string }[]) =>
    run("save", async () => {
      await savePayrollPeople(items);
      router.refresh();
    });

  const setOut = (ids: string[], out: boolean) =>
    change(() => setExclude((list) => (out ? [...new Set([...list, ...ids])] : list.filter((id) => !ids.includes(id)))));

  const load = (file: File, at: { sheet?: string; headerRow?: number; firstRow?: number } = {}) =>
    run("read", async () => {
      const read = await readPayrollFile(file, at);
      const settings: FileSettings = {
        picks: initialPicks(read.columns),
        dayCodes: read.dayCodes ?? {},
        writeZeros: read.writeZeros,
        decimalSeparator: read.decimalSeparator,
      };
      setShown(null);
      setRows({});
      setDownloaded(false);
      setUpload({ file, read, settings });
      // Tanınan düzende sorulacak bir şey yok: doğrudan önizleme.
      if (read.mappingId && !mappingProblem(settings.picks, settings.dayCodes)) setStep(3);
    });

  const download = () =>
    run("download", async () => {
      if (path === "zirve") await downloadZirve(first, branchId, exclude);
      else await fillPayrollFile(upload!.file, options!, filledName(upload!.file.name));
      setDownloaded(true);
    });

  const choosePath = (next: "template" | "zirve") =>
    change(() => {
      setPath(next);
      setShown(null);
      setError(null);
    });

  async function removeMapping(mapping: { id: string; name: string }) {
    const ok = await confirm({ title: `${mapping.name} silinsin mi?`, description: "Bu düzendeki sütun seçimleri unutulur, dosyaların durur.", confirmLabel: "Düzeni sil", tone: "danger" });
    if (ok) {
      await run("save", async () => {
        await deletePayrollMapping(mapping.id);
        router.refresh();
      });
    }
  }

  const problem = upload && mappingProblem(upload.settings.picks, upload.settings.dayCodes);
  const noCode = path === "zirve" ? people.inFile.filter((p) => !p.code) : [];
  const questions = path === "template" ? (preview?.rows.filter((r) => !r.userId || r.note || String(r.row) in rows) ?? []) : [];
  const numberOffers = path === "template"
    ? (preview?.rows.filter((r) => r.userId && r.suggestedCode && String(r.row) in rows && data.people.find((p) => p.userId === r.userId)?.code !== r.suggestedCode) ?? [])
    : [];
  const absent = preview?.missingPeople.filter((p) => !p.unassigned) ?? [];
  const unassigned = preview?.missingPeople.filter((p) => p.unassigned) ?? [];

  return (
    <div>
      {confirmDialog}
      <PageHeader
        title="Bordro dosyası"
        description="Ayın günlerini ve saatlerini müşavirin dosyasına yaz."
        actions={
          <PeriodNav label="Ay" className="max-sm:min-w-0 max-sm:flex-1 max-sm:justify-between">
            <ButtonLink href={href(shiftMonth(month, -1))} variant="ghost" iconOnly aria-label="Önceki ay" title="Önceki ay">
              <ChevronLeft />
            </ButtonLink>
            <PeriodLabel>{monthLabel}</PeriodLabel>
            {isCurrent ? (
              <span className="size-10 desk:size-9" />
            ) : (
              <ButtonLink href={href(shiftMonth(month, 1))} variant="ghost" iconOnly aria-label="Sonraki ay" title="Sonraki ay">
                <ChevronRight />
              </ButtonLink>
            )}
          </PeriodNav>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {branches > 1 && (
            <SegmentedControl<string>
              label="Şube"
              value={branchId ? "one" : "all"}
              onChange={(v) => router.push(href(month, v === "all"))}
              options={[{ value: "one", label: branchName ?? "Seçili şube" }, { value: "all", label: "Bütün şubeler" }]}
            />
          )}
          {branchId && <p className="text-[13px] font-medium text-ink">Yalnız {branchName} şubesinin kişileri</p>}
          <Link href={`/cetvel?month=${month}${branchId ? "" : "&sube=tumu"}`} className="text-[13px] text-muted underline underline-offset-4">
            Puantaj cetveline dön
          </Link>
        </div>
      </PageHeader>

      <div className="space-y-4">
        {error && <Alert tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

        {!data.ended ? (
          <Card>
            <EmptyState
              icon={<Sheet />}
              title={`${monthLabel} henüz bitmedi`}
              description="Dosya ay bitince hazırlanır."
              action={<ButtonLink href={href(shiftMonth(month, -1))} variant="secondary">Geçen aya bak</ButtonLink>}
            />
          </Card>
        ) : data.people.length === 0 ? (
          <Card>
            <EmptyState icon={<Sheet />} title="Bu ay dosyaya girecek kimse yok" description="Başka bir ay ya da şube seç." />
          </Card>
        ) : (
          <>
            {!data.closed && (
              <Alert tone="warning">
                Ay kapatılmadı, rakamlar sonradan değişebilir.{" "}
                <Link href={`/payroll?month=${month}`} className="font-medium underline underline-offset-2">Bordroda kapat</Link>
              </Alert>
            )}

            <Step
              title="Kişiler hazır mı"
              open={current === 1}
              done={people.ready}
              summary={`${people.inFile.length} kişi hazır${exclude.length ? `, ${exclude.length} kişi dosyaya girmiyor` : ""}`}
              onEdit={() => setEditPeople(true)}
            >
              <PeopleStep
                people={data.people}
                exclude={exclude}
                month={month}
                saving={busy === "save"}
                onBasis={(ids, basis) => change(() => void save(ids.map((userId) => ({ userId, basis }))))}
                onExclude={setOut}
                onEndDate={(userId, endDate) => void save([{ userId, endDate }])}
                onDone={() => setEditPeople(false)}
              />
            </Step>

            <Step
              title="Hangi dosya"
              open={current === 2}
              done={current === 3}
              summary={path === "zirve" ? "Zirve düzeni" : upload && `${upload.file.name}, ${Object.keys(pickedColumns(upload.settings.picks)).length} sütun`}
              onEdit={current === 3 ? () => setStep(2) : undefined}
            >
              <div className="space-y-4 px-5 py-4 max-sm:px-4">
                <div role="group" aria-label="Dosya yolu" className="grid gap-3 sm:grid-cols-2">
                  {([
                    ["template", "Müşavirin dosyasını doldur", "Luca, Logo, Mikro ve diğerleri"],
                    ["zirve", "Zirve düzeni", "Zirve'nin okuduğu hazır tablo"],
                  ] as const).map(([value, label, hint]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={path === value}
                      onClick={() => choosePath(value)}
                      className="rounded-xl border border-line-strong px-4 py-3 text-left transition-[border-color,background-color,scale] duration-150 hover:bg-subtle active:scale-[0.98] aria-pressed:border-ink aria-pressed:bg-subtle motion-reduce:active:scale-100"
                    >
                      <span className="block text-sm font-semibold text-ink">{label}</span>
                      <span className="block text-[13px] text-muted">{hint}</span>
                    </button>
                  ))}
                </div>

                {path === "template" && (
                  <>
                    <FileDrop fileName={upload?.file.name} loading={busy === "read"} onFile={(f) => void load(f)} onProblem={setError} />

                    {upload ? (
                      <>
                        <p role="status" className="text-sm text-ink">
                          {upload.read.mappingId
                            ? "Geçen ayki düzenle aynı, sütunlar hazır."
                            : upload.read.looksLike
                              ? `${upload.read.looksLike} dosyasına benziyor. Önerileri gözden geçir.`
                              : "Her sütuna ne yazılacağını seç."}
                        </p>

                        <Fold key={`${upload.file.name}-${upload.file.lastModified}`} title="Sütunlar" initial={!upload.read.mappingId} force={!!problem}>
                          <ColumnsForm
                            columns={upload.read.columns}
                            settings={upload.settings}
                            csv={upload.read.kind === "text"}
                            onChange={(settings) => change(() => setUpload({ ...upload, settings }))}
                            layout={
                              <div className="grid gap-3 sm:grid-cols-3">
                                {upload.read.sheets.length > 1 && (
                                  <Field label="Hangi sayfa?" htmlFor="pf-sheet">
                                    <Select id="pf-sheet" value={upload.read.sheet ?? ""} onChange={(e) => void load(upload.file, { sheet: e.target.value })}>
                                      {upload.read.sheets.map((s) => <option key={s} value={s}>{s}</option>)}
                                    </Select>
                                  </Field>
                                )}
                                {([["headerRow", "Başlıklar kaçıncı satırda?"], ["firstRow", "İlk kişi kaçıncı satırda?"]] as const).map(([name, label]) => (
                                  <Field key={name} label={label} htmlFor={`pf-${name}`}>
                                    <Input
                                      key={upload.read[name]}
                                      id={`pf-${name}`}
                                      type="number"
                                      inputMode="numeric"
                                      min={1}
                                      defaultValue={upload.read[name]}
                                      onBlur={(e) => {
                                        const value = Number(e.target.value);
                                        if (value >= 1 && value !== upload.read[name]) {
                                          void load(upload.file, { sheet: upload.read.sheet ?? undefined, headerRow: upload.read.headerRow, firstRow: upload.read.firstRow, [name]: value });
                                        }
                                      }}
                                      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                                    />
                                  </Field>
                                ))}
                              </div>
                            }
                          />
                        </Fold>
                      </>
                    ) : (
                      <>
                        <Fold title="Müşavirine sor">
                          <p className="rounded-lg bg-subtle px-3 py-2 text-[13px] text-ink-soft">{ASK_TEXT}</p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="mt-1"
                            leftIcon={<Copy />}
                            onClick={() => navigator.clipboard.writeText(ASK_TEXT).then(() => setCopied(true), () => setError("Kopyalanamadı. Metni elle seç."))}
                          >
                            {copied ? "Kopyalandı" : "Metni kopyala"}
                          </Button>
                        </Fold>
                        {data.mappings.length > 0 && (
                          <Fold title="Kayıtlı düzenler">
                            <p className="text-[13px] text-muted">Aynı düzende dosya yüklersen sütunlar hazır gelir.</p>
                            <ul className="divide-y divide-line">
                              {data.mappings.map((m) => (
                                <li key={m.id} className="flex items-center justify-between gap-3 py-1">
                                  <span className="min-w-0 break-words text-sm text-ink">{m.name}</span>
                                  <Button type="button" variant="ghost" size="sm" aria-label={`${m.name}: sil`} disabled={busy === "save"} onClick={() => void removeMapping(m)}>Sil</Button>
                                </li>
                              ))}
                            </ul>
                          </Fold>
                        )}
                      </>
                    )}

                    {upload && (
                      <div className="flex flex-wrap items-center gap-3">
                        <Button type="button" disabled={!!problem} loading={busy === "read"} onClick={() => setStep(3)}>Önizlemeyi göster</Button>
                        {problem && <p role="status" className="text-[13px] text-warning-ink">{problem}</p>}
                      </div>
                    )}
                  </>
                )}

                {path === "zirve" && (
                  <>
                    <p className="text-sm text-ink-soft">
                      Zirve&apos;de Puantaj Bilgilerini Dosyadan Doldur ekranında sütun numaralarını bu sırayla yaz; 11 fazla mesai, 12 ad soyad. İlk aktarımı bir kişiyle dene.
                    </p>
                    <Button type="button" onClick={() => setStep(3)}>Önizlemeyi göster</Button>
                  </>
                )}
              </div>
            </Step>

            <Step title="Kontrol et ve indir" open={current === 3}>
              <div className="space-y-4 px-5 py-4 max-sm:px-4">
                {noCode.length > 0 && (
                  <form
                    className="space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const items = noCode.flatMap((p) => (codes[p.userId]?.trim() ? [{ userId: p.userId, code: codes[p.userId].trim() }] : []));
                      if (items.length) void save(items);
                    }}
                  >
                    <p className="text-sm font-medium text-ink">{noCode.length} kişinin personel numarası yok</p>
                    <p className="text-[13px] text-muted">Müşavirin programındaki numarayı yaz. TC kimlik numarası yazma.</p>
                    {noCode.map((p) => (
                      <label key={p.userId} className="flex items-center justify-between gap-3 text-sm text-ink">
                        <span className="min-w-0 break-words">{p.name}</span>
                        <Input className="w-32! shrink-0" maxLength={30} value={codes[p.userId] ?? ""} onChange={(e) => setCodes({ ...codes, [p.userId]: e.target.value })} />
                      </label>
                    ))}
                    <Button type="submit" variant="secondary" size="sm" loading={busy === "save"}>Numaraları kaydet</Button>
                  </form>
                )}

                {fresh?.error ? (
                  <Alert tone="danger">
                    <p>{fresh.error}</p>
                    <Button type="button" variant="secondary" size="sm" className="mt-2" onClick={() => setAttempt((n) => n + 1)}>Tekrar dene</Button>
                  </Alert>
                ) : !preview ? (
                  <p role="status" className="flex items-center gap-2 text-sm text-muted"><Spinner /> Tablo hazırlanıyor</p>
                ) : (
                  <div aria-busy={!fresh} className="space-y-4 transition-opacity duration-150 aria-busy:opacity-60">
                    {preview.blockers.map((b) => (
                      <Alert key={b.kind + b.text} tone="danger">
                        <p>{b.text}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {b.kind === "uncertain" && <ButtonLink href={`/timeclock?month=${month}`} variant="secondary" size="sm">Puantajı aç</ButtonLink>}
                          {b.kind === "mapping" && <Button type="button" variant="secondary" size="sm" onClick={() => setStep(2)}>Sütunlara dön</Button>}
                          {b.kind === "end" && <Button type="button" variant="secondary" size="sm" onClick={() => setEditPeople(true)}>Günü yaz</Button>}
                          {b.kind === "basis" && <Button type="button" variant="secondary" size="sm" onClick={() => setEditPeople(true)}>Seçim yap</Button>}
                          {b.userIds.length > 0 && (
                            <Button type="button" variant="secondary" size="sm" onClick={() => setOut(b.userIds, true)}>Bu kişileri dosyadan çıkar</Button>
                          )}
                        </div>
                      </Alert>
                    ))}

                    <RowQuestions
                      rows={questions}
                      others={preview.missingPeople}
                      people={data.people}
                      onChoose={(choices) => change(() => setRows((prev) => ({ ...prev, ...choices })))}
                    />

                    {numberOffers.map((r) => {
                      const old = data.people.find((p) => p.userId === r.userId)?.code;
                      return (
                      <Button key={r.row} type="button" variant="secondary" size="sm" className="h-auto! min-h-10 whitespace-normal! py-1.5 text-left" disabled={busy === "save"} onClick={() => void save([{ userId: r.userId!, code: r.suggestedCode! }])}>
                        {r.name} için {old ? `${old} yerine ${r.suggestedCode} kaydet` : `${r.suggestedCode} numarasını kaydet`}
                      </Button>
                      );
                    })}

                    <SummaryTable preview={preview} />

                    {[{ title: "Dosyada satırı yok. Satır eklenmez, müşavirinden güncel listeli dosya iste.", list: absent }, { title: "Satırı seçilmedi.", list: unassigned }].map(
                      ({ title, list }) =>
                        list.length > 0 && (
                          <Alert key={title} tone="warning" title={title}>
                            <ul>{list.map((p) => <li key={p.userId}>{personLabel(p)}</li>)}</ul>
                          </Alert>
                        ),
                    )}
                    {preview.warnings.length > 0 && (
                      <ul className="space-y-1 text-[13px] text-warning-ink">
                        {preview.warnings.map((w) => <li key={w}>{w}</li>)}
                      </ul>
                    )}

                    <Fold title="Dosyadaki bütün hücreler">
                      <p className="mb-2 text-[13px] text-muted">Renkli kutular dosyaya yazılacak.</p>
                      <div className="-mx-5 border-y border-line max-sm:-mx-4">
                        <PreviewTable preview={preview} separator={path === "zirve" ? "," : upload?.settings.decimalSeparator ?? ","} />
                      </div>
                    </Fold>
                  </div>
                )}

                {fresh?.preview?.monthMismatch && (
                  <Alert tone="warning" title="Dosyanın ayı farklı olabilir">
                    Dosyada {fresh.preview.monthMismatch} yazıyor, sen {pickedMonth(monthLabel)} seçtin.
                  </Alert>
                )}

                <div>
                  <Button type="button" size="lg" className="max-sm:w-full" leftIcon={<Download />} loading={busy === "download"} disabled={!fresh?.preview?.canDownload} onClick={() => void download()}>
                    Dosyayı indir
                  </Button>
                  {downloaded && <p role="status" className="mt-2 text-sm font-medium text-ink">Dosya indi. İlk aktarımı bir kişiyle dene.</p>}
                  <p className="mt-2 text-[13px] text-muted">SGK günü ve eksik gün nedeni yazılmaz; bordro programı ya da müşavir hesaplar.</p>
                </div>
              </div>
            </Step>
          </>
        )}
      </div>
    </div>
  );
}
