"use client";

import { useEffect, useState } from "react";
import { Share } from "lucide-react";
import { Alert } from "@/components/ui";

// "Ana ekrana ekle" ipucu. Android/masaüstü Chrome zaten native prompt gösterir;
// iOS Safari göstermez → paylaş → "Ana Ekrana Ekle" talimatı. Zaten standalone (kurulu)
// açıldıysa hiç gösterme. Kullanıcı kapatınca oturum boyunca sessiz (sessionStorage).
export default function InstallHint() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // iOS Safari
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const dismissed = sessionStorage.getItem("installHintDismissed") === "1";
    if (standalone || !isIOS || dismissed) return;
    const id = setTimeout(() => setShow(true), 0);
    return () => clearTimeout(id);
  }, []);

  if (!show) return null;

  return (
    <Alert
      tone="info"
      title="Ana ekranına ekle"
      onDismiss={() => {
        sessionStorage.setItem("installHintDismissed", "1");
        setShow(false);
      }}
    >
      <span className="inline-flex flex-wrap items-center gap-1">
        Paylaş simgesine <Share className="inline size-3.5" aria-hidden="true" /> dokun, ardından
        &ldquo;Ana Ekrana Ekle&rdquo; seçeneğini seç.
      </span>
    </Alert>
  );
}
