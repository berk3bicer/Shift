// Sayfa geçişi: her gezinmede içerik 4px aşağıdan, 220ms'de yerine oturur (yalnız opacity +
// transform; kenar çubuğu ve üst bar layout'ta kaldığı için yerinde durur). Panel günde onlarca
// kez gezilir, bu yüzden kısa ve neredeyse fark edilmez tutuldu; reduced-motion'da kapalı.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-rise-in">{children}</div>;
}
