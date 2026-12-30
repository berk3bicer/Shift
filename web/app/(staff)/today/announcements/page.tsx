import { Megaphone } from "lucide-react";
import { getMyAnnouncements } from "@/lib/api-server";
import { formatInstant } from "@/lib/date";
import MarkAnnouncementsRead from "@/components/announcements/MarkAnnouncementsRead";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Duyurular | Shiftle" };

// Personel duyuruları: GET /api/announcements/mine (şubeme/rolüme ya da herkese yönelik, en yeni üstte).
export default async function StaffAnnouncementsPage() {
  const announcements = await getMyAnnouncements();

  return (
    <div className="panel:max-w-3xl">
      <PageHeader title="Duyurular" description="Yöneticilerinin sana ve ekibine yazdıkları. Okuduğunu yöneticin görür." />
      <MarkAnnouncementsRead ids={announcements.filter((a) => a.unread).map((a) => a.id)} />
      {announcements.length === 0 ? (
        <EmptyState
          bordered
          icon={<Megaphone />}
          title="Henüz duyuru yok"
          description="Yeni bir duyuru yayınlandığında bildirim alırsın."
        />
      ) : (
        <ul className="space-y-3">
          {announcements.map((a) => (
            <li key={a.id}>
              <Card className="p-4">
                <h2 className="text-[15px] font-semibold text-ink">{a.title}</h2>
                <p className="mt-0.5 text-xs text-muted">
                  {a.createdByUserName ?? "Yönetim"}, <span className="tabular-nums">{formatInstant(a.createdAt)}</span>
                  {a.updatedAt && ", düzenlendi"}
                </p>
                <p className="mt-3 whitespace-pre-wrap text-sm text-ink-soft">{a.body}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
