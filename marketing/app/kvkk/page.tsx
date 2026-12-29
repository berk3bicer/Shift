import type { Metadata } from "next";
import CtaBand from "@/components/CtaBand";
import LegalDocPage from "@/components/LegalDocPage";
import { KVKK_DOC } from "@/lib/legal-content";

export const metadata: Metadata = {
  title: `${KVKK_DOC.title} — Shiftle`,
  description: KVKK_DOC.lead,
};

export default function Page() {
  return (
    <main>
      <LegalDocPage doc={KVKK_DOC} />
      <CtaBand title="Sorun yoksa ekibini eklemeye başla." />
    </main>
  );
}
