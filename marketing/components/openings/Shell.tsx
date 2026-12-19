import type { ReactNode } from "react";
import clsx from "clsx";

/** Sayfa açılışlarının ortak çerçevesi: yalnız yuvarlak renkli alan; düzen ve görsel her sayfada farklı. */
export default function Shell({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className="px-2 pt-[4.5rem] sm:px-3">
      <div className={clsx("relative overflow-clip rounded-[1.75rem] sm:rounded-[2.5rem]", className)}>{children}</div>
    </section>
  );
}
