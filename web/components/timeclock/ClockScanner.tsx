"use client";

import { useEffect, useRef, useState } from "react";
import { CameraOff } from "lucide-react";
import { parseClockQr, type ClockQrCode } from "@/lib/clock-qr";
import { Button, Modal, ModalBody, Spinner } from "@/components/ui";

const SIDE = 640; // okunan karenin kenarı (piksel)
const EVERY_MS = 120;

function cameraProblem(err: unknown): string {
  const name = err instanceof DOMException ? err.name : "";
  if (name === "NotAllowedError")
    return "Kamera izni verilmedi. Yeniden dene ve izin ver. İzin sorulmuyorsa telefonun ayarlarından Shiftle için kamerayı aç.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Bu cihazda kamera bulunamadı.";
  if (name === "NotReadableError") return "Kamerayı başka bir uygulama kullanıyor. Onu kapatıp yeniden dene.";
  if (!navigator.onLine) return "Bağlantın yok. İnternet gelince yeniden dene.";
  return "Kamera açılamadı.";
}

// Şubedeki giriş-çıkış kodunu uygulamanın içinden okur. iPhone'un kendi kamerası adresi ana ekrandaki
// uygulamada değil Safari'de açar, orada yeniden giriş gerekirdi. Görüntü cihazda çözülür, hiçbir yere gitmez.
export default function ClockScanner({ onScan, onClose }: { onScan: (code: ClockQrCode) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [foreign, setForeign] = useState(false);
  const report = useRef(onScan);
  useEffect(() => { report.current = onScan; });

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };

    async function start() {
      const { decodeQR } = await import("qr/decode.js"); // yalnız okuyucu açılınca iner
      const opened = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      stream = opened;
      const view = video.current;
      if (stopped || !view) return stop(); // izin beklerken pencere kapandı
      view.srcObject = opened;
      await view.play();
      setReady(true);

      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIDE;
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const read = () => {
        const { videoWidth: w, videoHeight: h } = view;
        const side = Math.min(w, h); // ekranda görünen kare alan
        let text = "";
        try {
          ctx.drawImage(view, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIDE, SIDE);
          text = decodeQR(ctx.getImageData(0, 0, SIDE, SIDE));
        } catch {
          // bu karede okunabilen kod yok
        }
        const code = parseClockQr(text);
        if (code) {
          stop();
          navigator.vibrate?.(60);
          report.current(code);
          return;
        }
        if (text) setForeign(true);
        timer = setTimeout(read, EVERY_MS);
      };
      read();
    }

    start().catch((err) => {
      if (stopped) return;
      stop();
      setProblem(cameraProblem(err));
    });

    // Arka plana geçince kamera kapanır (iPhone görüntüyü zaten dondurur), dönünce yeniden açılır.
    const onVisibility = () => (document.hidden ? stop() : setAttempt((n) => n + 1));
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [attempt]);

  return (
    <Modal title="QR okut" description="Şubedeki ekranda duran kodu çerçeveye al." onClose={onClose} size="sm">
      <ModalBody>
        {problem ? (
          <div role="alert" className="flex flex-col items-center gap-4 py-6 text-center">
            <CameraOff aria-hidden="true" className="size-8 text-muted" />
            <p className="text-sm text-ink-soft">{problem}</p>
            <p className="text-[13px] text-muted">Kodu telefonun kendi kamerasıyla da okutabilirsin.</p>
            <Button type="button" variant="secondary" onClick={() => { setProblem(null); setReady(false); setAttempt((n) => n + 1); }}>
              Yeniden dene
            </Button>
          </div>
        ) : (
          <>
            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-ink">
              <video ref={video} muted playsInline aria-label="Kamera görüntüsü" className="size-full object-cover" />
              {ready ? (
                <span aria-hidden="true" className="absolute inset-[14%] rounded-2xl border-[3px] border-white/90" />
              ) : (
                <span className="absolute inset-0 grid place-items-center text-white"><Spinner /></span>
              )}
            </div>
            <p role="status" className="text-center text-[13px] text-muted">
              {foreign ? "Bu, giriş-çıkış kodu değil. Şubedeki ekrandaki kodu okut." : "Görüntü kaydedilmez, telefonundan çıkmaz."}
            </p>
          </>
        )}
      </ModalBody>
    </Modal>
  );
}
