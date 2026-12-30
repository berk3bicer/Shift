import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { PUSH_CONSENT_DOC } from "@/lib/legal-content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: `${PUSH_CONSENT_DOC.title} — Shiftle`,
  description: PUSH_CONSENT_DOC.lead,
  path: "/bildirim-rizasi",
});

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={PUSH_CONSENT_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
