import { redirect } from "next/navigation";
import { ApiError, getMe } from "@/lib/api-server";
import { Permission } from "@/lib/permissions";
import { can, isOwner, type Access } from "@/lib/roles";

// Ana ekran simgesinin kısayolları (app/manifest.ts). Manifest herkese aynı gider;
// hangi ekranın açılacağına burada role bakılarak karar verilir.
const TARGETS: Record<string, (me: Access) => string> = {
  "giris-cikis": (me) => (isOwner(me.roles) ? "/timeclock" : "/today/clock"),
  vardiyalar: (me) => (can(me, Permission.Schedule) ? "/schedule" : "/today/shifts"),
};

export async function GET(_req: Request, ctx: { params: Promise<{ yer: string }> }) {
  const { yer } = await ctx.params;
  let target = "/";
  try {
    target = TARGETS[yer]?.(await getMe()) ?? "/";
  } catch (e) {
    target = e instanceof ApiError && e.status === 401 ? "/login?oturum=bitti" : "/";
  }
  redirect(target);
}
