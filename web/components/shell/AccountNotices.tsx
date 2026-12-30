import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { isOwner } from "@/lib/roles";
import { subscriptionNotice } from "@/lib/subscription";
import { SubscriptionState, type MeResponse } from "@/lib/types";
import { NoticeLink } from "./NoticeLink";
import { VerifyEmailNotice } from "./VerifyEmailNotice";

// Sayfa içeriğinin üstündeki hesap bantları: abonelik durumu ve doğrulanmamış e-posta.
export function AccountNotices({ me }: { me: MeResponse }) {
  const owner = isOwner(me.roles);
  const notice = subscriptionNotice(me.subscription, owner);
  const unverified = !me.emailVerified;
  if (!notice && !unverified) return null;
  return (
    <div className="mb-6 space-y-3">
      {notice && (
        <Alert tone={notice.tone} title={notice.title}>
          {notice.text}{" "}
          {notice.link && <NoticeLink>{notice.link}</NoticeLink>}
        </Alert>
      )}
      {unverified && <VerifyEmailNotice email={me.email} owner={owner} />}
    </div>
  );
}

// Deneme boyunca menünün altında kalan gün; yalnız sahip görür.
export function TrialLink({ me }: { me: MeResponse }) {
  if (!isOwner(me.roles) || me.subscription.state !== SubscriptionState.Trial) return null;
  return (
    <Link
      href="/abonelik"
      className="mb-1 flex min-h-10 items-center justify-between gap-2 rounded-lg px-2.5 text-[13px] text-muted transition-colors hover:bg-ink/[0.045] hover:text-ink desk:min-h-9 rail:justify-center rail:px-0 rail:text-xs"
      title="Ücretsiz deneme"
    >
      <span className="rail:sr-only">Ücretsiz deneme</span>
      <span className="font-medium tabular-nums text-ink">{me.subscription.daysLeft} gün</span>
    </Link>
  );
}
