"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { IconButton } from "@/components/ui/Button";

// Çıkış — sessiz ikon butonu (kenar menü kullanıcı satırı ve personel başlığı).
// Yanlışlıkla basılmasın diye birincil eylemlerden uzakta, ghost tonda durur.
export default function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <IconButton label="Çıkış yap" size="sm" type="button" onClick={onLogout} loading={loading} className={className}>
      <LogOut />
    </IconButton>
  );
}
