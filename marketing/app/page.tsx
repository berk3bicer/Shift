import CineHero from "@/components/cine/CineHero";
import Marquee from "@/components/cine/Marquee";
import Manifesto from "@/components/cine/Manifesto";
import BeforeAfter from "@/components/cine/BeforeAfter";
import Thread from "@/components/cine/Thread";
import DayStory from "@/components/cine/DayStory";
import ModuleStack from "@/components/cine/ModuleStack";
import DetailBoard from "@/components/cine/DetailBoard";
import SectorStart from "@/components/cine/SectorStart";
import AuditReady from "@/components/cine/AuditReady";
import MonthEnd from "@/components/cine/MonthEnd";
import Compliance from "@/components/Compliance";
import StaffApp from "@/components/StaffApp";
import Pricing from "@/components/Pricing";
import CtaBand from "@/components/CtaBand";
import PilotCTA from "@/components/PilotCTA";
import JsonLd from "@/components/JsonLd";
import { ORG_LD, SITE_LD } from "@/lib/seo";
import { PILOT_READY } from "@/lib/config";
import { OPERATIONS_ONLY } from "@/lib/pilot";

// Ana sayfa tek bir anlatı: açılış → dağınıklık → iki hâl → bir gün → modüller → küçük işler → sektöre göre hazır kurulum → denetime hazırlık → ekip → ay sonu → ödenecek tutar ve kurallar → fiyat.
// Bölümleri <Thread> soruları birbirine bağlar.
export default function Home() {
  return (
    <main className="flow">
      <JsonLd data={SITE_LD} />
      <JsonLd data={ORG_LD} />
      <CineHero />
      <Marquee />
      <Manifesto />
      <BeforeAfter />
      <Thread>Dağınıklık bitince bir gün nasıl geçiyor?</Thread>
      <DayStory />
      <Thread>Bu günü hangi parçalar taşıyor?</Thread>
      <ModuleStack />
      <DetailBoard />
      <Thread>Peki sıfırdan mı başlayacaksın?</Thread>
      <SectorStart />
      <Thread>Peki denetçi kapıdan girerse?</Thread>
      <AuditReady />
      <Thread>Peki ekip bunun neresinde?</Thread>
      <div data-rise>
        <StaffApp />
      </div>
      {!OPERATIONS_ONLY && (
        <>
          <Thread>Saatler birikince hesabı kim tutuyor?</Thread>
          <MonthEnd />
        </>
      )}
      <Thread>{OPERATIONS_ONLY ? "Peki kuralları kim hatırlıyor?" : "Ödenecek tutarın içinde ne var?"}</Thread>
      <div data-rise>
        <Compliance />
      </div>
      <Thread>Peki fiyatı nasıl öğrenirsin?</Thread>
      <div data-rise>
        <Pricing />
      </div>
      {PILOT_READY ? <PilotCTA /> : <CtaBand />}
    </main>
  );
}
