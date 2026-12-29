"use client";

import { useState } from "react";
import { ArrowRight, Camera, Check, RotateCcw } from "lucide-react";
import { OPERATIONS_ONLY } from "@/lib/pilot";

// Görev panosu denemesi: kartı ilerlet, tamamlanınca (pilotta fotoğrafsız) kayıtlanır. Örnek veri.
const COLS = ["Yapılacak", "Devam ediyor", "Tamamlandı"];
const START = [
  { id: 1, title: "Depo sayımını tamamla", who: "Deniz Koç", col: 0, photo: false },
  { id: 2, title: "Vitrini yenile", who: "Selin Arslan", col: 0, photo: false },
  { id: 3, title: "Cihaz temizliği", who: "Elif Şahin", col: 1, photo: false },
  { id: 4, title: "Kasa açılışı", who: "Mert Aydın", col: 2, photo: true },
];

export default function TaskFlow() {
  const [tasks, setTasks] = useState(START);
  const [said, setSaid] = useState("");
  const patch = (id: number, p: Partial<(typeof START)[number]>) => setTasks((l) => l.map((t) => (t.id === id ? { ...t, ...p } : t)));

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-3">
        {COLS.map((col, ci) => (
          <section key={col} aria-label={col} className="rounded-2xl bg-foam p-2.5">
            <h3 className="flex justify-between px-1.5 py-1 text-sm font-semibold text-espresso">
              {col}
              <span className="tabular-nums text-muted">{tasks.filter((t) => t.col === ci).length}</span>
            </h3>
            <ul className="mt-1 min-h-16 space-y-2">
              {tasks
                .filter((t) => t.col === ci)
                .map((t) => (
                  <li key={t.id} className="anim-swap rounded-xl border border-line bg-milk p-3">
                    <p className="text-sm font-semibold leading-snug text-espresso">{t.title}</p>
                    <p className="mt-0.5 text-sm text-muted">{t.who}</p>
                    {ci < 2 ? (
                      <button
                        type="button"
                        onClick={() => {
                          patch(t.id, { col: ci + 1 });
                          setSaid(`${t.title}: ${COLS[ci + 1]}${ci === 1 ? ". Atayana bildirim gider." : "."}`);
                        }}
                        className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-line-strong text-sm font-semibold text-espresso hover:bg-foam"
                      >
                        {ci === 0 ? "Başla" : "Tamamla"} <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    ) : OPERATIONS_ONLY ? (
                      <p className="mt-2.5 flex h-11 items-center gap-1.5 text-sm font-medium text-ok">
                        <Check size={15} aria-hidden="true" /> Tamamlandı, kayıtlı
                      </p>
                    ) : t.photo ? (
                      <p className="mt-2.5 flex h-11 items-center gap-1.5 text-sm font-medium text-ok">
                        <Camera size={15} aria-hidden="true" /> Kanıt fotoğrafı eklendi
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          patch(t.id, { photo: true });
                          setSaid(`${t.title}: fotoğraf eklendi.`);
                        }}
                        className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-espresso text-sm font-semibold text-milk hover:bg-espresso-2"
                      >
                        <Camera size={15} aria-hidden="true" /> Fotoğraf ekle
                      </button>
                    )}
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="flex items-center gap-1.5 text-sm text-muted">
          {said && <Check size={14} aria-hidden="true" className="text-ok" />}
          {said || "Örnek pano. Bir görevi ilerlet; hiçbir şey kaydedilmez."}
        </p>
        <button type="button" onClick={() => { setTasks(START); setSaid(""); }} className="inline-flex h-11 items-center gap-1.5 text-sm font-semibold text-espresso">
          <RotateCcw size={14} aria-hidden="true" /> Sıfırla
        </button>
      </div>
    </div>
  );
}
