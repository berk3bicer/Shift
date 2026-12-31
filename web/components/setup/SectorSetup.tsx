"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addedText } from "@/lib/sector-pack";
import { useReveal } from "@/lib/use-reveal";
import type { SectorPackDto } from "@/lib/types";
import { Alert, Card, CardBody } from "@/components/ui";
import SectorPack from "./SectorPack";

// "Hazır kurulum" sayfası: kurulumdan sonra da alan paketinden ekleme.
export default function SectorSetup({ pack }: { pack: SectorPackDto }) {
  const router = useRouter();
  const [done, setDone] = useState<string | null>(null);
  const ref = useReveal(done);

  return (
    <div className="max-w-2xl space-y-6">
      {done && <Alert ref={ref} tone="success" onDismiss={() => setDone(null)}>{done}</Alert>}
      <Card>
        <CardBody className="max-sm:px-4">
          <SectorPack
            initialPack={pack}
            submitLabel="Seçilenleri ekle"
            onDone={(result) => {
              const added = addedText(result);
              setDone(added ? `${added} eklendi.` : "Yeni bir şey eklenmedi, seçtiklerin zaten vardı.");
              router.refresh();
            }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
