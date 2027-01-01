"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Alert, Button, Field, IconButton, Modal, ModalBody, ModalFooter, PasswordInput } from "@/components/ui";
import { MIN_PASSWORD, PASSWORD_HINT, PASSWORD_SHORT } from "@/lib/password";
import { syncPush } from "@/lib/push-client";

// Kullanıcı satırındaki (personel telefonunda üst çubuktaki) anahtar: şifreyi değiştirir, diğer cihazlardaki oturumları kapatır.
export function ChangePasswordButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label="Şifre değiştir" size="sm" type="button" onClick={() => setOpen(true)} className={className}>
        <KeyRound />
      </IconButton>
      {open && <PasswordModal onClose={() => setOpen(false)} />}
    </>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!current) return setError("Şimdiki şifreni yaz.");
    if (next.length < MIN_PASSWORD) return setError(PASSWORD_SHORT);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.title ?? "Şifre değiştirilemedi.");
        return;
      }
      setDone(true);
      void syncPush(); // sunucu bütün bildirim aboneliklerini sildi; bu cihazınki geri yazılır
    } catch {
      setError("Sunucuya ulaşılamadı.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Şifre değiştir"
      description={done ? undefined : "Diğer cihazlardaki oturumların kapanır, bu cihazda açık kalırsın."}
      size="sm"
      onClose={onClose}
    >
      {done ? (
        <>
          <ModalBody>
            <Alert tone="success">Şifren değişti. Diğer cihazlar en geç 15 dakika içinde çıkar.</Alert>
          </ModalBody>
          <ModalFooter>
            <Button type="button" onClick={onClose}>
              Tamam
            </Button>
          </ModalFooter>
        </>
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex min-h-0 flex-col">
          <ModalBody>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Şimdiki şifre" htmlFor="currentPassword">
              <PasswordInput id="currentPassword" data-autofocus autoComplete="current-password" controlSize="lg" value={current} onChange={(e) => setCurrent(e.target.value)} />
            </Field>
            <Field label="Yeni şifre" htmlFor="newPassword" hint={PASSWORD_HINT}>
              <PasswordInput id="newPassword" autoComplete="new-password" controlSize="lg" value={next} onChange={(e) => setNext(e.target.value)} />
            </Field>
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Vazgeç
            </Button>
            <Button type="submit" loading={saving}>
              Değiştir
            </Button>
          </ModalFooter>
        </form>
      )}
    </Modal>
  );
}
