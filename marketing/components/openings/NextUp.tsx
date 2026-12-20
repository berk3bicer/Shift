import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/ui";

/** Sayfaları zincire bağlar: her sayfa bir sonrakine açılır. */
export default function NextUp({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Container className="pb-6">
      <Link href={href} className="journey group flex items-center justify-between gap-6 border-y-2 border-espresso py-8 sm:py-10">
        <span className="min-w-0">
          <span className="block text-base">Sıradaki: {text}</span>
          <span className="mt-1 block break-words font-display text-[clamp(1.875rem,4.5vw,3.5rem)] font-extrabold leading-tight tracking-[-0.03em]">{title}</span>
        </span>
        <ArrowRight aria-hidden="true" className="size-10 shrink-0 transition-transform duration-300 group-hover:translate-x-2" />
      </Link>
    </Container>
  );
}
