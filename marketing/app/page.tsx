import Hero from "@/components/Hero";
import DayTimeline from "@/components/DayTimeline";
import ModuleExplorer from "@/components/ModuleExplorer";
import Compliance from "@/components/Compliance";
import StaffApp from "@/components/StaffApp";
import Pricing from "@/components/Pricing";
import CtaBand from "@/components/CtaBand";
import PilotCTA from "@/components/PilotCTA";
import { PILOT_READY } from "@/lib/config";

// Ana sayfa akışı (TASARIM.md §4): ürünü göster → günü anlat → modülleri gezdir →
// kuralları kanıtla → ekibin telefonunu göster → fiyat → kapanış (footer aynı bantta).
export default function Home() {
  return (
    <main>
      <Hero />
      <DayTimeline />
      <ModuleExplorer />
      <Compliance />
      <StaffApp />
      <Pricing />
      {PILOT_READY ? <PilotCTA /> : <CtaBand />}
    </main>
  );
}
