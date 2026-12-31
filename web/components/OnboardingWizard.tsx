"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBranch, ApiClientError } from "@/lib/api-client";
import ShiftleMark from "@/components/brand/ShiftleMark";
import Wordmark from "@/components/brand/Wordmark";
import SectorPack from "@/components/setup/SectorPack";
import { Alert, Button, Card, CardBody, Field, Input } from "@/components/ui";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/cn";
import { addedText } from "@/lib/sector-pack";
import type { BranchDto, SectorApplyResult, SectorPackDto } from "@/lib/types";

export default function OnboardingWizard({
  initialBranches,
  initialPack,
}: {
  initialBranches: BranchDto[];
  initialPack: SectorPackDto | null;
}) {
  const router = useRouter();

  // Devam (resume): zaten kurulu şube varsa branchId'yi al ve doğrudan Adım 2'den başla.
  const existingBranch = initialBranches[0] ?? null;
  const [branchId, setBranchId] = useState<string | null>(existingBranch?.id ?? null);
  const [branchName, setBranchName] = useState(existingBranch?.name ?? "");
  const [branchAddress, setBranchAddress] = useState(existingBranch?.address ?? "");

  const [step, setStep] = useState<1 | 2 | 3>(existingBranch ? 2 : 1);
  const [packName, setPackName] = useState(initialPack?.name ?? "");
  const [added, setAdded] = useState<SectorApplyResult | null>(null); // null = boş başlandı
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  function finish() {
    // Kök yönlendirme artık şube > 0 gördüğünden dashboard'a düşer; doğrudan oraya gidiyoruz.
    router.replace("/dashboard");
    router.refresh();
  }

  const TITLES: Record<1 | 2 | 3, { title: string; description: string }> = {
    1: { title: "İlk şubeni ekle", description: "İşletmenin şube adını yaz. Adresi sonra da ekleyebilirsin." },
    2: {
      title: "Hazır kurulumun",
      description: initialPack
        ? `${packName} için hazırladık. İstemediğini çıkar. Kurduktan sonra adını, maddesini, gününü istediğin zaman değiştirirsin.`
        : "Hazır listeler şu an açılamadı. Boş başlayıp sonra Ayarlar'daki Hazır kurulum'dan ekleyebilirsin.",
    },
    3: {
      title: "Kurulum hazır",
      description: added ? "Hazır gelenleri istediğin zaman değiştirebilirsin." : "Şuben hazır, gerisini istediğin zaman eklersin.",
    },
  };
  const t = TITLES[step];
  const summary = added && addedText(added);
  const places = added
    ? [
        { count: added.positions, what: "Pozisyonlar", where: "Ekip" },
        { count: added.lists, what: "Kontrol listeleri", where: "Kontrol Listeleri" },
        { count: added.tasks, what: "Favori görevler", where: "Görevler, Favoriler" },
        { count: added.cards, what: "Eğitim kartları", where: "Eğitim ve Beceri" },
      ].filter((p) => p.count > 0)
    : [];

  const back = (
    <Button type="button" variant="secondary" size="lg" leftIcon={<ChevronLeft />} onClick={() => setStep(1)}>
      Geri
    </Button>
  );
  const blank = (
    <Button type="button" variant="ghost" size="lg" onClick={() => { setAdded(null); setStep(3); }}>
      Boş başla
    </Button>
  );

  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center bg-canvas px-4 py-10 sm:justify-center sm:py-16">
      <div className={cn("w-full", step === 2 ? "max-w-2xl" : "max-w-xl")}>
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
          <CardBody className="space-y-5 p-4 sm:p-8">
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

            {/* ── Adım 2 — Hazır kurulum (Geri'ye basınca seçimler kaybolmasın diye gizlenir) ── */}
            {branchId && (
              <div hidden={step !== 2}>
                {initialPack ? (
                  <SectorPack
                    initialPack={initialPack}
                    submitLabel="Seçilenleri kur"
                    onPack={(p) => setPackName(p.name)}
                    onDone={(result) => { setAdded(result); setStep(3); }}
                    secondary={<>{back}{blank}</>}
                  />
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {back}
                    {blank}
                  </div>
                )}
              </div>
            )}

            {/* ── Adım 3 — Bitir ── */}
            {step === 3 && (
              <div className="space-y-5">
                <div className="rounded-lg border border-line bg-subtle p-4 text-sm text-muted">
                  <p className="font-medium text-ink">{branchName || existingBranch?.name}</p>
                  {summary ? (
                    <>
                      <p className="mt-1">{summary} eklendi.</p>
                      <ul className="mt-3 space-y-1">
                        {places.map((p) => (
                          <li key={p.what}>
                            {p.what}: menüde <span className="font-medium text-ink">{p.where}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="mt-1">
                      {added
                        ? "Yeni bir şey eklenmedi, seçtiklerin zaten vardı."
                        : "Pozisyon, liste, görev ve eğitim kartlarını menüden kendin ekleyebilir ya da Ayarlar'daki Hazır kurulum'dan alabilirsin."}
                    </p>
                  )}
                </div>
                <Button type="button" size="lg" fullWidth onClick={finish}>
                  Panele git
                </Button>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
