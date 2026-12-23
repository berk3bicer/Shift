"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";

/** Ayar formunun Kaydet butonu. Sayfada yedi form var, hepsi koyu dururken hangisinin beklediği
 *  anlaşılmıyordu: formda bir şey değişince koyulaşır, gönderilince sakinleşir. Her zaman basılabilir. */
export default function SaveButton({ loading }: { loading: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const changed = () => setDirty(true);
    const sent = () => setDirty(false);
    form.addEventListener("input", changed);
    form.addEventListener("submit", sent);
    return () => {
      form.removeEventListener("input", changed);
      form.removeEventListener("submit", sent);
    };
  }, []);

  return (
    <Button ref={ref} type="submit" variant={dirty ? "primary" : "secondary"} loading={loading}>
      Kaydet
    </Button>
  );
}
