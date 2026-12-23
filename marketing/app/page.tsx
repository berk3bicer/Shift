import CineHero from "@/components/cine/CineHero";
import Marquee from "@/components/cine/Marquee";
import Manifesto from "@/components/cine/Manifesto";
import BeforeAfter from "@/components/cine/BeforeAfter";
import Thread from "@/components/cine/Thread";
import DayStory from "@/components/cine/DayStory";
import ModuleStack from "@/components/cine/ModuleStack";
import DetailBoard from "@/components/cine/DetailBoard";
import AuditReady from "@/components/cine/AuditReady";
import Compliance from "@/components/Compliance";
import StaffApp from "@/components/StaffApp";
import Pricing from "@/components/Pricing";
import CtaBand from "@/components/CtaBand";
import PilotCTA from "@/components/PilotCTA";
import { PILOT_READY } from "@/lib/config";

// Ana sayfa tek bir anlatı: açılış → dağınıklık → iki hâl → bir gün → modüller → küçük işler → denetime hazırlık → ekip → kurallar → fiyat.
// Bölümleri <Thread> soruları birbirine bağlar.
export default function Home() {
  return (
    <main className="flow">
      <CineHero />
      <Marquee />
      <Manifesto />
      <BeforeAfter />
      <Thread>Dağınıklık bitince bir gün nasıl geçiyor?</Thread>
      <DayStory />
      <Thread>Bu günü hangi parçalar taşıyor?</Thread>
      <ModuleStack />
      <DetailBoard />
      <Thread>Peki denetçi kapıdan girerse?</Thread>
      <AuditReady />
      <Thread>Peki ekip bunun neresinde?</Thread>
      <div data-rise>
        <StaffApp />
      </div>
      <Thread>Saatler birikince hesabı kim tutuyor?</Thread>
      <div data-rise>
        <Compliance />
      </div>
      <Thread>Bunların hepsi ne kadar?</Thread>
      <div data-rise>
        <Pricing />
      </div>
      {PILOT_READY ? <PilotCTA /> : <CtaBand />}
    </main>
  );
}
