import type { Metadata } from "next";
import { MessageList } from "@/components/admin/MessageList";

export const metadata: Metadata = { title: "Mesajlar | Shiftle yönetim" };

export default function Page() {
  return <MessageList />;
}
