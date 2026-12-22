import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Geliştirme göstergesi sağ altta: sol alttaki kenar menü kullanıcı satırını örtmesin.
  devIndicators: { position: "bottom-right" },
  // Yalnız geliştirme sunucusu: aynı Wi-Fi'daki telefondan (http://192.168.x.x:3000) deneme için.
  allowedDevOrigins: ["192.168.*.*"],
};

export default nextConfig;
