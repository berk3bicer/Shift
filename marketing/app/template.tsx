// Sayfa geçişi: her rota değişiminde kısa bir yükselme (CSS; reduced-motion'da globals kapatır).
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="anim-page">{children}</div>;
}
