// Ay sonu örnek verisi (Aralık 2026): Bordro, cetvel ve hesap pusulası aynı rakamları gösterir.
// Saat ücreti ₺200, fazla mesai ₺300, gece farkı saatte ₺40.
export const PAY = [
  { n: "Elif Şahin", reg: 172, ot: 12, night: 16, plus: 1500, minus: 3000 },
  { n: "Mert Aydın", reg: 168, ot: 4, night: 0, plus: 0, minus: 2000 },
  { n: "Deniz Koç", reg: 176, ot: 9, night: 0, plus: 0, minus: 0 },
  { n: "Selin Arslan", reg: 160, ot: 0, night: 0, plus: 0, minus: 0 },
  { n: "Emre Doğan", reg: 164, ot: 2, night: 0, plus: 0, minus: 0 },
  { n: "Hakan Yıldız", reg: 152, ot: 0, night: 0, plus: 0, minus: 0 },
  { n: "Zeynep Ateş", reg: 147, ot: 0, night: 0, plus: 0, minus: 0 },
  { n: "Ece Demirtaş", reg: 142, ot: 0, night: 0, plus: 0, minus: 0 },
];
export type PayRow = (typeof PAY)[number];

export const tl = (n: number) => `₺${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;
export const gross = (r: PayRow) => r.reg * 200 + r.ot * 300 + r.night * 40;
export const payable = (r: PayRow) => gross(r) + r.plus - r.minus;
