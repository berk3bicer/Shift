import { at } from "./parts";

/** Kaydın geçmişi (web ClockHistoryModal): en yeni düzeltme üstte. */
export default function ClockHistory() {
  return (
    <span className="mx-auto block w-full max-w-[26rem] rounded-xl bg-white p-4 text-left text-[#1c1713] shadow-frame">
      <span className="block text-[15px] font-semibold leading-tight">Kaydın geçmişi</span>
      <span className="mt-0.5 block text-[11px] text-muted">Mert Aydın, 10 Ara</span>
      <span className="mt-2 block divide-y divide-line border-t border-line">
        <span className="act block py-2.5" style={at(700)}>
          <span className="block text-[12.5px] font-medium leading-snug tabular-nums">Saat düzeltildi: 11:12 – … yerine <span className="whitespace-nowrap">11:12 – 19:06</span></span>
          <span className="mt-0.5 block text-[11px] tabular-nums text-muted">Zeynep Ateş, 10 Ara 20:15</span>
          <span className="mt-1 block text-[12px] leading-snug text-[#3a322b]">Neden: Çıkışı unutmuş, saatini sordum</span>
        </span>
        <span className="block pt-2.5">
          <span className="block text-[12.5px] font-medium leading-snug">Geç giriş onaylandı</span>
          <span className="mt-0.5 block text-[11px] tabular-nums text-muted">Zeynep Ateş, 10 Ara 11:30</span>
        </span>
      </span>
    </span>
  );
}
