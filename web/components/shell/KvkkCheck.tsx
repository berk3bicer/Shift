import { MARKETING_URL } from "@/lib/config";
import { KVKK_STATEMENT, TERMS_STATEMENT } from "@/lib/kvkk";
import { Checkbox } from "@/components/ui";

type Props = { checked: boolean; onChange: (checked: boolean) => void };

// Kayıt ve davet kutuları. Metinler pazarlama sitesindedir; işaretlenen sürüm sunucuya kaydedilir.
function LegalCheck({ checked, onChange, path, label, statement }: Props & { path: string; label: string; statement: string }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] text-muted">
      <Checkbox className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <a
          href={`${MARKETING_URL}${path}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink underline-offset-4 hover:underline"
        >
          {label}
        </a>
        {statement}
      </span>
    </label>
  );
}

export function KvkkCheck(props: Props) {
  return <LegalCheck {...props} path="/kvkk" label="KVKK Aydınlatma Metni" statement={KVKK_STATEMENT} />;
}

/** Yalnız işletme sahibinin kaydında: hizmet ve veri işleme koşulları. */
export function TermsCheck(props: Props) {
  return <LegalCheck {...props} path="/kosullar" label="Kullanım Koşulları" statement={TERMS_STATEMENT} />;
}
