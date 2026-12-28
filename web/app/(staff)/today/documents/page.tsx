import { FileCheck } from "lucide-react";
import { getMyDocuments } from "@/lib/api-server";
import StaffDocuments from "@/components/documents/StaffDocuments";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Belgelerim | Shiftle" };

export default async function StaffDocumentsPage() {
  const documents = await getMyDocuments();
  return (
    <div className="panel:max-w-3xl">
      <PageHeader keepDescription title="Belgelerim" description="Gönderdiğin dosyayı işletmenin yetkilileri görür. Kabul edilince belge tamam sayılır." />
      {documents.length === 0 ? (
        <EmptyState bordered icon={<FileCheck />} title="Senden istenen belge yok" />
      ) : (
        <StaffDocuments documents={documents} />
      )}
    </div>
  );
}
