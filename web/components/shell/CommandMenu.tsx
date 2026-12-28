"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input, Modal, ModalBody } from "@/components/ui";
import { cn } from "@/lib/cn";
import type { Access } from "@/lib/roles";
import { footerNavFor, navFor, type StaffExtras } from "./nav";

// Hızlı geçiş: Cmd/Ctrl+K ya da kenar menüdeki düğme. Yaz, ok tuşlarıyla seç, Enter.
const norm = (s: string) => s.toLocaleLowerCase("tr-TR");

export function CommandMenu({ me, staff }: { me: Access; staff?: StaffExtras }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const found = [...navFor(me, staff).flatMap((g) => g.items), ...footerNavFor(me, staff)].filter((i) => norm(i.label).includes(norm(query.trim())));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setIndex(0);
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setQuery("");
          setIndex(0);
          setOpen(true);
        }}
        aria-label="Sayfaya git"
        title="Sayfaya git"
        className="mt-2 flex h-9 w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 text-sm text-muted transition-colors hover:border-line-strong hover:text-ink touch:h-10 rail:justify-center rail:px-0"
      >
        <Search aria-hidden="true" className="size-4 shrink-0" />
        <span className="rail:hidden">Sayfaya git</span>
        <kbd className="ml-auto rail:hidden touch:hidden rounded-md border border-line px-1.5 font-sans text-xs">⌘K</kbd>
      </button>
      {open && (
        <Modal title="Sayfaya git" onClose={() => setOpen(false)}>
          <ModalBody>
            <Input
              data-autofocus
              aria-label="Sayfa ara"
              role="combobox"
              aria-expanded="true"
              aria-controls="command-list"
              aria-activedescendant={found[index] ? `command-${index}` : undefined}
              placeholder={staff ? "Örneğin: izin" : "Örneğin: puantaj"}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIndex((i) => Math.min(i + 1, found.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && found[index]) {
                  e.preventDefault();
                  go(found[index].href);
                }
              }}
            />
            {found.length === 0 ? (
              <p className="px-2.5 py-2 text-sm text-muted">Eşleşen sayfa yok.</p>
            ) : (
              <ul id="command-list" role="listbox" aria-label="Sayfalar" className="space-y-0.5">
                {found.map((item, i) => (
                  <li key={item.href} role="presentation">
                    <button
                      type="button"
                      role="option"
                      id={`command-${i}`}
                      tabIndex={-1}
                      aria-selected={i === index}
                      onClick={() => go(item.href)}
                      onMouseEnter={() => setIndex(i)}
                      className={cn("flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-ink", i === index && "bg-subtle")}
                    >
                      <item.icon aria-hidden="true" className="size-4 text-muted" />
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </ModalBody>
        </Modal>
      )}
    </>
  );
}
