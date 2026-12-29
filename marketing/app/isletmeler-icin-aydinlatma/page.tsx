import type { Metadata } from "next";
import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { EMPLOYER_NOTICE_DOC } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: `${EMPLOYER_NOTICE_DOC.title} — Shiftle`,
  description: EMPLOYER_NOTICE_DOC.lead,
};

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={EMPLOYER_NOTICE_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
