"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, Mail, Minus, Phone, Plus } from "lucide-react";
import { ButtonLink, Container, buttonClass } from "@/components/ui";
import { REGISTER_URL } from "@/lib/config";
import { LEGAL } from "@/lib/legal";
import { BUSINESS_TYPES, MAX_BRANCHES, MAX_MESSAGE, MAX_PEOPLE, PRICE_NEEDS } from "@/lib/price-ask";
import Words from "@/components/cine/Words";
import Shell from "@/components/openings/Shell";

// /fiyatlar açılışı: ekip sayısı sürgüsü + üç adımlı kısa form. İstek yönetim ekranına düşer. Sitede rakam yazmaz.
const STEPS = ["İşletmen", "Neyi düzene sokmak istiyorsun?", "Sana nereden ulaşalım?"];
const EMPTY = { business: "", name: "", email: "", phone: "", message: "" };
const TYPE_GROUPS = [...new Set(BUSINESS_TYPES.map((t) => t.group ?? ""))].map(
  (group) => [group, BUSINESS_TYPES.filter((t) => (t.group ?? "") === group)] as const,
);
const typeOption = (t: (typeof BUSINESS_TYPES)[number]) => <option key={t.value} value={t.value}>{t.label}</option>;

export default function PriceAsk() {
  const [people, setPeople] = useState(8);
  const [branches, setBranches] = useState(1);
  const [type, setType] = useState<number | null>(null);
  const [needs, setNeeds] = useState(0);
  const [text, setText] = useState(EMPTY);
  const [step, setStep] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const last = step === STEPS.length - 1;

  // Adım değişince odak yeni başlığa geçer; ekran okuyucu okur, telefonda kartın başı görünür.
  useEffect(() => { if (moved.current) heading.current?.focus(); }, [step, sent]);

  function go(to: number) {
    moved.current = true;
    setError(null);
    setStep(to);
  }

  const field = (name: keyof typeof EMPTY) => ({
    name,
    value: text[name],
    onChange: (e: { target: { value: string } }) => setText((t) => ({ ...t, [name]: e.target.value })),
  });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    if (step === 0 && type === null) return setError("İşletmenin alanını seç.");
    if (!last) return go(step + 1);
    const website = new FormData(e.currentTarget).get("website");
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/fiyat-iste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...text, people, branches, type, needs, website }),
      });
      if (res.ok) {
        moved.current = true;
        setSent(true);
      } else setError(((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "İsteğin gönderilemedi. Tekrar dene.");
    } catch {
      setError("Bağlantı kurulamadı. Tekrar dene ya da bize doğrudan ulaş.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Shell className="stage bg-terra">
      <Container className="grid gap-9 py-9 text-milk sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-center lg:gap-16">
        <div className="min-w-0">
          <h1 className="max-w-[10ch] break-words font-display text-mega">
            <Words text="Ekibin kaç kişi?" />
          </h1>
          <p className="anim-enter mt-5 max-w-[46ch] text-lead" style={{ animationDelay: "300ms" }}>
            Fiyat, şube sayına ve her şubede hesabı açık olan kişi sayısına göre belirlenir. İki şubede çalışan biri iki şubede de sayılır.
          </p>
          <p aria-hidden="true" className="mt-7 font-display text-7xl font-extrabold tabular-nums sm:mt-10 sm:text-8xl">
            {people >= MAX_PEOPLE ? `${MAX_PEOPLE}+` : people}
            <span className="ml-3 text-2xl font-bold">kişi</span>
          </p>
          <input
            type="range"
            min={1}
            max={MAX_PEOPLE}
            value={people}
            onChange={(e) => setPeople(Number(e.target.value))}
            aria-label="Ekipteki kişi sayısı"
            aria-valuetext={people >= MAX_PEOPLE ? "40 ve üzeri kişi" : `${people} kişi`}
            className="team-range mt-4 w-full"
            style={{ "--v": `${((people - 1) / (MAX_PEOPLE - 1)) * 100}%` } as CSSProperties}
          />
        </div>

        <div className="min-w-0 rounded-[2rem] bg-milk p-6 text-espresso sm:p-8">
          {sent ? (
            <div className="anim-enter">
              <Heading ref={heading}>İsteğin bize ulaştı</Heading>
              <p className="mt-3 text-base text-muted wrap-anywhere">
                Sana <strong className="font-semibold text-espresso">{text.email.trim()}</strong> adresinden
                {text.phone.trim() && " ya da telefonla"} döneceğiz. Beklerken ücretsiz deneyebilirsin.
              </p>
              <ButtonLink href={REGISTER_URL} size="lg" className="mt-6 w-full">
                Ücretsiz başla
                <ArrowRight aria-hidden="true" />
              </ButtonLink>
            </div>
          ) : (
            <form onSubmit={submit}>
              <ol aria-hidden="true" className="flex gap-1.5">
                {STEPS.map((s, i) => (
                  <li key={s} className={clsx("h-1.5 flex-1 rounded-full transition-colors duration-200", i <= step ? "bg-crema" : "bg-line")} />
                ))}
              </ol>
              <Heading ref={heading} className="mt-5">
                <span className="sr-only">{`${STEPS.length} adımdan ${step + 1}. adım: `}</span>
                {STEPS[step]}
              </Heading>

              <div className="mt-5 space-y-5 lg:min-h-[23.75rem]">
                {step === 0 && (
                  <>
                    <div role="group" aria-label="Şube sayısı" className="flex items-center justify-between gap-3">
                      <span className="text-base font-semibold">Şube sayısı</span>
                      <span className="flex items-center gap-1">
                        <Round label="Şube azalt" disabled={branches === 1} onClick={() => setBranches((b) => b - 1)}><Minus /></Round>
                        <output className="w-9 text-center font-display text-xl font-bold tabular-nums">{branches}</output>
                        <Round label="Şube ekle" disabled={branches === MAX_BRANCHES} onClick={() => setBranches((b) => b + 1)}><Plus /></Round>
                      </span>
                    </div>
                    <Field label="Alanı">
                      <select
                        name="type"
                        value={type ?? ""}
                        onChange={(e) => { setType(e.target.value === "" ? null : Number(e.target.value)); setError(null); }}
                        className={clsx(INPUT, "select-arrow h-12")}
                      >
                        <option value="">Seç</option>
                        {TYPE_GROUPS.map(([group, list]) =>
                          group ? (
                            <optgroup key={group} label={group}>{list.map(typeOption)}</optgroup>
                          ) : (
                            list.map(typeOption)
                          ),
                        )}
                      </select>
                    </Field>
                  </>
                )}
                {step === 1 && (
                  <>
                    <fieldset>
                      <legend className="text-base text-muted">Birden çok seçebilirsin.</legend>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {PRICE_NEEDS.map((n) => (
                          <Choice key={n.value} type="checkbox" name="needs" checked={(needs & n.value) > 0} onChange={() => setNeeds((v) => v ^ n.value)}>
                            {n.label}
                          </Choice>
                        ))}
                      </div>
                    </fieldset>
                    <Field label="Eklemek istediğin" optional>
                      <textarea {...field("message")} rows={3} maxLength={MAX_MESSAGE} className={clsx(INPUT, "block resize-y py-2.5")} />
                    </Field>
                  </>
                )}
                {last && (
                  <>
                    <Field label="E-postan">
                      <input {...field("email")} type="email" required maxLength={200} autoComplete="email" className={clsx(INPUT, "h-12")} />
                    </Field>
                    <Field label="Telefonun" optional>
                      <input {...field("phone")} type="tel" maxLength={25} autoComplete="tel" className={clsx(INPUT, "h-12")} />
                    </Field>
                    <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
                      <Field label="Adın">
                        <input {...field("name")} required maxLength={150} autoComplete="name" className={clsx(INPUT, "h-12")} />
                      </Field>
                      <Field label="İşletmenin adı">
                        <input {...field("business")} required maxLength={150} autoComplete="organization" className={clsx(INPUT, "h-12")} />
                      </Field>
                    </div>
                    <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
                  </>
                )}
              </div>

              {error && <p role="alert" className="mt-4 text-base font-medium text-terra">{error}</p>}
              <div className="mt-5 flex gap-2">
                {step > 0 && (
                  <button type="button" aria-label="Önceki adım" disabled={sending} onClick={() => go(step - 1)} className={buttonClass({ variant: "secondary", size: "lg", className: "w-14 px-0!" })}>
                    <ArrowLeft aria-hidden="true" />
                  </button>
                )}
                <button type="submit" disabled={sending} className={buttonClass({ size: "lg", className: "flex-1" })}>
                  {last ? (sending ? "Gönderiliyor" : "Fiyat iste") : "Devam et"}
                  {!sending && <ArrowRight aria-hidden="true" />}
                </button>
              </div>
              {last && (
                <p className="mt-4 text-sm leading-relaxed text-muted">
                  Yazdıkların yalnız sana dönmemiz için.{" "}
                  <a href="/kvkk" target="_blank" className="underline underline-offset-4 hover:text-espresso">KVKK aydınlatma metni</a>
                </p>
              )}
            </form>
          )}
          <div className="mt-5 border-t border-line pt-3">
            <p className="text-base font-semibold">Doğrudan ulaş</p>
            <div className="mt-1 flex flex-wrap gap-x-6">
              <Direct href={`tel:${LEGAL.phone.replace(/[^+\d]/g, "")}`} icon={<Phone />}>{LEGAL.phone}</Direct>
              <Direct href={`mailto:${LEGAL.email}?subject=${encodeURIComponent("Fiyat bilgisi")}`} icon={<Mail />}>{LEGAL.email}</Direct>
            </div>
          </div>
        </div>
      </Container>
    </Shell>
  );
}

const INPUT =
  "mt-1.5 w-full rounded-xl border border-espresso/45 bg-white px-3.5 text-base font-normal text-espresso outline-none focus:border-espresso focus:ring-2 focus:ring-crema";

function Heading({ ref, className, children }: { ref: React.Ref<HTMLHeadingElement>; className?: string; children: ReactNode }) {
  return <h2 ref={ref} tabIndex={-1} className={clsx("scroll-mt-28 font-display text-h3 outline-none", className)}>{children}</h2>;
}

function Field({ label, optional = false, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="block text-base font-semibold">
      {label}
      {optional && <span className="font-normal text-muted"> (isteğe bağlı)</span>}
      {children}
    </label>
  );
}

function Choice({ children, ...input }: { type: "checkbox"; name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="relative inline-flex min-h-11 cursor-pointer select-none items-center gap-1.5 rounded-full border border-espresso/45 bg-white px-4 text-[0.9375rem] font-medium transition-[transform,background-color,color] duration-150 active:scale-[.97] has-checked:border-espresso has-checked:bg-espresso has-checked:text-milk has-focus-visible:ring-2 has-focus-visible:ring-crema has-focus-visible:ring-offset-2">
      <input {...input} className="absolute inset-0 cursor-pointer appearance-none rounded-full outline-none" />
      {input.checked && <Check aria-hidden="true" size={16} strokeWidth={2.5} className="text-crema" />}
      {children}
    </label>
  );
}

function Round({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full border border-espresso/45 bg-white transition-transform duration-150 active:scale-[.97] disabled:opacity-40 [&_svg]:size-4"
    >
      {children}
    </button>
  );
}

function Direct({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) {
  return (
    <a href={href} className="inline-flex min-h-11 items-center gap-2 text-base font-medium [&_svg]:size-4 [&_svg]:text-muted">
      {icon}
      <span className="link-draw">{children}</span>
    </a>
  );
}
