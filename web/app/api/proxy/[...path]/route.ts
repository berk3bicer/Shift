import { NextResponse, type NextRequest } from "next/server";
import { API_BASE_URL, clientHeaders } from "@/lib/backend";
import { ownPagesOnly } from "@/lib/own-pages";
import { getFreshToken } from "@/lib/session";

// Genel yetkilendirilmiş BFF proxy: client (same-origin) buraya çağırır, biz cookie'deki
// token'ı Bearer olarak EKLEYİP .NET'e iletiriz. Token YALNIZ sunucuda kullanılır —
// response'a/cookie'ye HİÇ sızdırılmaz; client'a sadece backend gövdesi + status döner.
async function forward(req: NextRequest) {
  // Yalnız API uçları; adres tarayıcının yazdığı hâliyle iletilir (çözülmüş parçadan "/" ya da "?" türetilemez).
  const path = req.nextUrl.pathname.slice("/api/proxy".length);
  if (!path.startsWith("/api/")) return NextResponse.json({ title: "Bulunamadı." }, { status: 404 });

  const token = await getFreshToken();
  if (!token) {
    return NextResponse.json({ title: "Oturum yok." }, { status: 401 });
  }

  const url = `${API_BASE_URL}${path}${req.nextUrl.search}`;

  // Gövde arrayBuffer ile iletilir (JSON da binary de — foto upload bozulmasın; text()
  // binary'i korur etmez).
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const reqBody = hasBody ? await req.arrayBuffer() : undefined;

  const upstream = await fetch(url, {
    method: req.method,
    headers: {
      ...clientHeaders(req.headers),
      Authorization: `Bearer ${token}`, // sunucu tarafı; client görmez
      "Content-Type": req.headers.get("content-type") ?? "application/json",
    },
    body: reqBody && reqBody.byteLength > 0 ? reqBody : undefined,
    cache: "no-store",
  }).catch(() => null);
  if (!upstream) return NextResponse.json({ title: "Sunucuya ulaşılamadı. Biraz sonra tekrar dene." }, { status: 502 });

  // Yanıt da arrayBuffer ile yansıtılır (indirilen görsel/PDF binary bozulmasın).
  // Set-Cookie/token ASLA kopyalanmaz. 204/304/boş → body NULL (Response ctor patlamasın).
  const resBuf = await upstream.arrayBuffer();
  const headers: Record<string, string> = { "content-type": upstream.headers.get("content-type") ?? "application/json" };
  // Dosya yanıtlarının koruma başlıkları (belgeler: önbelleğe alınmaz, adıyla iner, içinde betik çalışmaz).
  for (const name of ["cache-control", "content-disposition", "content-security-policy"]) {
    const value = upstream.headers.get(name);
    if (value) headers[name] = value;
  }
  return new NextResponse(resBuf.byteLength === 0 ? null : resBuf, { status: upstream.status, headers });
}

export const GET = forward;
export const POST = ownPagesOnly(forward);
export const PUT = ownPagesOnly(forward);
export const PATCH = ownPagesOnly(forward);
export const DELETE = ownPagesOnly(forward);
