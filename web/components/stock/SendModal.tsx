"use client";

import { useState } from "react";
import { Check, Copy, Mail, MessageCircle } from "lucide-react";
import { ApiClientError, sendStockOrder } from "@/lib/api-client";
import { whatsappHref } from "@/lib/phone";
import type { SupplierDto } from "@/lib/types";
import { Alert, Button, buttonStyles, Modal, ModalBody, ModalFooter } from "@/components/ui";

/** Sipariş metnini gösterir; kişi kendi WhatsApp'ından ya da e-postasından gönderir, sonra burada işaretler. */
export default function SendModal({ orderId, text, supplier, draft, onClose, onSent }: {
  orderId: string;
  text: string;
  supplier: SupplierDto | null; // silinmişse null: yalnız kopyalanır
  draft: boolean;
  onClose: () => void;
  onSent: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chat = supplier?.phone ? whatsappHref(supplier.phone) : null;
  const link = buttonStyles({ variant: "secondary", hasLeftIcon: true });

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setError("Kopyalanamadı. Metni seçip elle kopyalayabilirsin.");
    }
  }

  async function sent() {
    setSaving(true);
    setError(null);
    try {
      await sendStockOrder(orderId);
      onSent();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Sipariş işaretlenemedi. Tekrar dene.");
      setSaving(false);
    }
  }

  return (
    <Modal
      title={draft ? "Siparişi gönder" : "Sipariş metni"}
      description={draft ? "Shiftle firmaya mesaj göndermez, metni sen gönderirsin. Gönderdikten sonra işaretle, ürünler yolda görünsün." : undefined}
      dismissible={!saving}
      onClose={onClose}
    >
      <ModalBody>
        {error && <Alert tone="danger">{error}</Alert>}
        <p className="max-h-72 overflow-y-auto whitespace-pre-line rounded-lg bg-subtle px-4 py-3 text-sm leading-6 text-ink wrap-anywhere">{text}</p>
        <div className="flex flex-wrap gap-2">
          {chat && <a href={`${chat}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={link}><MessageCircle />{"WhatsApp'ta aç"}</a>}
          {supplier?.email && <a href={`mailto:${encodeURIComponent(supplier.email)}?subject=${encodeURIComponent("Sipariş")}&body=${encodeURIComponent(text)}`} className={link}><Mail />E-posta yaz</a>}
          <Button type="button" variant="secondary" leftIcon={copied ? <Check /> : <Copy />} onClick={copy}>{copied ? "Kopyalandı" : "Metni kopyala"}</Button>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>{draft ? "Sonra gönder" : "Kapat"}</Button>
        {draft && <Button type="button" loading={saving} onClick={sent}>Gönderdim, işaretle</Button>}
      </ModalFooter>
    </Modal>
  );
}
