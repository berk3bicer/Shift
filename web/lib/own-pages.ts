import type { NextRequest } from "next/server";

// Kayıt değiştiren uçları yalnız kendi sayfalarımız çağırabilir: başka bir site, oturumu açık
// kişinin tarayıcısına bizim adımıza istek attıramaz. Çerezler zaten SameSite=Lax, bu ikinci kat.
export function ownPagesOnly<C>(handler: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C): Promise<Response> =>
    isForeign(req.headers)
      ? Response.json({ title: "Bu istek başka bir siteden geldi, işlem yapılmadı." }, { status: 403 })
      : handler(req, ctx);
}

export function isForeign(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site) return site !== "same-origin";
  // Eski tarayıcı ya da http ile açılan yerel ağ adresi: kaynağı Origin söyler. Hiçbiri yoksa istek tarayıcıdan değildir.
  const origin = headers.get("origin");
  if (!origin) return false;
  return !URL.canParse(origin) || new URL(origin).host !== headers.get("host");
}
