"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Package } from "lucide-react";
import { ApiClientError, countStock } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { amount, byGroup, parseQuantity } from "@/lib/stock";
import { useReveal } from "@/lib/use-reveal";
import type { BranchDto, StockItemDto } from "@/lib/types";
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, useConfirm } from "@/components/ui";
import BackLink from "./BackLink";
import QuantityInput from "./QuantityInput";

type Draft = Record<string, string>; // ürün → yazılan

// Depoda telefon kapanabilir ya da sayfa yenilenebilir: yazılanlar kaydedilene kadar cihazda durur.
function readDraft(key: string, items: StockItemDto[]): Draft {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
    return saved && typeof saved === "object"
      ? Object.fromEntries(Object.entries(saved).filter(([id, v]) => typeof v === "string" && v && items.some((i) => i.id === id)))
      : {};
  } catch {
    return {};
  }
}

function writeDraft(key: string, draft: Draft) {
  try {
    if (Object.values(draft).some(Boolean)) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } catch {
    // depolama kapalıysa sayım yine yapılır, yalnız yarım kalan saklanmaz
  }
}

export default function CountSheet({ items, branch }: { items: StockItemDto[]; branch: BranchDto }) {
  const router = useRouter();
  const key = `stok-sayim-${branch.id}`;
  const [draft, setDraft] = useState<Draft>({});
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ counted: number; low: number } | null>(null);
  const banner = useReveal(error);
  const { confirm, confirmDialog } = useConfirm();

  // Cihazdaki yarım sayım ancak tarayıcıda okunur; ilk çizim sunucununkiyle aynı kalsın diye effect'te.
  useEffect(() => {
    const saved = readDraft(key, items);
    if (Object.keys(saved).length === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(saved);
    setRestored(true);
    // yalnız açılışta: yazarken gelen yeni liste kutuları geri almasın
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const typed = items.flatMap((i) => {
    const quantity = parseQuantity(draft[i.id] ?? "");
    return quantity === null ? [] : [{ itemId: i.id, quantity }];
  });
  const bad = typed.filter((l) => Number.isNaN(l.quantity)).length;

  function write(id: string, text: string) {
    const next = { ...draft, [id]: text };
    setDraft(next);
    writeDraft(key, next);
  }

  async function clear() {
    if (!(await confirm({ title: "Yazdıkların silinsin mi?", description: "Bu sayımda yazdığın miktarlar kutulardan kalkar. Kayıtlı stok değişmez.", confirmLabel: "Sil", tone: "danger" }))) return;
    setDraft({});
    setRestored(false);
    writeDraft(key, {});
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (typed.length === 0) return setError("En az bir ürünün miktarını yaz.");
    if (bad > 0) return setError("Kırmızı kutulardaki miktarları sayı olarak yaz. Örnek: 12 ya da 2,5.");
    setSaving(true);
    setError(null);
    try {
      const r = await countStock(branch.id, typed);
      writeDraft(key, {});
      setDraft({});
      setRestored(false);
      setResult(r);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Sayım kaydedilemedi. Tekrar dene.");
    } finally {
      setSaving(false);
    }
  }

  if (items.length === 0)
    return (
      <div>
        <BackLink section="stok" />
        <EmptyState bordered icon={<Package />} title="Sayılacak ürün yok" description="Önce takip etmek istediğin ürünleri ekle." action={<ButtonLink href="/stok">Ürünlere git</ButtonLink>} />
      </div>
    );

  if (result)
    return (
      <div>
        <BackLink section="stok" />
        <EmptyState
          bordered
          icon={<CircleCheck />}
          title={`${result.counted} ürün sayıldı`}
          description={result.low > 0 ? `${result.low} tanesi azalmış ya da bitmiş. Siparişi şimdi hazırlayabilirsin.` : "Saydıkların arasında azalan yok."}
          action={<ButtonLink href="/stok">{result.low > 0 ? "Azalanları gör" : "Stoğa dön"}</ButtonLink>}
        />
      </div>
    );

  return (
    <div className="max-w-3xl">
      {confirmDialog}
      <BackLink section="stok" />
      <PageHeader title="Stok sayımı" description="Yalnız saydığını yaz. Boş bıraktığın ürün değişmez, bitene 0 yaz." keepDescription />

      <form onSubmit={submit} className="space-y-4">
        {restored && (
          <Alert tone="info">
            Yarım kalan sayımın duruyor, kaldığın yerden sürdürebilirsin.{" "}
            <button type="button" onClick={clear} className="font-medium text-ink underline underline-offset-2 touch:min-h-10">Baştan başla</button>
          </Alert>
        )}
        {error && <Alert ref={banner} tone="danger" onDismiss={() => setError(null)}>{error}</Alert>}

        {byGroup(items).map((g) => {
          const counted = g.items.filter((i) => (draft[i.id] ?? "").trim()).length;
          return (
            <Card key={g.name} className="overflow-hidden">
              <div className="flex items-baseline justify-between gap-3 border-b border-line bg-subtle px-5 py-2.5">
                <h2 className="text-[13px] font-medium text-ink-soft">{g.name}</h2>
                <p className="text-[13px] tabular-nums text-muted">{counted}/{g.items.length}</p>
              </div>
              <ul className="divide-y divide-line">
                {g.items.map((i) => <CountRow key={i.id} item={i} value={draft[i.id] ?? ""} onValue={(t) => write(i.id, t)} />)}
              </ul>
            </Card>
          );
        })}

        <div className="tab-bar-above sticky bottom-(--bar) z-10 -mx-1 flex items-center justify-between gap-4 bg-canvas px-1 py-3">
          <p className="text-sm tabular-nums text-muted" aria-live="polite">{typed.length}/{items.length} ürün sayıldı</p>
          <Button type="submit" size="lg" loading={saving} disabled={typed.length === 0}>Sayımı kaydet</Button>
        </div>
      </form>
    </div>
  );
}

function CountRow({ item, value, onValue }: { item: StockItemDto; value: string; onValue: (text: string) => void }) {
  const n = parseQuantity(value);
  const diff = n !== null && !Number.isNaN(n) && item.onHand !== null ? Math.round((n - item.onHand) * 100) / 100 : null;
  return (
    <li className="flex items-center gap-4 px-5 py-3">
      <label htmlFor={`count-${item.id}`} className="min-w-0 flex-1 text-sm">
        <span className="block font-medium text-ink wrap-anywhere">{item.name}</span>
        <span className="block text-[13px] tabular-nums text-muted">
          {diff !== null && diff !== 0 ? `Kayıttakinden ${formatNumber(Math.abs(diff))} ${item.unit} ${diff > 0 ? "fazla" : "az"}`
            : item.onHand === null ? "İlk sayım"
            : `Kayıtta ${amount(item.onHand, item.unit)}`}
          {item.packName && item.packSize && <span className="block">1 {item.packName} = {amount(item.packSize, item.unit)}</span>}
        </span>
      </label>
      <QuantityInput id={`count-${item.id}`} className="w-36 shrink-0" enterKeyHint="next" unit={item.unit} value={value} onValue={onValue}
        onKeyDown={(e) => {
          // Enter kaydetmez, sıradaki ürüne geçer: yarım sayım yanlışlıkla gitmesin.
          if (e.key !== "Enter") return;
          e.preventDefault();
          const all = Array.from(e.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[id^="count-"]') ?? []);
          const next = all[all.indexOf(e.currentTarget) + 1];
          if (next) next.focus();
          else e.currentTarget.blur();
        }}
      />
    </li>
  );
}
