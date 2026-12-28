import { CalendarCheck, ChevronLeft } from "lucide-react";
import { getMyCoverOffers } from "@/lib/api-server";
import { nowWallClock } from "@/lib/date";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import StaffCover from "@/components/staff/StaffCover";

export const metadata = { title: "Sana sorulan vardiyalar | Shiftle" };

// Bildirimden gelinen sayfa. Soru bu arada kapanmış olabilir; o zaman nedenini söyler.
export default async function StaffCoverPage() {
  const offers = await getMyCoverOffers();
  return (
    <div className="panel:max-w-3xl">
      <ButtonLink href="/today" variant="ghost" size="sm" leftIcon={<ChevronLeft />} className="-ml-2 mb-2 panel:hidden!">
        Bugün
      </ButtonLink>
      <PageHeader title="Sana sorulan vardiyalar" />
      <StaffCover
        offers={offers}
        now={nowWallClock()}
        empty={
          <EmptyState
            bordered
            icon={<CalendarCheck />}
            title="Bekleyen soru yok"
            description="Bildirim geldiyse vardiyayı bir arkadaşın almış ya da plan değişmiş olabilir."
          />
        }
      />
    </div>
  );
}
