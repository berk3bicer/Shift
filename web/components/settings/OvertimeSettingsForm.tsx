"use client";

import { useState } from "react";
import type { BreakTypeDto, DailyWorkDto, LaborCheckSettingsDto, OvertimeSettingsDto, PulseSettingsDto } from "@/lib/types";
import { updateOvertimeSettings, updateShiftPoolSettings, ApiClientError } from "@/lib/api-client";
import {
  Alert,
  ButtonLink,

  Card,
  Checkbox,
  CardBody,
  CardFooter,
  Field,
  FormSection,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";
import SaveButton from "./SaveButton";
import { useRouter } from "next/navigation";
import LaborCheckForm from "./LaborCheckForm";
import PublishReminderForm from "./PublishReminderForm";
import PulseSettingsForm from "./PulseSettingsForm";
import ClockModeForm from "./ClockModeForm";
import DailyWorkForm from "./DailyWorkForm";
import StaffPayForm from "./StaffPayForm";
import { usePilot } from "@/components/shell/PilotContext";

export default function OvertimeSettingsForm({
  initialSettings,
  laborCheck,
  reminderDays,
  pulse,
  showPay,
  poolMode,
  canEditPool,
  canEditClock,
  breakTypes,
  dailyWork,
}: {
  initialSettings: OvertimeSettingsDto;
  laborCheck: LaborCheckSettingsDto;
  reminderDays: number;
  pulse: PulseSettingsDto;
  showPay: boolean;
  poolMode: number;
  canEditPool: boolean;
  canEditClock: boolean; // giriş-çıkış yöntemi: sahip ya da izin verdiği rol
  breakTypes: BreakTypeDto[];
  dailyWork: DailyWorkDto | null; // yalnız sahibe gelir
}) {
  const pilot = usePilot();
  const router = useRouter();
  const [formData, setFormData] = useState<OvertimeSettingsDto>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setSaving(true);

    try {
      await updateOvertimeSettings(formData);
      setSuccess(true);
      router.refresh();
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Ayarlar kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  const [pool, setPool] = useState(poolMode);
  const [poolSaving, setPoolSaving] = useState(false);
  const [poolError, setPoolError] = useState<string | null>(null);
  const [poolSuccess, setPoolSuccess] = useState(false);

  async function onPoolSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPoolError(null);
    setPoolSuccess(false);
    setPoolSaving(true);
    try {
      await updateShiftPoolSettings(pool);
      setPoolSuccess(true);
      router.refresh();
      setTimeout(() => setPoolSuccess(false), 3000);
    } catch (err) {
      setPoolError(err instanceof ApiClientError ? err.message : "Havuz ayarı kaydedilemedi.");
    } finally {
      setPoolSaving(false);
    }
  }

  const num = (v: string) => Number(v);

  return (
    <>
      <PageHeader title="Ayarlar" description="Fazla mesai kuralları ve işletme tercihleri." />

      <div className="space-y-8 lg:space-y-9">
        {error && (
          <Alert tone="danger" title="Kaydedilemedi" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert tone="success" onDismiss={() => setSuccess(false)}>
            Ayarlar kaydedildi.
          </Alert>
        )}

        {!canEditPool && (
          <Alert tone="info">
            {pilot ? "Mesai kurallarını" : "Mesai ve ücret kurallarını"} yalnız işletme sahibi değiştirir. Burada görüntüleyebilirsin.
          </Alert>
        )}

        {dailyWork && <DailyWorkForm initial={dailyWork} />}

        <ClockModeForm requireQr={initialSettings.requireQrClock} trackBreaks={initialSettings.trackBreaks} breakTypes={breakTypes} canEdit={canEditClock} />

        <form onSubmit={onSubmit}>
          <fieldset disabled={!canEditPool} className="min-w-0 space-y-8 lg:space-y-9">
            <FormSection title="Fazla mesai" description={pilot ? "Haftalık eşik ve gece çalışma penceresi." : "Eşik, çarpanlar ve gece çalışma penceresi."}>
              <Card>
                <CardBody className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Haftalık mesai eşiği"
                      htmlFor="ot-threshold"
                      hint="Saat. Bu süreyi aşan çalışma fazla mesai sayılır (İş Kanunu: 45)."
                    >
                      <Input
                        id="ot-threshold"
                        type="number"
                        step="0.5"
                        min="0"
                        value={formData.weeklyOvertimeThresholdHours}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            weeklyOvertimeThresholdHours: num(e.target.value),
                          })
                        }
                      />
                    </Field>
                    {!pilot && (
                      <>
                      <Field label="Fazla mesai çarpanı" htmlFor="ot-multiplier" hint="Katsayı (×). %50 zam için 1,5.">
                        <Input
                          id="ot-multiplier"
                          type="number"
                          step="0.1"
                          min="1"
                          value={formData.overtimeMultiplier}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              overtimeMultiplier: num(e.target.value),
                            })
                          }
                        />
                      </Field>
                      <Field label="Gece çalışma çarpanı" htmlFor="ot-night" hint="Katsayı (×).">
                        <Input
                          id="ot-night"
                          type="number"
                          step="0.1"
                          min="1"
                          value={formData.nightMultiplier}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              nightMultiplier: num(e.target.value),
                            })
                          }
                        />
                      </Field>
                      <Field label="Hafta sonu çarpanı" htmlFor="ot-weekend" hint="Katsayı (×).">
                        <Input
                          id="ot-weekend"
                          type="number"
                          step="0.1"
                          min="1"
                          value={formData.weekendMultiplier}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              weekendMultiplier: num(e.target.value),
                            })
                          }
                        />
                      </Field>
                      <Field label="Resmi tatil çarpanı" htmlFor="ot-holiday" hint="Katsayı (×). Bayramlar tanınır, arife ve 28 Ekim 13.00'ten sonra.">
                        <Input
                          id="ot-holiday"
                          type="number"
                          step="0.1"
                          min="1"
                          value={formData.holidayMultiplier}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              holidayMultiplier: num(e.target.value),
                            })
                          }
                        />
                      </Field>
                      </>
                    )}
                  </div>

                  <div className="border-t border-line pt-6">
                    <h3 className="text-sm font-semibold text-ink">Gece çalışma penceresi</h3>
                    <p className="mb-4 mt-0.5 text-[13px] text-muted">
                      {!pilot && "Bu saat aralığına değen vardiyalar gece çarpanıyla primlenir (tüm vardiya). "}Varsayılan 20:00–06:00.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Gece başlangıcı" htmlFor="ot-night-start">
                        <Input
                          id="ot-night-start"
                          type="time"
                          value={formData.nightStart}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              nightStart: e.target.value,
                            })
                          }
                        />
                      </Field>
                      <Field label="Gece bitişi" htmlFor="ot-night-end">
                        <Input
                          id="ot-night-end"
                          type="time"
                          value={formData.nightEnd}
                          onChange={(e) => setFormData({ ...formData, nightEnd: e.target.value })}
                        />
                      </Field>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-3 border-t border-line pt-6">
                    <Checkbox
                      className="mt-0.5"
                      checked={formData.requireOvertimeApproval}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          requireOvertimeApproval: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <span className="block text-sm font-medium text-ink">Fazla mesai yönetici onayı zorunlu</span>
                      <span className="block text-[13px] text-muted">
                        {pilot
                          ? "Eşiği aşan hafta, sen onaylayana kadar onay bekler görünür. Saatler silinmez."
                          : "Eşiği aşan fazla mesaisi olan haftanın onaylanmadığı dönem kapatılamaz. Ücret yine ödenir."}
                      </span>
                    </span>
                  </label>

                  {!pilot && (
                    <label className="flex cursor-pointer items-start gap-3">
                      <Checkbox
                        className="mt-0.5"
                        checked={formData.premiumOnlyAffectedHours}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            premiumOnlyAffectedHours: e.target.checked,
                          })
                        }
                      />
                      <span>
                        <span className="block text-sm font-medium text-ink">
                          Gece, hafta sonu ve tatil primi yalnızca o saatlere uygulansın
                        </span>
                        <span className="block text-[13px] text-muted">
                          Kapalıyken geceye değen, hafta sonu ya da tatilde başlayan vardiyanın tüm saatleri primlenir.
                        </span>
                      </span>
                    </label>
                  )}
                </CardBody>
                {canEditPool && (
                  <CardFooter>
                    <SaveButton loading={saving} />
                  </CardFooter>
                )}
              </Card>
            </FormSection>

            <FormSection title="Giriş-çıkış esnekliği" description="Geç kalma, erken ve geç çıkma payı, mola.">
              <Card>
                <CardBody className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Geç giriş toleransı"
                      htmlFor="late-grace"
                      hint="Dakika. Vardiya başlangıcından bu kadar geç gelen kişi geç sayılmaz ve süresinden kesinti yapılmaz. 0 = tolerans yok."
                    >
                      <Input
                        id="late-grace"
                        type="number"
                        min="0"
                        max="60"
                        step="1"
                        value={formData.lateGraceMinutes}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            lateGraceMinutes: num(e.target.value),
                          })
                        }
                      />
                    </Field>
                    <Field
                      label="Erken çıkış toleransı"
                      htmlFor="early-grace"
                      hint="Dakika. Vardiya bitişinden bu kadar erken çıkan kişinin süresi vardiya sonuna tamamlanır."
                    >
                      <Input
                        id="early-grace"
                        type="number"
                        min="0"
                        max="60"
                        step="1"
                        value={formData.earlyLeaveGraceMinutes}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            earlyLeaveGraceMinutes: num(e.target.value),
                          })
                        }
                      />
                    </Field>
                  </div>
                  <p className="text-[13px] text-muted">
                    Tolerans aşılırsa gerçek giriş-çıkış saati esas alınır. Haberin olan bir gecikmeyi Puantaj sayfasından
                    tek tek onaylayıp kesintiyi kaldırabilirsin. Gerçek saat kayıtları hiçbir zaman değişmez.
                  </p>

                  <div className="space-y-4 border-t border-line pt-6">
                    <label className="flex cursor-pointer items-start gap-3">
                      <Checkbox
                        className="mt-0.5"
                        checked={formData.requireLateLeaveApproval}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            requireLateLeaveApproval: e.target.checked,
                          })
                        }
                      />
                      <span>
                        <span className="block text-sm font-medium text-ink">Geç çıkış onaya düşsün</span>
                        <span className="block text-[13px] text-muted">
                          Vardiyası bittikten sonra kalan kişinin fazla süresi, yönetici onaylayana kadar ücrete girmez.
                          Kapalıyken çıkış saatine kadar tamamı ödenir. İşletme sahibinin çıkışı onay beklemez.
                        </span>
                      </span>
                    </label>
                    {formData.requireLateLeaveApproval && (
                      <div className="grid gap-4 pl-7 sm:grid-cols-2">
                        <Field
                          label="Geç çıkış payı"
                          htmlFor="late-leave-grace"
                          hint="Dakika. Vardiya bitiminden bu kadar geç çıkan kişi onaya düşmez, süresinin tamamı ödenir."
                        >
                          <Input
                            id="late-leave-grace"
                            type="number"
                            min="0"
                            max="120"
                            step="1"
                            value={formData.lateLeaveGraceMinutes}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                lateLeaveGraceMinutes: num(e.target.value),
                              })
                            }
                          />
                        </Field>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
                    <Field
                      label="Puantaj yuvarlama"
                      htmlFor="clock-rounding"
                      hint="Hesaba giren giriş-çıkış en yakın dakikaya yuvarlanır. Gerçek saat değişmez."
                    >
                      <Select
                        id="clock-rounding"
                        value={formData.clockRoundingMinutes}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            clockRoundingMinutes: num(e.target.value),
                          })
                        }
                      >
                        <option value={0}>Yuvarlama yok</option>
                        <option value={5}>5 dakika</option>
                        <option value={10}>10 dakika</option>
                        <option value={15}>15 dakika</option>
                      </Select>
                    </Field>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Otomatik mola: eşik"
                      htmlFor="auto-break-after"
                      hint="Saat. Çalışma bu süreyi aşarsa mola düşülür. 0 = kapalı. İş Kanunu md. 68: 7,5 saatten uzun günde en az 1 saat ara dinlenmesi (eşik 7,5, süre 60). Kapalıyken çizelge ve puantaj saatleri molasız sayılır."
                    >
                      <Input
                        id="auto-break-after"
                        type="number"
                        min="0"
                        step="0.5"
                        value={formData.autoBreakAfterHours}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            autoBreakAfterHours: num(e.target.value),
                          })
                        }
                      />
                    </Field>
                    <Field label="Otomatik mola: düşülecek süre" htmlFor="auto-break-minutes" hint="Dakika.">
                      <Input
                        id="auto-break-minutes"
                        type="number"
                        min="0"
                        step="5"
                        value={formData.autoBreakMinutes}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            autoBreakMinutes: num(e.target.value),
                          })
                        }
                      />
                    </Field>
                  </div>

                </CardBody>
                {canEditPool && (
                  <CardFooter>
                    <SaveButton loading={saving} />
                  </CardFooter>
                )}
              </Card>
            </FormSection>
          </fieldset>
        </form>

        {!pilot && <StaffPayForm initial={showPay} canEdit={canEditPool} />}

        <PublishReminderForm initialDays={reminderDays} canEdit={canEditPool} />

        <PulseSettingsForm initial={pulse} canEdit={canEditPool} />

        <LaborCheckForm initial={laborCheck} canEdit={canEditPool} />

        <form onSubmit={onPoolSubmit}>
          <FormSection title="Vardiya havuzu" description="Personelin vardiya sunma ve alma kuralı.">
            <Card>
              <CardBody className="space-y-4">
                {poolError && (
                  <Alert tone="danger" title="Kaydedilemedi" onDismiss={() => setPoolError(null)}>
                    {poolError}
                  </Alert>
                )}
                {poolSuccess && (
                  <Alert tone="success" onDismiss={() => setPoolSuccess(false)}>
                    Havuz ayarı kaydedildi.
                  </Alert>
                )}
                <Field
                  label="Havuz modu"
                  htmlFor="pool-mode"
                  hint={
                    pool === 0
                      ? "Alma ve sunma işlemi anında uygulanır."
                      : pool === 1
                        ? "Talep Ana Sayfa'daki onay kuyruğuna düşer."
                        : "Personel havuzu kullanamaz."
                  }
                >
                  <Select
                    id="pool-mode"
                    value={pool}
                    disabled={!canEditPool}
                    onChange={(e) => setPool(num(e.target.value))}
                    wrapperClassName="sm:max-w-xs"
                  >
                    <option value={0}>Serbest</option>
                    <option value={1}>Yönetici onayı gerekir</option>
                    <option value={2}>Kapalı</option>
                  </Select>
                </Field>
                {!canEditPool && <p className="text-[13px] text-muted">Yalnız işletme sahibi değiştirir.</p>}
              </CardBody>
              {canEditPool && (
                <CardFooter>
                  <SaveButton loading={poolSaving} />
                </CardFooter>
              )}
            </Card>
          </FormSection>
        </form>

        {canEditPool && (
          <FormSection title="Hazır kurulum" description="Alanına göre hazır pozisyon, liste, görev ve eğitim kartları.">
            <Card>
              <CardBody className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">Var olanlara dokunmaz, seçtiklerini ekler.</p>
                <ButtonLink href="/hazir-kurulum" variant="secondary">Hazır kurulumu aç</ButtonLink>
              </CardBody>
            </Card>
          </FormSection>
        )}
      </div>
    </>
  );
}
