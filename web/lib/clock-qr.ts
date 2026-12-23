// Şubedeki ekranda dönen giriş-çıkış kodunun içeriği: panelin /qr adresi + şube + imzalı kod.
// Telefonun kendi kamerası adresi açar (QrScan), uygulamanın içindeki okuyucu yalnız bu iki değeri alır.

export interface ClockQrCode {
  branchId: string;
  token: string;
}

export const clockQrUrl = (origin: string, { branchId, token }: ClockQrCode) =>
  `${origin}/qr?${new URLSearchParams({ b: branchId, t: token })}`;

// Bizim kodumuz değilse null. Okunan adrese hiçbir zaman gidilmez; kodun geçerliliğine sunucu bakar.
export function parseClockQr(text: string): ClockQrCode | null {
  const query = /^https?:\/\/[^/?#]+\/qr\?(.+)$/.exec(text)?.[1];
  const params = new URLSearchParams(query);
  const branchId = params.get("b");
  const token = params.get("t");
  return branchId && token ? { branchId, token } : null;
}
