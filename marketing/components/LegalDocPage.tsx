import { Fragment, type ReactNode } from "react";
import LegalPage, { type LegalSection } from "@/components/LegalPage";
import { LEGAL, type Block, type LegalDoc } from "@/lib/legal-content";

// lib/legal-content.ts'teki metin verisini sayfa olarak çizer. İçerik orada, sunum burada.
const INLINE = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\{\{\w+\}\})/g;

function inline(text: string): ReactNode {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("{{")) {
      const key = part.slice(2, -2) as keyof typeof LEGAL;
      return <strong key={i}>{LEGAL[key] || `[${key}]`}</strong>;
    }
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (m) return <a key={i} href={m[2]}>{m[1]}</a>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function blockView(b: Block, i: number): ReactNode {
  if ("p" in b) return <p key={i}>{inline(b.p)}</p>;
  if ("h" in b) return <h3 key={i}>{inline(b.h)}</h3>;
  if ("note" in b) return <p key={i} className="border-l-2 border-crema bg-foam py-3 pl-4 pr-4 text-base">{inline(b.note)}</p>;
  if ("ol" in b) return <ol key={i} className="list-decimal pl-5">{b.ol.map((t, j) => <li key={j}>{inline(t)}</li>)}</ol>;
  return <ul key={i}>{b.ul.map((t, j) => <li key={j}>{inline(t)}</li>)}</ul>;
}

export default function LegalDocPage({ doc }: { doc: LegalDoc }) {
  const sections: LegalSection[] = doc.sections.map((s) => ({ id: s.id, title: s.title, body: <>{s.blocks.map(blockView)}</> }));
  return <LegalPage title={doc.title} lead={doc.lead} sections={sections} />;
}
