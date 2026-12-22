"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, setTipPoints } from "@/lib/api-client";
import { formatNumber } from "@/lib/format";
import { amountText, parseShare } from "@/lib/tips";
import type { TipPositionDto } from "@/lib/types";
import { Alert, Button, Card, CardFooter, CardHeader, EmptyState, Input } from "@/components/ui";
import { BriefcaseBusiness } from "lucide-react";

// Pozisyon puanı: saatin çarpanı. Yalnız işletme sahibi değiştirir; önceki dağıtımlar aynı kalır.
export default function TipPoints({ positions, owner }: { positions: TipPositionDto[]; owner: boolean }) {
  const router = useRouter();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ tone: "danger" | "success"; text: string } | null>(null);
  const changed = positions.filter((p) => edits[p.id] !== undefined && parseShare(edits[p.id]) !== p.points);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (changed.some((p) => { const n = parseShare(edits[p.id]); return n === null || n > 10; }))
      return setNote({ tone: "danger", text: "Puan 0 ile 10 arasında olmalı." });
    setSaving(true);
    setNote(null);
    try {
      for (const p of changed) await setTipPoints(p.id, parseShare(edits[p.id])!);
      setNote({ tone: "success", text: "Puanlar kaydedildi. Bundan sonraki dağıtımlarda geçerli." });
    } catch (err) {
      setNote({ tone: "danger", text: err instanceof ApiClientError ? err.message : "Puan kaydedilemedi. Tekrar dene." });
    } finally {
      router.refresh();
      setSaving(false);
    }
  }

  if (positions.length === 0)
    return <EmptyState bordered icon={<BriefcaseBusiness />} title="Henüz pozisyon yok" description="Pozisyon yoksa herkesin puanı 1 sayılır." />;

  return (
    <Card className="max-w-xl overflow-hidden">
      <CardHeader
        divider
        title="Pozisyon puanları"
        description={`Herkes 1 ise pay yalnız saate göre bölünür. 0 yazılan pozisyon pay almaz.${owner ? "" : " Puanları işletme sahibi belirler."}`}
      />
      <form onSubmit={save}>
        <ul className="divide-y divide-line">
          {positions.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-2.5">
              <label htmlFor={`tip-${p.id}`} className="min-w-0 text-sm font-medium text-ink">{p.name}</label>
              {owner ? (
                <Input
                  id={`tip-${p.id}`}
                  inputMode="decimal"
                  autoComplete="off"
                  className="w-20! text-right tabular-nums"
                  value={edits[p.id] ?? amountText(p.points)}
                  onChange={(e) => setEdits((all) => ({ ...all, [p.id]: e.target.value }))}
                />
              ) : (
                <span className="py-2 text-sm tabular-nums text-ink">{formatNumber(p.points)}</span>
              )}
            </li>
          ))}
        </ul>
        {note && <div className="px-5 pb-4"><Alert tone={note.tone}>{note.text}</Alert></div>}
        {owner && (
          <CardFooter>
            <Button type="submit" loading={saving} disabled={changed.length === 0}>Kaydet</Button>
          </CardFooter>
        )}
      </form>
    </Card>
  );
}
