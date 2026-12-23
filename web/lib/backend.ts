import "server-only";

// Panel sunucusunun .NET API'ye doğrudan çağrıları için ortak parçalar (BFF + proxy.ts).
export const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:5203";

// API giriş sınırını IP başına uygular; API bizi tek IP olarak görür. Kullanıcının IP'sini
// iletiriz, yoksa bütün işletmeler tek sınırı paylaşır. BFF_SHARED_SECRET canlıda ŞART:
// API başlığa yalnız bu sırla (geliştirmede aynı makineden) güvenir.
// x-forwarded-for'un SON değeri alınır: onu bize en yakın sunucu yazar, öncekileri istemci uydurabilir.
export function clientHeaders(incoming: Headers): Record<string, string> {
  const headers: Record<string, string> = {};
  const ip = incoming.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  if (ip) headers["X-Client-Ip"] = ip;
  if (process.env.BFF_SHARED_SECRET) headers["X-Bff-Secret"] = process.env.BFF_SHARED_SECRET;
  return headers;
}

// Girişte 429: ne kadar bekleneceğini API söyler (ağ sınırı 5, hesap sınırı 15 dakikaya kadar).
export function tooManyLogins(res: Response): string {
  const minutes = Math.ceil(Number(res.headers.get("retry-after")) / 60) || 5;
  return `Çok fazla hatalı deneme yapıldı. ${minutes} dakika sonra tekrar dene.`;
}

export interface SessionTokens {
  token: string;
  refreshToken: string;
}

// Oturumu yeniler. "invalid" = oturum gerçekten bitti (çerezler silinmeli);
// "unavailable" = API'ye ulaşılamadı (çerezler KALIR, sonra yeniden denenir).
export async function requestRefresh(refreshToken: string): Promise<SessionTokens | "invalid" | "unavailable"> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    if (res.ok) return (await res.json()) as SessionTokens;
    return res.status === 401 ? "invalid" : "unavailable";
  } catch {
    return "unavailable";
  }
}
