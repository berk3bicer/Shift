"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

const never = () => () => {};

/** Kâğıda basılacak belge. Ekranda görünmez; sayfada böyle bir belge varken yazdırınca yalnız o basılır
 *  (globals.css → .ui-print). Aynı anda tek belge render et. */
export default function PrintSheet({ wide = false, margin, children }: { wide?: boolean; margin?: string; children: ReactNode }) {
  const mounted = useSyncExternalStore(never, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <div className="ui-print">
      <style>{`@page { size: A4 ${wide ? "landscape" : "portrait"}; margin: ${margin ?? (wide ? "8mm" : "14mm")}; }`}</style>
      {children}
    </div>,
    document.body,
  );
}
