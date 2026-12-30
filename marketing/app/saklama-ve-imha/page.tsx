import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { RETENTION_DOC } from "@/lib/legal-content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: `${RETENTION_DOC.title} — Shiftle`,
  description: RETENTION_DOC.lead,
  path: "/saklama-ve-imha",
});

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={RETENTION_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
