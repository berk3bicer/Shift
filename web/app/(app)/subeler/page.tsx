import type { Metadata } from "next";
import { getBranches, getStaff } from "@/lib/api-server";
import { requireOwner } from "@/lib/require-access";
import BranchesBoard from "@/components/branches/BranchesBoard";

export const metadata: Metadata = { title: "Şubeler | Shiftle" };

export default async function BranchesPage() {
  await requireOwner();
  const [branches, staff] = await Promise.all([getBranches(), getStaff()]);
  return <BranchesBoard branches={branches} staff={staff} />;
}
