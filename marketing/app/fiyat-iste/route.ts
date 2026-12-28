import { NextResponse } from "next/server";

// "Fiyat iste" formunu API'ye iletir; istek yönetim ekranına düşer (AskPriceCommand.cs).
const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:5203";
const FAILED = "İsteğin gönderilemedi. Tekrar dene ya da bize doğrudan ulaş.";

const fail = (message: string, status: number) => NextResponse.json({ message }, { status });

export async function POST(request: Request) {
  const raw = await request.text();
  let form: Record<string, unknown>;
  try {
    if (raw.length > 8000) throw new Error();
    form = JSON.parse(raw);
    if (!form || typeof form !== "object") throw new Error();
  } catch {
    return fail(FAILED, 400);
  }
  if (form.website) return new NextResponse(null, { status: 204 }); // görünmeyen alanı yalnız robotlar doldurur

  // Sınır ziyaretçi başınadır; IP'yi panel sunucusuyla aynı kuralla iletiriz (web/lib/backend.ts).
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const ip = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (ip) headers["X-Client-Ip"] = ip;
  if (process.env.BFF_SHARED_SECRET) headers["X-Bff-Secret"] = process.env.BFF_SHARED_SECRET;

  const { name, business, email, phone, people, branches, type, needs, message } = form;
  const res = await fetch(`${API_BASE_URL}/api/price-requests`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name, business, email, phone, people, branches, type, needs, message }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);

  if (res?.ok) return new NextResponse(null, { status: 204 });
  if (res?.status === 429) return fail("Çok sık denendi. 15 dakika sonra tekrar dene ya da bize doğrudan ulaş.", 429);
  if (res?.status === 400) {
    const problem = (await res.json().catch(() => null)) as { detail?: string } | null;
    return fail(problem?.detail ?? FAILED, 400);
  }
  return fail(FAILED, 502);
}
