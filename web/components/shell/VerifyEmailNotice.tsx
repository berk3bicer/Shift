"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Modal, ModalBody, ModalFooter } from "@/components/ui/Modal";
import { ApiClientError, fixMyEmail, resendVerification } from "@/lib/api-client";

// E-posta doğrulanana kadar görünür: sahip ekibini davet edemez, kodla katılan kişi şifresini yenileyemeyebilir.
export function VerifyEmailNotice({ email: current, owner }: { email: string; owner: boolean }) {
  const router = useRouter();
  const [fixed, setFixed] = useState<string | null>(null); // sayfa tazelenene kadar yeni adres
  const [fixing, setFixing] = useState(false);
  const email = fixed ?? current;
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setState("sending");
    setError(null);
    try {
      await resendVerification();
      setState("sent");
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "E-posta gönderilemedi. Tekrar dene.");
      setState("idle");
    }
  }

  return (
    <div>
      <Alert tone={error ? "danger" : "info"} title="E-postanı doğrula">
        <p className="break-words">
          {error ??
            (state === "sent"
              ? `Yeni bağlantıyı ${email} adresine gönderdik. Gelmediyse spam (istenmeyen) klasörüne de bak.`
              : `${email} adresine bir bağlantı gönderdik. ${owner ? "Doğrulayana kadar ekibini davet edemezsin." : "Şifreni unutursan yenisi bu adrese gelir; adresin doğruysa bağlantıya tıkla."}`)}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {state !== "sent" && (
            <Button type="button" variant="secondary" size="sm" loading={state === "sending"} onClick={resend}>
              Yeniden gönder
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={() => setFixing(true)}>
            Adresi düzelt
          </Button>
        </div>
      </Alert>
      {fixing && (
        <FixEmailModal
          onClose={() => setFixing(false)}
          onSaved={(next) => {
            setFixing(false);
            setFixed(next);
            setState("sent");
            setError(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function FixEmailModal({ onClose, onSaved }: { onClose: () => void; onSaved: (email: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    const next = email.trim().toLowerCase();
    if (!next) return setError("Doğru e-postanı yaz.");
    if (!password) return setError("Şifreni yaz.");
    setSaving(true);
    setError(null);
    try {
      await fixMyEmail(next, password);
      onSaved(next);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "E-posta kaydedilemedi.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Adresi düzelt" size="sm" onClose={onClose} dismissible={!saving}>
      <form onSubmit={submit} noValidate>
        <ModalBody>
          {error && <Alert tone="danger">{error}</Alert>}
          <Field label="Doğru e-posta" htmlFor="fix-email">
            <Input id="fix-email" type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Şifren" htmlFor="fix-password">
            <Input id="fix-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Vazgeç</Button>
          <Button type="submit" loading={saving}>Kaydet</Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
