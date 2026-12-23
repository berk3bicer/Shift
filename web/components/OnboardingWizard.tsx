"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createBranch, createPosition, ApiClientError } from "@/lib/api-client";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import { Alert, Button, Card, CardBody, Field, Input } from "@/components/ui";
import { Check, ChevronLeft, Plus } from "lucide-react";
import { positionTone } from "@/lib/position-color";
import type { BranchDto, PositionDto } from "@/lib/types";

// Kafe için hazır pozisyon önerileri (tek tıkla ekle). Renkler backend #RRGGBB kuralına uyar.
const SUGGESTED = [
  { name: "Barista", colorCode: "#22C55E" },
  { name: "Kasiyer", colorCode: "#3B82F6" },
  { name: "Komi", colorCode: "#F59E0B" },
];

// Manuel eklenen pozisyonlara döngüsel varsayılan renk ata (kullanıcı sonra değiştirebilir).
const PALETTE = ["#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316", "#6366F1"];

type CreatedPosition = { id: string; name: string; colorCode: string };

export default function OnboardingWizard({
  initialBranches,
  initialPositions,
}: {
  initialBranches: BranchDto[];
  initialPositions: PositionDto[];
}) {
  const router = useRouter();

  // Devam (resume): zaten kurulu şube varsa branchId'yi al ve doğrudan Adım 2'den başla.
  const existingBranch = initialBranches[0] ?? null;
  const [branchId, setBranchId] = useState<string | null>(existingBranch?.id ?? null);
  const [branchName, setBranchName] = useState(existingBranch?.name ?? "");
  const [branchAddress, setBranchAddress] = useState(existingBranch?.address ?? "");

  const [positions, setPositions] = useState<CreatedPosition[]>(
    initialPositions.map((p) => ({ id: p.id, name: p.name, colorCode: p.colorCode ?? "#64748B" })),
  );

  const [step, setStep] = useState<1 | 2 | 3>(existingBranch ? 2 : 1);
  const [newPosName, setNewPosName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Aynı ada 2. pozisyon POST'u backend'de unique index'e düşer → UI'da baştan engelle.
  const takenNames = useMemo(
    () => new Set(positions.map((p) => p.name.trim().toLocaleLowerCase("tr"))),
    [positions],
  );
  const isTaken = (name: string) => takenNames.has(name.trim().toLocaleLowerCase("tr"));

  async function submitBranch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!branchName.trim()) {
      setError("Şube adı gerekli.");
      return;
    }
    // Zaten kurulu şube varsa yeniden POST'lamadan Adım 2'ye geç (çift kayıt yok).
    if (branchId) {
      setStep(2);
      return;
    }
    setBusy(true);
    try {
      const { branchId: newId } = await createBranch({
        name: branchName.trim(),
        address: branchAddress.trim() || null,
        latitude: null,
        longitude: null,
      });
      setBranchId(newId);
      setStep(2);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Şube oluşturulamadı.");
    } finally {
      setBusy(false);
    }
  }

  async function addPosition(name: string, colorCode: string) {
    setError(null);
    const clean = name.trim();
    if (!clean) return;
    if (isTaken(clean)) {
      setError(`"${clean}" zaten ekli.`);
      return;
    }
    setBusy(true);
    try {
      const { positionId } = await createPosition({ name: clean, colorCode, hourlyRate: null });
      setPositions((prev) => [...prev, { id: positionId, name: clean, colorCode }]);
      setNewPosName("");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Pozisyon oluşturulamadı.");
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    // Kök yönlendirme artık şube > 0 gördüğünden dashboard'a düşer; doğrudan oraya gidiyoruz.
    router.replace("/dashboard");
    router.refresh();
  }

  const manualColor = PALETTE[positions.length % PALETTE.length];

  const TITLES: Record<1 | 2 | 3, { title: string; description: string }> = {
    1: { title: "İlk şubeni ekle", description: "İşletmenin şube adını yaz. Adresi sonra da ekleyebilirsin." },
    2: { title: "Pozisyonları belirle", description: "Ekibinde hangi görevler var? Hazır önerileri ekle ya da kendin yaz." },
    3: { title: "Kurulum hazır", description: "Her şey tamam. Panele geçip vardiya planlamaya başlayabilirsin." },
  };
  const t = TITLES[step];

  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center bg-canvas px-4 py-10 sm:justify-center sm:py-16">
      <div className="w-full max-w-xl">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <ShiftleMark className="size-9" />
          <Wordmark className="text-[26px] text-ink" />
        </div>

        <div className="mb-5" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step} aria-label="Kurulum adımı">
          <p className="mb-2 text-xs text-muted">Adım {step} / 3</p>
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className={`h-1 rounded-full ${n <= step ? "bg-primary" : "bg-line-strong"}`} />
            ))}
          </div>
        </div>

        <Card>
          <CardBody className="space-y-5 p-6 sm:p-8">
            <div>
              <h1 className="text-title text-ink">{t.title}</h1>
              <p className="mt-1.5 text-sm text-muted">{t.description}</p>
            </div>

            {error && <Alert tone="danger">{error}</Alert>}

            {/* ── Adım 1 — Şube ── */}
            {step === 1 && (
              <form onSubmit={submitBranch} className="space-y-4">
                <Field label="Şube adı" htmlFor="branchName">
                  <Input
                    id="branchName"
                    type="text"
                    required
                    maxLength={150}
                    controlSize="lg"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="Merkez Şube"
                  />
                </Field>
                <Field label="Adres" htmlFor="branchAddress" optional>
                  <Input
                    id="branchAddress"
                    type="text"
                    maxLength={300}
                    controlSize="lg"
                    value={branchAddress ?? ""}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    placeholder="Bağdat Cad. No:1, İstanbul"
                  />
                </Field>
                <Button type="submit" size="lg" fullWidth loading={busy}>
                  Devam
                </Button>
              </form>
            )}

            {/* ── Adım 2 — Pozisyonlar ── */}
            {step === 2 && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <p className="text-[13px] font-medium text-ink-soft">Hazır öneriler</p>
                  <div className="flex flex-wrap gap-2">
                    {SUGGESTED.map((s) => {
                      const added = isTaken(s.name);
                      return (
                        <Button
                          key={s.name}
                          type="button"
                          variant="secondary"
                          disabled={added || busy}
                          onClick={() => addPosition(s.name, s.colorCode)}
                          leftIcon={
                            <span
                              aria-hidden="true"
                              className="size-2.5 rounded-full"
                              style={{ backgroundColor: positionTone(s.colorCode) }}
                            />
                          }
                          rightIcon={added ? <Check /> : <Plus />}
                        >
                          {s.name}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addPosition(newPosName, manualColor);
                  }}
                >
                  <Field label="Kendi pozisyonun" htmlFor="newPos">
                    <div className="flex gap-2">
                      <Input
                        id="newPos"
                        type="text"
                        maxLength={100}
                        controlSize="lg"
                        value={newPosName}
                        onChange={(e) => setNewPosName(e.target.value)}
                        placeholder="Örn. Müdür"
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="lg"
                        disabled={busy || !newPosName.trim() || isTaken(newPosName)}
                      >
                        Ekle
                      </Button>
                    </div>
                  </Field>
                </form>

                {positions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[13px] font-medium text-ink-soft">Eklenenler ({positions.length})</p>
                    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
                      {positions.map((p) => (
                        <li key={p.id} className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm text-ink">
                          <span
                            aria-hidden="true"
                            className="size-2.5 rounded-full"
                            style={{ backgroundColor: positionTone(p.colorCode) }}
                          />
                          {p.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {positions.length === 0 && (
                  <p className="text-xs text-muted">Devam etmek için en az bir pozisyon ekle.</p>
                )}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <Button type="button" variant="secondary" size="lg" leftIcon={<ChevronLeft />} onClick={() => setStep(1)}>
                    Geri
                  </Button>
                  <Button type="button" size="lg" disabled={positions.length === 0} onClick={() => setStep(3)}>
                    Devam
                  </Button>
                </div>
              </div>
            )}

            {/* ── Adım 3 — Bitir ── */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="rounded-lg border border-line bg-subtle p-4 text-sm text-muted">
                  <p className="font-medium text-ink">Kurulum özeti</p>
                  <p className="mt-1">
                    <span className="font-semibold text-ink">1</span> şube ({branchName || existingBranch?.name}) ve{" "}
                    <span className="font-semibold text-ink">{positions.length}</span> pozisyon kuruldu.
                  </p>
                  <p className="mt-1">{positions.map((p) => p.name).join(", ")}</p>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Button type="button" variant="secondary" size="lg" leftIcon={<ChevronLeft />} onClick={() => setStep(2)}>
                    Geri
                  </Button>
                  <Button type="button" size="lg" onClick={finish}>
                    Panele git
                  </Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
