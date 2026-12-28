"use client";

import { Coffee, LogIn, LogOut, Undo2, X } from "lucide-react";
import type { ClockAction } from "@/lib/clock-state";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui";
import type { BreakTypeDto } from "@/lib/types";
import { BreakTypeButtons } from "./BreakTypes";
import type { ClockChoice } from "./useClockActions";

// Yan yana duran iki düğme (mola ve çıkış) görünüşü ve ikonuyla ayrılır: yanlış basılmasın.
const LOOK: Record<ClockAction, { label: string; variant: ButtonVariant; icon: typeof LogIn }> = {
  in: { label: "Giriş yap", variant: "success", icon: LogIn },
  out: { label: "Çıkış yap", variant: "primary", icon: LogOut },
  breakStart: { label: "Molaya çık", variant: "secondary", icon: Coffee },
  breakEnd: { label: "Moladan dön", variant: "success", icon: Undo2 },
  cancel: { label: "Vazgeç", variant: "secondary", icon: X },
};

export default function ClockButtons({ actions, loading, busy, size, fullWidth, onPress }: {
  actions: ClockAction[];
  loading: string | null;
  busy: boolean;
  size?: ButtonSize;
  fullWidth?: boolean;
  onPress: (action: ClockAction) => void;
}) {
  return actions.map((action) => {
    const { label, variant, icon: Icon } = LOOK[action];
    return (
      <Button
        key={action}
        type="button"
        // Molada ana iş dönmek; çıkış ikincil kalır.
        variant={action === "out" && actions.includes("breakEnd") ? "secondary" : variant}
        size={size}
        fullWidth={fullWidth}
        leftIcon={<Icon />}
        loading={loading === action}
        disabled={busy}
        onClick={() => onPress(action)}
      >
        {action === "cancel" ? <>{label}<span className="sr-only">, mola isteğini geri al</span></> : label}
      </Button>
    );
  });
}

// "Yalnız QR" modunda da bekleyen istek geri alınabilir: bu bir giriş-çıkış düğmesi değil.
export function WithdrawButton({ loading, busy, size, fullWidth, className, onPress }: {
  loading: string | null;
  busy: boolean;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
  onPress: (action: ClockAction) => void;
}) {
  return (
    <Button type="button" variant="ghost" size={size} fullWidth={fullWidth} className={className} leftIcon={<X />} loading={loading === "cancel"} disabled={busy} onClick={() => onPress("cancel")}>
      Mola isteğinden vazgeç
    </Button>
  );
}

// Kod okutulunca içerideki kişiye sorulan seçim: mola türleri ve çıkış aynı listede.
export function ChoiceButtons({ types, loading, busy, onChoose }: {
  types: BreakTypeDto[];
  loading: string | null; // "out" ya da seçilen türün id'si
  busy: boolean;
  onChoose: (c: ClockChoice, breakTypeId?: string) => void;
}) {
  return (
    <div className="grid gap-2.5">
      <BreakTypeButtons types={types} loadingId={loading} disabled={busy} onPick={(id) => onChoose("break", id)} />
      <Button type="button" size="lg" fullWidth className="h-16! text-base!" leftIcon={<LogOut />} loading={loading === "out"} disabled={busy} onClick={() => onChoose("out")}>
        Çıkış yap
      </Button>
    </div>
  );
}
