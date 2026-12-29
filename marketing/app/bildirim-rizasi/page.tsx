import type { Metadata } from "next";
import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { PUSH_CONSENT_DOC } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: `${PUSH_CONSENT_DOC.title} — Shiftle`,
  description: PUSH_CONSENT_DOC.lead,
};

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={PUSH_CONSENT_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
