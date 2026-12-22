import "server-only";
import { redirect } from "next/navigation";
import { getMe } from "./api-server";
import { isManager, isOwner } from "./roles";
import type { MeResponse } from "./types";

// Yalnız sahip/yöneticinin açabildiği sayfalar: kıdemli adresi elle yazarsa ana sayfaya döner.
export async function requireManager(): Promise<MeResponse> {
  const me = await getMe();
  if (!isManager(me.roles)) redirect("/dashboard");
  return me;
}

// Yalnız işletme sahibinin açabildiği sayfalar.
export async function requireOwner(): Promise<MeResponse> {
  const me = await getMe();
  if (!isOwner(me.roles)) redirect("/dashboard");
  return me;
}
