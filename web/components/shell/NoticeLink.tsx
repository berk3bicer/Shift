"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Bandın "Abonelik" bağlantısı; kişi zaten o sayfadaysa çizilmez.
export function NoticeLink({ children }: { children: string }) {
  if (usePathname() === "/abonelik") return null;
  return (
    <Link href="/abonelik" className="font-semibold underline underline-offset-4">
      {children}
    </Link>
  );
}
