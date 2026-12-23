import type { Metadata } from "next";
import { getRoles, getStaff } from "@/lib/api-server";
import { requireOwner } from "@/lib/require-access";
import RolesBoard from "@/components/roles/RolesBoard";

export const metadata: Metadata = { title: "Roller | Shiftle" };

export default async function RolesPage() {
  await requireOwner();
  const [roles, staff] = await Promise.all([getRoles(), getStaff()]);
  return <RolesBoard roles={roles} staff={staff} />;
}
