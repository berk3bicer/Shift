import "server-only";
import { redirect } from "next/navigation";
import { getMe } from "./api-server";
import { can, isOwner } from "./roles";
import type { MeResponse } from "./types";

// Sayfanın işi rolünde kapalıysa (adresi elle yazan) ana sayfaya döner.
export async function requireAccess(any: number): Promise<MeResponse> {
  const me = await getMe();
  if (!can(me, any)) redirect("/dashboard");
  return me;
}

// Yalnız işletme sahibinin açabildiği sayfalar.
export async function requireOwner(): Promise<MeResponse> {
  const me = await getMe();
  if (!isOwner(me.roles)) redirect("/dashboard");
  return me;
}
