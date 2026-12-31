import { Select } from "@/components/ui";
import type { SelectProps } from "@/components/ui/Input";
import { BUSINESS_TYPES } from "@/lib/price-request";

// "İşletmenin alanı" seçimi: kayıt formu ve hazır kurulum aynı listeyi, aynı gruplarla gösterir.
const GROUPS = [...new Set(BUSINESS_TYPES.map((t) => t.group))];

/** value -1 ise "Seç" yazar (henüz seçilmedi). */
export default function SectorSelect(props: Omit<SelectProps, "children">) {
  return (
    <Select {...props}>
      {props.value === -1 && <option value={-1} disabled>Seç</option>}
      {GROUPS.map((group) => {
        const options = BUSINESS_TYPES.filter((t) => t.group === group).map((t) => <option key={t.value} value={t.value}>{t.label}</option>);
        return group ? <optgroup key={group} label={group}>{options}</optgroup> : options;
      })}
    </Select>
  );
}
