"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, Card, CardBody, CardHeader } from "@/components/ui";
import { ApiClientError, redeemCode } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { formatInstantDate } from "@/lib/date";

const LENGTH = 6;
const FILL_MS = 5 * 40 + 150; // son tuşun amber olması

// Türkçe klavye "i" yerine "İ" yazar; kod ASCII'dir.
const normalize = (value: string) =>
  value.replace(/[İı]/g, "I").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, LENGTH);

type Result = { days: number; from: number; to: number; endsAt: string };

// Basılı karttaki kod: işletme bir kez kullanır, süresine gün eklenir. Karar API'dedir.
export function CardCode({ codeOpen, codeUsedAt, daysLeft }: { codeOpen: boolean; codeUsedAt: string | null; daysLeft: number }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [done, setDone] = useState(false);

  // Tuşlar amber olduktan sonra başarı görünümüne geçilir ve sayfanın kalanı yenilenir.
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => {
      setDone(true);
      router.refresh();
    }, FILL_MS);
    return () => clearTimeout(timer);
  }, [result, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length < LENGTH || busy || result) return;
    setBusy(true);
    setError(null);
    try {
      const { days, status } = await redeemCode(code);
      setResult({ days, from: daysLeft, to: status.daysLeft, endsAt: status.endsAt });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Sunucuya ulaşılamadı. Tekrar dene.");
    } finally {
      setBusy(false);
    }
  }

  // Bu ekranda az önce kullanıldıysa yenileme başarı görünümünü değiştirmez.
  if (!result && codeUsedAt)
    return (
      <Card>
        <CardHeader title="Kart kodu" />
        <CardBody className="pt-1 text-sm text-ink-soft">Kart kodun {formatInstantDate(codeUsedAt)} tarihinde kullanıldı.</CardBody>
      </Card>
    );
  if (!result && !codeOpen) return null;

  const active = Math.min(code.length, LENGTH - 1);
  const tile = (i: number) => {
    const char = code[i];
    return (
      <span
        key={i}
        style={result ? { transitionDelay: `${i * 40}ms` } : undefined}
        className={cn(
          "flex h-12 min-w-0 flex-1 max-sm:h-14 items-center justify-center rounded-lg border text-lg font-semibold transition-colors duration-150 ease-[var(--ease-out)]",
          !char && "border-line-strong bg-surface",
          char && "border-transparent shadow-[inset_0_-3px_0_rgb(0_0_0/0.28)]",
          char && (result || i === 3 ? "bg-accent text-ink" : "bg-espresso text-foam"),
          focused && !result && i === active && "ring-2 ring-accent ring-offset-2",
        )}
      >
        {char && (
          <span key={char} className="ui-key-in">
            {char}
          </span>
        )}
      </span>
    );
  };

  return (
    <Card>
      <CardHeader
        title="Kart kodu"
        description={done ? undefined : "Shiftle kartının arkasındaki kodu yaz, kullanımına 30 gün eklensin."}
      />
      <CardBody className="grid pt-3">
        {/* İki görünüm aynı hücrede: kart yüksekliği değişmeden biri diğerine döner. */}
        <form
          onSubmit={onSubmit}
          inert={done}
          className={cn("col-start-1 row-start-1 min-w-0 space-y-3 transition-opacity duration-200 ease-[var(--ease-out)]", done && "opacity-0")}
        >
          <div className={cn("relative flex w-full gap-3 sm:max-w-80", error && "ui-shake")}>
            <label htmlFor="card-code" className="sr-only">
              Kart kodu
            </label>
            {[0, 3].map((start) => (
              <span key={start} aria-hidden="true" className="flex flex-1 gap-1.5">
                {[0, 1, 2].map((n) => tile(start + n))}
              </span>
            ))}
            <input
              id="card-code"
              value={code}
              onChange={(e) => {
                setCode(normalize(e.target.value));
                setError(null);
              }}
              // İmleç görünmediği için hep sonda durur; "tümünü seç" bozulmaz.
              onSelect={(e) => {
                const input = e.currentTarget;
                if (input.selectionStart === input.selectionEnd) input.setSelectionRange(input.value.length, input.value.length);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              readOnly={busy || !!result}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              enterKeyHint="go"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "card-code-error" : undefined}
              className="absolute inset-0 size-full cursor-text text-base opacity-0"
            />
          </div>
          {error && (
            <p id="card-code-error" role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <Button type="submit" disabled={code.length < LENGTH} loading={busy || !!result} className="max-sm:w-full">
            Kodu kullan
          </Button>
        </form>

        {done && result && (
          <div aria-hidden="true" className="animate-rise-in col-start-1 row-start-1 flex min-w-0 items-start gap-3 self-center">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success-ink">
              <Check className="size-5" />
            </span>
            <div className="min-w-0 text-sm text-ink-soft">
              <p className="text-heading text-ink">{result.days} gün eklendi</p>
              <p className="mt-1">
                Kalan süren <CountUp from={result.from} to={result.to} /> gün. Yeni bitiş tarihi {formatInstantDate(result.endsAt)}.
              </p>
            </div>
          </div>
        )}

        {/* Ekran okuyucuya son cümle bir kez okunur, sayılan rakamlar okunmaz. */}
        <p aria-live="polite" className="sr-only">
          {done && result
            ? `${result.days} gün eklendi. Kalan süren ${result.to} gün, yeni bitiş tarihi ${formatInstantDate(result.endsAt)}.`
            : ""}
        </p>
      </CardBody>
    </Card>
  );
}

function CountUp({ from, to }: { from: number; to: number }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let start: number | undefined;
    const step = (now: number) => {
      start ??= now;
      const t = still ? 1 : Math.min((now - start) / 900, 1);
      setValue(Math.round(from + (to - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to]);
  return <span className="text-lg font-semibold tabular-nums text-ink">{value}</span>;
}
