import { getMyTraining } from "@/lib/api-server";
import { PLAN_DAYS } from "@/lib/training";
import { PageHeader } from "@/components/ui";
import StaffTraining from "@/components/staff/StaffTraining";

export const metadata = { title: "İş kartları | Shiftle" };

export default async function StaffTrainingPage() {
  const training = await getMyTraining();
  const done = training.cards.filter((c) => c.approvedAt).length;
  const progress = training.cards.length > 0 ? `${training.cards.length} işin ${done} tanesini biliyorsun.` : "";
  return (
    <div>
      <PageHeader
        keepDescription
        title="İş kartları"
        description={training.dayNo <= PLAN_DAYS && training.cards.length > 0 ? `${training.dayNo}. günün. ${progress}` : progress || "İşin nasıl yapıldığını anlatan kartlar."}
      />
      <StaffTraining training={training} />
    </div>
  );
}
