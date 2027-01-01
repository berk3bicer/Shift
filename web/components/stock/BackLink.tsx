import { ChevronLeft } from "lucide-react";
import { ButtonLink } from "@/components/ui";

export default function BackLink({ section }: { section: "stok" | "siparisler" }) {
  return (
    <ButtonLink href={`/stok?bolum=${section}`} variant="ghost" size="sm" leftIcon={<ChevronLeft />} className="-ml-2 mb-2">
      {section === "stok" ? "Stok" : "Siparişler"}
    </ButtonLink>
  );
}
