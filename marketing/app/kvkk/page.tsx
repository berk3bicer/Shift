import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { KVKK_DOC } from "@/lib/legal-content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: `${KVKK_DOC.title} — Shiftle`,
  description: KVKK_DOC.lead,
  path: "/kvkk",
});

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={KVKK_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
