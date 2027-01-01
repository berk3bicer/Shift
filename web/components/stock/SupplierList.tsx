"use client";

import { useState } from "react";
import { MessageCircle, Pencil, Phone, Plus, Store } from "lucide-react";
import { telHref, whatsappHref } from "@/lib/phone";
import { deliveryText } from "@/lib/stock";
import type { StockItemDto, SupplierDto } from "@/lib/types";
import { Button, buttonStyles, Card, EmptyState, IconButton } from "@/components/ui";
import SupplierForm from "./SupplierForm";

export default function SupplierList({ suppliers, items, branchId, adding, onAdd, onClose, onSaved }: {
  suppliers: SupplierDto[];
  items: StockItemDto[];
  branchId: string;
  adding: boolean;
  onAdd: () => void;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [editing, setEditing] = useState<SupplierDto | null>(null);
  const icon = buttonStyles({ variant: "ghost", iconOnly: true });

  return (
    <>
      {(adding || editing) && (
        <SupplierForm
          editing={editing}
          branchId={branchId}
          onClose={() => { setEditing(null); onClose(); }}
          onSaved={(m) => { setEditing(null); onSaved(m); }}
        />
      )}
      {suppliers.length === 0 ? (
        <EmptyState
          bordered
          icon={<Store />}
          title="Henüz tedarikçi yok"
          description="Mal aldığın firmayı ve teslimat günlerini ekle. Sipariş metni ona göre hazırlanır."
          action={<Button type="button" leftIcon={<Plus />} onClick={onAdd}>Tedarikçi ekle</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {suppliers.map((s) => {
              const count = items.filter((i) => i.supplierId === s.id).length;
              const chat = s.phone && whatsappHref(s.phone);
              const days = deliveryText(s.deliveryDays);
              return (
                <li key={s.id} className="flex items-center gap-2 px-5 py-3.5">
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium text-ink wrap-anywhere">{s.name}</p>
                    <p className="text-muted">{[count > 0 ? `${count} ürün` : "Ürün bağlanmadı", days && `teslimat: ${days}`].filter(Boolean).join(", ")}</p>
                    {s.note && <p className="mt-0.5 text-[13px] text-muted wrap-anywhere">{s.note}</p>}
                  </div>
                  {s.phone && <a href={telHref(s.phone)} aria-label={`${s.name}: ara`} title="Ara" className={icon}><Phone /></a>}
                  {chat && <a href={chat} target="_blank" rel="noreferrer" aria-label={`${s.name}: WhatsApp'ta yaz`} title="WhatsApp'ta yaz" className={icon}><MessageCircle /></a>}
                  <IconButton type="button" label={`${s.name}: düzenle`} onClick={() => setEditing(s)}><Pencil /></IconButton>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
