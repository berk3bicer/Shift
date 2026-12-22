import { NextResponse, type NextRequest } from "next/server";
import { API_BASE_URL } from "@/lib/backend";
import { getAdminToken } from "@/lib/admin-session";

// Yönetim ekranının işlemleri → API /api/admin/*. İşletme vekilinden (/api/proxy) ayrı: çerezleri de ayrı.
async function forward(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const token = await getAdminToken();
  if (!token) return NextResponse.json({ title: "Oturum yok." }, { status: 401 });

  const { path } = await ctx.params;
  const res = await fetch(`${API_BASE_URL}/api/admin/${path.map(encodeURIComponent).join("/")}`, {
    method: req.method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: req.method === "POST" ? await req.text() : undefined,
    cache: "no-store",
  });
  const body = await res.text();
  return new NextResponse(body || null, {
    status: res.status,
    headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
  });
}

export const GET = forward;
export const POST = forward;
