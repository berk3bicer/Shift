"use client";

import { Checkbox } from "@/components/ui";

// Yöneticinin ücret ve bordroyu görmesi. Yalnız sahip açıp kapatır; diğer roller ücreti zaten görmez.
export default function PayAccess({ hidden, onChange }: { hidden: boolean; onChange: (hidden: boolean) => void }) {
  return (
    <div>
      <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm text-ink">
        <Checkbox checked={!hidden} aria-describedby="pay-access-hint" onChange={(e) => onChange(!e.target.checked)} />
        Ücret ve bordroyu görsün
      </label>
      <p id="pay-access-hint" className="text-[13px] text-muted">
        {hidden ? "Saat ücretleri, maliyet ve Bordro sayfası ona kapalı. Çalışma saatlerini görür." : "Kendi şubelerindeki kıdemli ve personelin ücretini görür, değiştiremez."}
      </p>
    </div>
  );
}
