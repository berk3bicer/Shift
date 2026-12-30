import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { EMPLOYER_NOTICE_DOC } from "@/lib/legal-content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: `${EMPLOYER_NOTICE_DOC.title} — Shiftle`,
  description: EMPLOYER_NOTICE_DOC.lead,
  path: "/isletmeler-icin-aydinlatma",
});

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={EMPLOYER_NOTICE_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
