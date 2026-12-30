import type { Metadata } from "next";
import Link from "next/link";
import { getMe, getSubscription } from "@/lib/api-server";
import { requireOwner } from "@/lib/require-access";
import { formatInstantDate } from "@/lib/date";
import { CardCode } from "@/components/subscription/CardCode";
import { SUBSCRIPTION_BADGE } from "@/lib/subscription";
import { SubscriptionState, type SubscriptionDto } from "@/lib/types";
import { Badge, Card, CardBody, CardHeader, PageHeader, TBody, TD, TH, THead, TR, Table } from "@/components/ui";

export const metadata: Metadata = {
  title: "Abonelik | Shiftle",
};

const EXPLAIN: Record<SubscriptionState, (end: string, days: number, pilot: boolean) => string> = {
  [SubscriptionState.Trial]: (end, days, pilot) => `Ücretsiz denemen ${end} tarihinde bitiyor, ${days} gün kaldı. ${
    pilot ? "Vardiya, görev, giriş-çıkış ve puantaj açık. Ücret, bordro, bahşiş ve belge bu sürümde kapalı." : "Bütün özellikler açık."
  }`,
  [SubscriptionState.Active]: (end, days) => `Aboneliğin ${end} tarihine kadar ödenmiş, ${days} gün kaldı.`,
  [SubscriptionState.Grace]: (end) => `Ödemen gecikti. ${end} tarihine kadar her şey çalışır, sonra panel salt okunur olur.`,
  [SubscriptionState.ReadOnly]: (end) => `Süren ${end} tarihinde doldu. Kayıtların duruyor; ödemen işlenince kaldığın yerden devam edersin.`,
  [SubscriptionState.Suspended]: () => "Hesabın askıya alındı. Kayıtlarını görebilirsin; açılması için bizimle iletişime geç.",
};

export default async function SubscriptionPage() {
  await requireOwner();
  const { businessName, status, branches, billing, codeOpen, codeUsedAt } =
    await getSubscription();
  const pilot = (await getMe()).pilot === true;
  const badge = SUBSCRIPTION_BADGE[status.state];

  return (
    <>
      <PageHeader title="Abonelik" description="Durumunu gör, fiyatını bizden öğren." />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Durumun" actions={<Badge tone={badge.tone}>{badge.label}</Badge>} />
          <CardBody className="pt-1 text-sm text-ink-soft">
            {EXPLAIN[status.state](formatInstantDate(status.endsAt), status.daysLeft, pilot)}
          </CardBody>
        </Card>

        <CardCode codeOpen={codeOpen} codeUsedAt={codeUsedAt} daysLeft={status.daysLeft} />

        <Card className="overflow-hidden">
          <CardHeader
            divider
            title="Kişi sayısı"
            description={`Fiyatını şubelerinde hesabı açık olan kişi sayısına göre söyleriz.${pilot ? "" : " Her özellik her işletmeye açık."}`}
          />
          <Table>
            <THead>
              <tr>
                <TH>Şube</TH>
                <TH align="right">Kişi</TH>
              </tr>
            </THead>
            <TBody>
              {branches.map((b) => (
                <TR key={b.id}>
                  <TD className="font-medium text-ink">{b.name}</TD>
                  <TD align="right">{b.people}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>

        <Card>
          <CardHeader title="Fiyat ve ödeme" />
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
        Fiyatını öğrenmek ve aboneliğini başlatmak için{" "}
        <Link href="/bize-yaz" className="font-medium text-ink underline underline-offset-4">
          bize yaz
        </Link>
        , biz seni arayalım.
      </p>
    );
  if (!iban) return <p>Fiyatını öğrenmek ve aboneliğini başlatmak için bize ulaş: {contact}</p>;
  return (
    <div className="space-y-3">
      <p>Konuştuğumuz tutarı havale ya da EFT ile öde. Ödemen elimize geçince aboneliğini açarız.</p>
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
      {hasContact && <p>Fiyat ve soruların için: {contact}</p>}
    </div>
  );
}
