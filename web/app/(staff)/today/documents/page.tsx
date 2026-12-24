import { FileCheck } from "lucide-react";
import { getMyDocuments } from "@/lib/api-server";
import { stateText } from "@/lib/documents";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Belgelerim | Shiftle" };

export default async function StaffDocumentsPage() {
  const documents = await getMyDocuments();
  return (
    <div>
      <PageHeader keepDescription title="Belgelerim" description="İşletmenin senden istediği belgeler. Teslim ettiğinde işletme sahibi işaretler, dosya yüklenmez." />
      {documents.length === 0 ? (
        <EmptyState bordered icon={<FileCheck />} title="Senden istenen belge yok" />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {documents.map((d) => {
              const s = stateText(d);
              return (
                <li key={d.typeId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-5 py-3.5">
                  <span className="text-[15px] font-medium text-ink">{d.name}</span>
                  <Badge tone={s.tone}>{s.text}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
