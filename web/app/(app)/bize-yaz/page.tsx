import type { Metadata } from "next";
import { requireOwner } from "@/lib/require-manager";
import { PageHeader } from "@/components/ui";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";

export const metadata: Metadata = {
  title: "Bize yaz | Shiftle",
};

export default async function FeedbackPage() {
  const me = await requireOwner();
  return (
    <>
      <PageHeader title="Bize yaz" description="Takıldığın yeri, eksik bulduğun şeyi ya da sorunu yaz." />
      <FeedbackForm email={me.email} />
    </>
  );
}
