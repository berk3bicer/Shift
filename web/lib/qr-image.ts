import QRCode from "qrcode";

// Giriş-çıkış kodunun çizimi. Vektör: dükkân ekranında ne kadar büyürse büyüsün kenarı keskin kalır.
// Köşe işaretleri bilerek kare: yuvarlatılmış hâli yandan okutulunca belirgin biçimde geç tanınıyor (denendi).
const INK = "#2e1e16"; // --color-espresso; görsel kendi başına durduğu için değişken kullanılamaz

/** Kenar boşluğu yok: kodu gösteren yer çevresinde en az dört nokta boşluk bırakır. */
export function qrImage(text: string): string {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
  let dots = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let run = 0;
      while (x + run < size && data[y * size + x + run]) run++;
      if (run) dots += `M${x} ${y}h${run}v1h${-run}z`;
      x += run;
    }
  }
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="820" viewBox="0 0 ${size} ${size}"><path fill="${INK}" shape-rendering="crispEdges" d="${dots}"/></svg>`,
  )}`;
}
