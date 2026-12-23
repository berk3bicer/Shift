import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { INITIAL, TODAY } from "../planner";
import { GhostBtn, PageHead, PrimaryBtn, at } from "./parts";
import WeekGrid, { blockOf } from "./WeekGrid";

/** Haftalık çizelge ekranı (web ScheduleBoard). Kutular sahne görününce soldan sağa yerine oturur. */
export default function ScheduleScreen() {
  return (
    <div>
      <PageHead title="Çizelge">
        <GhostBtn className="hidden sm:inline-flex"><ChevronLeft className="size-3" /> 7–13 Ara <ChevronRight className="size-3" /></GhostBtn>
        <GhostBtn><Printer className="size-3" /></GhostBtn>
        <PrimaryBtn>Haftayı yayınla</PrimaryBtn>
      </PageHead>
      <WeekGrid
        shifts={INITIAL}
        day={TODAY}
        renderShift={(s, where) => (
          <span className="act block" style={at(150 + (where === "cell" ? s.day * 90 : s.id * 12))}>{blockOf(s, where)}</span>
        )}
      />
    </div>
  );
}
