"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "./Button";

// Native <dialog> tabanlı modal: odak tuzağı, arka planı etkisizleştirme (inert), Esc ile
// kapanma ve ekran okuyucu rolü tarayıcıdan gelir. Mobilde alttan açılan sayfa olur
// (stiller globals.css → .ui-modal).
//
// Kullanım (koşullu render ile — açıkken mount et, kapatınca unmount et):
//   {open && (
//     <Modal title="Yeni görev" description="…" onClose={() => setOpen(false)}>
//       <form onSubmit={…}>
//         <ModalBody>…alanlar…</ModalBody>
//         <ModalFooter>
//           <Button variant="secondary" type="button" onClick={close}>Vazgeç</Button>
//           <Button type="submit" loading={saving}>Kaydet</Button>
//         </ModalFooter>
//       </form>
//     </Modal>
//   )}
export type ModalSize = "sm" | "md" | "lg" | "xl";

const SIZES: Record<ModalSize, string> = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-2xl",
};

export function Modal({
  open = true,
  onClose,
  title,
  description,
  icon,
  size = "md",
  dismissible = true,
  className,
  children,
}: {
  open?: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Başlığın solunda küçük ikon kutusu (isteğe bağlı). */
  icon?: ReactNode;
  size?: ModalSize;
  /** false → Esc / dış tıklama / X kapatmaz (kayıt sürerken kilitlemek için). */
  dismissible?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const pressedOnBackdrop = useRef(false);
  const titleId = useId();
  const descId = useId();

  // Koşullu render edilen modal unmount olurken top-layer'da asılı kalmasın. Öğe o anda DOM'dan
  // çıkmış olur, tarayıcı odağı geri veremez: pencereyi açan öğeye biz döneriz.
  // (Açan öğe showModal'dan önce okunmalı, bu yüzden ilk effect.)
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    return () => {
      if (dialog?.open) dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // showModal ilk odaklanabilir öğeye (çoğu zaman kapat ×) gider; işaretli öğe varsa ona geç.
      // İşaretli öğe yoksa odak başlığa verilir: Safari dokunuşla açılan pencerede de × düğmesine
      // odak halkası çiziyordu. Tab yine × ile başlar, ekran okuyucu başlığı okur.
      const marked = dialog.querySelector<HTMLElement>("[data-autofocus]");
      if (marked) marked.focus();
      else if (document.activeElement?.hasAttribute("data-modal-close")) titleRef.current?.focus();
    } else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        // Üst üste iki pencerede Esc yalnız üsttekini kapatır (React olayı alttakine de taşır).
        if (e.target !== e.currentTarget) return;
        if (dismissible) onClose();
      }}
      // Tarayıcı bazen sormadan kapatır (Android'de art arda geri tuşu). Durum açık kalırsa düğme
      // pencereyi bir daha açmaz; kilitli pencere ise geri gelir.
      onClose={(e) => {
        const dialog = ref.current;
        if (!open || !dialog || dialog.open || e.target !== dialog) return;
        if (dismissible) onClose();
        else dialog.showModal();
      }}
      onPointerDown={(e) => {
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // Yalnız basma VE bırakma arka planda olduysa kapat (içeride metin seçerken
        // fare dışarı taşarsa kapanmasın).
        if (dismissible && pressedOnBackdrop.current && e.target === e.currentTarget) onClose();
        pressedOnBackdrop.current = false;
      }}
      className={cn("ui-modal", SIZES[size], className)}
    >
      <div className="ui-modal-panel">
        <div className="flex shrink-0 items-start gap-3 px-5 pb-1 pt-5 sm:px-6">
          {icon && (
            <span className="flex h-[1.625rem] shrink-0 items-end text-muted [&_svg]:mb-0.5 [&_svg]:size-[18px]">
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id={titleId} ref={titleRef} tabIndex={-1} className="text-heading text-ink outline-none!">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-[13px] leading-5 text-muted">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <IconButton label="Kapat" data-modal-close size="sm" type="button" onClick={onClose} className="-mr-1.5 -mt-1">
              <X />
            </IconButton>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Kaydırılabilir gövde. Alanlar arası boşluk: space-y-4. */
export function ModalBody({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div className={cn("min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-6 pt-4 sm:px-6", className)}>
      {children}
    </div>
  );
}

/** Eylem çubuğu: masaüstünde sağa yaslı, mobilde tam genişlik ve birincil en üstte. */
export function ModalFooter({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div
      className={cn(
        "ui-modal-footer flex shrink-0 flex-col-reverse gap-2 border-t border-line bg-subtle/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:px-6",
        className,
      )}
    >
      {children}
    </div>
  );
}
