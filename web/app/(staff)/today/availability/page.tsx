import { getMyAvailabilities } from "@/lib/api-server";
import { PageHeader } from "@/components/ui";
import StaffAvailability from "@/components/staff/StaffAvailability";

export const metadata = { title: "Müsaitliğim | Shiftle" };

export default async function StaffAvailabilityPage() {
  const items = await getMyAvailabilities();
  return (
    <div>
      <PageHeader keepDescription title="Müsaitliğim" description="Okul, kurs gibi her hafta çalışamayacağın saatler." />
      <StaffAvailability items={items} />
    </div>
  );
}
