import type { Metadata } from "next";
import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { TERMS_DOC } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: `${TERMS_DOC.title} — Shiftle`,
  description: TERMS_DOC.lead,
};

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={TERMS_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
