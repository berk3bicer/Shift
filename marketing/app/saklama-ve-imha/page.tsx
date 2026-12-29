import type { Metadata } from "next";
import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { RETENTION_DOC } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: `${RETENTION_DOC.title} — Shiftle`,
  description: RETENTION_DOC.lead,
};

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={RETENTION_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
