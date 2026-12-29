import { Fragment, type ReactNode } from "react";
import { LEGAL, type Block, type LegalDoc } from "@/lib/legal-content";

// Metin verisini (lib/legal-content.ts) ekrana çizer. İçerik değil yalnız sunum burada.
// Satır içi işaretler: **kalın**, [bağlantı](adres), {{ad}} (LEGAL alanı; boşsa köşeli parantezle görünür).
const INLINE = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\{\{\w+\}\})/g;

export function inline(text: string, linkBase = ""): ReactNode {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("{{")) {
      const key = part.slice(2, -2) as keyof typeof LEGAL;
      return <strong key={i}>{LEGAL[key] || `[${key}]`}</strong>;
    }
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (m) return <a key={i} href={m[2].startsWith("/") ? `${linkBase}${m[2]}` : m[2]} target="_blank" rel="noopener noreferrer">{m[1]}</a>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function BlockView({ block, linkBase }: { block: Block; linkBase: string }) {
  if ("p" in block) return <p>{inline(block.p, linkBase)}</p>;
  if ("h" in block) return <h4>{inline(block.h, linkBase)}</h4>;
  if ("note" in block) return <p className="rounded-lg bg-subtle px-3 py-2.5 text-[13px] text-ink-soft">{inline(block.note, linkBase)}</p>;
  const List = "ol" in block ? "ol" : "ul";
  const items = "ol" in block ? block.ol : block.ul;
  return (
    <List className={List === "ol" ? "list-decimal pl-5" : "list-disc pl-5"}>
      {items.map((item, i) => (
        <li key={i}>{inline(item, linkBase)}</li>
      ))}
    </List>
  );
}

export default function LegalText({ doc, linkBase = "" }: { doc: LegalDoc; linkBase?: string }) {
  return (
    <div className="space-y-6 text-sm leading-6 text-ink-soft [&_a]:font-medium [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_h4]:pt-2 [&_h4]:font-semibold [&_h4]:text-ink [&_li]:mt-1.5 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:space-y-0">
      <p className="text-ink">{doc.lead}</p>
      {doc.sections.map((s) => (
        <section key={s.id} className="space-y-3">
          <h3 className="text-heading text-ink">{s.title}</h3>
          {s.blocks.map((b, i) => (
            <BlockView key={i} block={b} linkBase={linkBase} />
          ))}
        </section>
      ))}
    </div>
  );
}
