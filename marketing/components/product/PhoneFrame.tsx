import type { ReactNode } from "react";
import clsx from "clsx";

// Telefon çerçevesi: personel PWA ekranları için. Statik, dekoratif (role="img").
export default function PhoneFrame({
  children,
  className,
  label = "Shiftle personel uygulaması ekran görüntüsü",
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={clsx(
        "mx-auto w-full max-w-[300px] select-none rounded-[2.25rem] bg-espresso p-2 font-sans shadow-frame",
        className,
      )}
    >
      <div aria-hidden="true" className="relative overflow-hidden rounded-[1.75rem] bg-[#faf8f5]">
        <span className="absolute left-1/2 top-2 z-10 h-4 w-16 -translate-x-1/2 rounded-full bg-espresso" />
        {children}
      </div>
    </div>
  );
}
