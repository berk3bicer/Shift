import { MARKETING_URL } from "@/lib/config";
import { KVKK_STATEMENT } from "@/lib/kvkk";
import { Checkbox } from "@/components/ui";

// KVKK onay kutusu (kayıt ve davet kabulü). Metin pazarlama sitesindedir; işaretlenen sürüm sunucuya kaydedilir.
export function KvkkCheck({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] text-muted">
      <Checkbox className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <a
          href={`${MARKETING_URL}/kvkk`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink underline-offset-4 hover:underline"
        >
          KVKK Aydınlatma Metni
        </a>
        {KVKK_STATEMENT}
      </span>
    </label>
  );
}
