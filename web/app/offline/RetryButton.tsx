"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui";
import { onBackOnline } from "@/lib/pwa";

// Bu sayfa, istenen adresin yerine gösterilir: yenilemek kullanıcıyı gitmek istediği yere götürür.
export function RetryButton() {
  useEffect(() => onBackOnline(() => window.location.reload()), []);
  return (
    <Button type="button" className="mt-6" onClick={() => window.location.reload()}>
      Tekrar dene
    </Button>
  );
}
