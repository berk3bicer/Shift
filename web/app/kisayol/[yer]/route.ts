import { redirect } from "next/navigation";
import { ApiError, getMe } from "@/lib/api-server";
import { canOpenPanel, isOwner } from "@/lib/roles";

// Ana ekran simgesinin kısayolları (app/manifest.ts). Manifest herkese aynı gider;
// hangi ekranın açılacağına burada role bakılarak karar verilir.
const TARGETS: Record<string, (roles: string[]) => string> = {
  "giris-cikis": (roles) => (isOwner(roles) ? "/timeclock" : "/today/clock"),
  vardiyalar: (roles) => (canOpenPanel(roles) ? "/schedule" : "/today/shifts"),
};

export async function GET(_req: Request, ctx: { params: Promise<{ yer: string }> }) {
  const { yer } = await ctx.params;
  let target = "/";
  try {
    const { roles } = await getMe();
    target = TARGETS[yer]?.(roles) ?? "/";
  } catch (e) {
    target = e instanceof ApiError && e.status === 401 ? "/login?oturum=bitti" : "/";
  }
  redirect(target);
}
