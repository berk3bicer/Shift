"use client";

import { useState, type ReactNode } from "react";
import { Download, FileText, Image as ImageIcon, Trash2 } from "lucide-react";
import { documentFileUrl } from "@/lib/api-client";
import { formatInstantDate } from "@/lib/date";
import { sizeText } from "@/lib/documents";
import type { DocumentFileDto } from "@/lib/types";
import { IconButton, Modal, ModalBody, buttonStyles } from "@/components/ui";

// Tek dosya satırı: fotoğraf sayfanın üstünde, PDF yeni sekmede açılır.
export default function FileRow({ file, note, removeLabel = "Sil", onRemove, disabled }: {
  file: DocumentFileDto;
  note?: ReactNode;
  removeLabel?: string;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const image = file.contentType.startsWith("image/");
  const row = "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-subtle";
  const body = (
    <>
      <span aria-hidden="true" className="shrink-0 text-muted [&_svg]:size-4">{image ? <ImageIcon /> : <FileText />}</span>
      <span className="min-w-0 flex-1">
        <span className="block break-all text-[13px] font-medium text-ink">{file.name}</span>
        <span className="block text-xs text-muted">
          {sizeText(file.size)}, {formatInstantDate(file.uploadedAt)}
          {file.uploadedByName ? `, ${file.uploadedByName}` : ""}
        </span>
        {note && <span className="block text-xs text-ink-soft">{note}</span>}
      </span>
    </>
  );

  return (
    <li className="flex items-center gap-1">
      {image ? (
        <button type="button" onClick={() => setOpen(true)} className={row}>{body}</button>
      ) : (
        <a href={documentFileUrl(file.id)} target="_blank" rel="noopener" className={row}>
          {body}
          <span className="sr-only">(yeni sekmede açılır)</span>
        </a>
      )}
      <a href={documentFileUrl(file.id, true)} download aria-label={`${file.name}: indir`} title="İndir" className={buttonStyles({ variant: "ghost", iconOnly: true, className: "size-11!" })}>
        <Download aria-hidden="true" />
      </a>
      {onRemove && (
        <IconButton type="button" label={`${file.name}: ${removeLabel.toLocaleLowerCase("tr")}`} className="size-11!" disabled={disabled} onClick={onRemove}>
          <Trash2 />
        </IconButton>
      )}
      {open && (
        <Modal title={file.name} size="xl" onClose={() => setOpen(false)}>
          <ModalBody>
            {/* eslint-disable-next-line @next/next/no-img-element -- yetkili uçtan akan dosya, küçültücüden geçmez */}
            <img src={documentFileUrl(file.id)} alt={file.name} className="mx-auto max-h-[70dvh] w-full object-contain" />
          </ModalBody>
        </Modal>
      )}
    </li>
  );
}
