import { Button } from "@/components/ui";

// Yerinde sonuçlanan talebin iki düğmesi (izin, havuz, takas): hep altta, eşit genişlikte, aynı sırada.
export default function DecideButtons({ busy, disabled, onReject, onApprove }: { busy: boolean; disabled: boolean; onReject: () => void; onApprove: () => void }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={onReject}>Reddet</Button>
      <Button type="button" variant="success" size="sm" loading={busy} disabled={disabled} onClick={onApprove}>Onayla</Button>
    </div>
  );
}
