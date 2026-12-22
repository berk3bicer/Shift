import { formatDayLong, greeting, todayIso } from "@/lib/date";
import { Overview } from "@/components/admin/Overview";

export default function AdminOverviewPage() {
  return <Overview greeting={greeting()} today={formatDayLong(todayIso())} />;
}
