"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Modal, ModalFooter } from "@/components/ui/Modal";
import { afterLogout, beforeLogout } from "@/lib/device-cleanup";

// Çıkış — sessiz ikon butonu (kenar menü kullanıcı satırı ve personel başlığı).
// Yanlışlıkla basılmasın diye birincil eylemlerden uzakta, ghost tonda durur.
export default function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onLogout() {
    setLoading(true);
    try {
      // Oturum sunucuda kapanır. Bağlantı yokken giriş sayfasına gitmek "çıktım" sandırırdı;
      // ortak tablette bir sonraki kişi açık oturumu bulurdu.
      if (!navigator.onLine) throw new Error("offline");
      await beforeLogout();
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setFailed(true);
      setLoading(false);
      return;
    }
    await afterLogout();
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      <IconButton label="Çıkış yap" size="sm" type="button" onClick={onLogout} loading={loading} className={className}>
        <LogOut />
      </IconButton>
      {failed && (
        <Modal
          title="Çıkış yapılamadı"
          description="İnternet bağlantısı yok, oturumun hâlâ açık. Bağlantı gelince tekrar dene."
          size="sm"
          onClose={() => setFailed(false)}
        >
          <ModalFooter className="mt-5">
            <Button type="button" onClick={() => setFailed(false)}>
              Tamam
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </>
  );
}
