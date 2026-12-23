"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NotebookPen, Search, X } from "lucide-react";
import type { BranchDto, NoteSubjectDto, ShiftNoteDto } from "@/lib/types";
import { NoteCategory } from "@/lib/types";
import { formatDate, formatDayShort } from "@/lib/date";
import { NOTE_CATEGORIES, NOTE_CATEGORY, byDay } from "@/lib/notes";
import { Badge, Button, Card, CardHeader, EmptyState, IconButton, Input, PageHeader, Select } from "@/components/ui";
import NoteItem from "@/components/notes/NoteItem";
import NotesTabs from "./NotesTabs";

export type ArchiveFilters = { search?: string; category?: string; subject?: string };

// Arşiv: arama, başlık ve cihaz/ürün geçmişi. Süzgeçler adreste durur, geri tuşu çalışır.
export default function NoteArchive({
  notes,
  filters,
  limited,
  devices,
  products,
  branch,
  userId,
}: {
  notes: ShiftNoteDto[];
  filters: ArchiveFilters;
  limited: boolean; // sonuç üst sınıra dayandı
  devices: NoteSubjectDto[];
  products: NoteSubjectDto[];
  branch: BranchDto;
  userId: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [text, setText] = useState(filters.search ?? "");
  const filtered = Object.values(filters).some(Boolean);

  function go(next: ArchiveFilters) {
    const qs = new URLSearchParams({ view: "archive" });
    for (const [k, v] of Object.entries(next)) if (v) qs.set(k, v);
    start(() => router.push(`/shift-notes?${qs}`));
  }

  const history = (category: NoteCategory, rows: NoteSubjectDto[]) =>
    rows.length > 0 && (
      <Card className="overflow-hidden">
        <CardHeader divider title={NOTE_CATEGORY[category].subject!.plural} description="Defterde kaç kez geçtiği" />
        <ul className="max-h-80 divide-y divide-line overflow-y-auto">
          {rows.map((s) => {
            const active = filters.subject === s.subject && filters.category === String(category);
            return (
              <li key={s.subject}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setText("");
                    go(active ? {} : { category: String(category), subject: s.subject });
                  }}
                  className={`flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-subtle ${active ? "bg-accent-soft" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{s.subject}</span>
                    <span className="block text-xs tabular-nums text-muted">Son: {formatDayShort(s.lastDate)}</span>
                  </span>
                  {s.isOpen && <Badge tone="warning">Bekliyor</Badge>}
                  <span className="text-sm tabular-nums text-muted">{s.count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
    );

  return (
    <div aria-busy={pending}>
      <PageHeader title="Vardiya Defteri" description={`${branch.name} defterindeki bütün notlar.`} actions={<NotesTabs value="archive" />}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go({ ...filters, search: text.trim() });
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <Input
            type="search"
            aria-label="Notlarda ara"
            placeholder="Kelime, cihaz, ürün ya da kişi"
            maxLength={100}
            className="sm:max-w-80"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Select
            aria-label="Başlık"
            wrapperClassName="sm:w-44"
            value={filters.category ?? ""}
            onChange={(e) => go({ search: text.trim(), category: e.target.value })}
          >
            <option value="">Bütün başlıklar</option>
            {NOTE_CATEGORIES.map((c) => <option key={c} value={c}>{NOTE_CATEGORY[c].label}</option>)}
          </Select>
          <Button type="submit" variant="secondary" leftIcon={<Search />} loading={pending}>Ara</Button>
        </form>
      </PageHeader>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {filters.subject && (
            <div className="flex items-center gap-2 text-sm text-ink-soft">
              <span><span className="font-medium text-ink">{filters.subject}</span> geçmişi</span>
              <IconButton type="button" size="sm" label="Süzgeci kaldır" onClick={() => go({})}><X /></IconButton>
            </div>
          )}
          {notes.length === 0 ? (
            <EmptyState
              bordered
              icon={<NotebookPen />}
              title={filtered ? "Eşleşen not yok" : "Defter henüz boş"}
              description={filtered ? "Daha kısa bir kelime dene ya da başlığı değiştir." : "Yazılan notlar burada birikir."}
            />
          ) : (
            <>
              {byDay(notes).map(([day, list]) => (
                <section key={day} className="space-y-3">
                  <h2 className="text-heading text-ink">{formatDate(day)}</h2>
                  <Card className="overflow-hidden">
                    <ul className="divide-y divide-line">
                      {list.map((n) => <NoteItem key={n.id} note={n} userId={userId} markNew={false} />)}
                    </ul>
                  </Card>
                </section>
              ))}
              {limited && <p className="text-sm text-muted">En yeni {notes.length} not gösteriliyor. Daha eskisi için arama yap.</p>}
            </>
          )}
        </div>
        <div className="space-y-6">
          {history(NoteCategory.Equipment, devices)}
          {history(NoteCategory.Supply, products)}
        </div>
      </div>
    </div>
  );
}
