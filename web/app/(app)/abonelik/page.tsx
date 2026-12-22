import type { Metadata } from "next";
import Link from "next/link";
import { getSubscription } from "@/lib/api-server";
import { requireOwner } from "@/lib/require-manager";
import { formatInstantDate } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { SUBSCRIPTION_BADGE } from "@/lib/subscription";
import { SubscriptionState, type SubscriptionDto } from "@/lib/types";
import { Badge, Card, CardBody, CardHeader, PageHeader, TBody, TD, TH, THead, TR, Table } from "@/components/ui";

export const metadata: Metadata = {
  title: "Abonelik | Shiftle",
};

const EXPLAIN: Record<SubscriptionState, (end: string, days: number) => string> = {
  [SubscriptionState.Trial]: (end, days) => `Ücretsiz denemen ${end} tarihinde bitiyor, ${days} gün kaldı. Bütün özellikler açık.`,
  [SubscriptionState.Active]: (end, days) => `Aboneliğin ${end} tarihine kadar ödenmiş, ${days} gün kaldı.`,
  [SubscriptionState.Grace]: (end) => `Ödemen gecikti. ${end} tarihine kadar her şey çalışır, sonra panel salt okunur olur.`,
  [SubscriptionState.ReadOnly]: (end) => `Süren ${end} tarihinde doldu. Kayıtların duruyor; ödemen işlenince kaldığın yerden devam edersin.`,
  [SubscriptionState.Suspended]: () => "Hesabın askıya alındı. Kayıtlarını görebilirsin; açılması için bizimle iletişime geç.",
};

export default async function SubscriptionPage() {
  await requireOwner();
  const { businessName, status, branches, monthlyTotal, tiers, billing } = await getSubscription();
  const badge = SUBSCRIPTION_BADGE[status.state];

  return (
    <>
      <PageHeader title="Abonelik" description="Durumunu, aylık ücretini ve nasıl ödeyeceğini gör." />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Durumun" actions={<Badge tone={badge.tone}>{badge.label}</Badge>} />
          <CardBody className="pt-1 text-sm text-ink-soft">
            {EXPLAIN[status.state](formatInstantDate(status.endsAt), status.daysLeft)}
          </CardBody>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            divider
            title="Aylık ücret"
            description="Ücret, şubede hesabı açık olan kişi sayısına göre belirlenir. Her özellik her işletmeye açık."
          />
          <Table>
            <THead>
              <tr>
                <TH>Şube</TH>
                <TH align="right">Kişi</TH>
                <TH align="right">Aylık</TH>
              </tr>
            </THead>
            <TBody>
              {branches.map((b) => (
                <TR key={b.id}>
                  <TD className="font-medium text-ink">{b.name}</TD>
                  <TD align="right">{b.people}</TD>
                  <TD align="right">{formatMoney(b.monthly)}</TD>
                </TR>
              ))}
              <TR>
                <TD className="font-semibold text-ink">Toplam</TD>
                <TD />
                <TD align="right" className="font-semibold text-ink">
                  {formatMoney(monthlyTotal)}
                </TD>
              </TR>
            </TBody>
          </Table>
          <p className="border-t border-line px-5 py-3 text-[13px] text-muted">{tierText(tiers)}</p>
        </Card>

        <Card>
          <CardHeader title="Nasıl ödenir" />
          <CardBody className="pt-1 text-sm text-ink-soft">
            <PaymentSteps billing={billing} businessName={businessName} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}

// Ödeme bilgisi API ayarlarından gelir (Billing). Verilmeyen satır gösterilmez, yerine bir şey uydurulmaz.
function PaymentSteps({ billing, businessName }: { billing: SubscriptionDto["billing"]; businessName: string }) {
  const { accountName, iban, contactEmail, contactPhone } = billing;
  const contact = (
    <>
      {contactEmail && (
        <a href={`mailto:${contactEmail}`} className="font-medium text-ink underline underline-offset-4">
          {contactEmail}
        </a>
      )}
      {contactEmail && contactPhone && " ya da "}
      {contactPhone && (
        <a href={`tel:${contactPhone.replace(/[^+\d]/g, "")}`} className="font-medium text-ink underline underline-offset-4">
          {contactPhone}
        </a>
      )}
    </>
  );
  const hasContact = Boolean(contactEmail || contactPhone);
  if (!iban && !hasContact)
    return (
      <p>
        Aboneliğini başlatmak için{" "}
        <Link href="/bize-yaz" className="font-medium text-ink underline underline-offset-4">
          bize yaz
        </Link>
        , biz seni arayalım.
      </p>
    );
  if (!iban) return <p>Aboneliğini başlatmak için bize ulaş: {contact}</p>;
  return (
    <div className="space-y-3">
      <p>Havale ya da EFT ile öde. Ödemen elimize geçince aboneliğini açarız.</p>
      <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
        {accountName && (
          <>
            <dt className="text-muted">Alıcı</dt>
            <dd className="font-medium text-ink">{accountName}</dd>
          </>
        )}
        <dt className="text-muted">IBAN</dt>
        <dd className="select-all break-all font-medium tabular-nums text-ink">{iban}</dd>
        <dt className="text-muted">Açıklama</dt>
        <dd className="font-medium text-ink">{businessName}</dd>
      </dl>
      {hasContact && <p>Sorun olursa: {contact}</p>}
    </div>
  );
}

function tierText(tiers: SubscriptionDto["tiers"]): string {
  let from = 1;
  const parts = tiers.map((t) => {
    const range = t.maxPeople === null ? `${from} ve üzeri kişi` : `${from}–${t.maxPeople} kişi`;
    from = (t.maxPeople ?? 0) + 1;
    return `${range} ${formatMoney(t.monthly)}`;
  });
  return `Şube başına aylık: ${parts.join(", ")}.`;
}
