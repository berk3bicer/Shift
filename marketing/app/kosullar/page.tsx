import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { TERMS_DOC } from "@/lib/legal-content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: `${TERMS_DOC.title} — Shiftle`,
  description: TERMS_DOC.lead,
  path: "/kosullar",
});

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={TERMS_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
