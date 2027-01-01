import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";
import { MODULE_PAGES } from "@/lib/modules";
import { SECTORS } from "@/lib/sectors";

// Arama motorlarına sitenin sayfa listesi. Yeni sayfa eklenince buraya da ekle; modüller ve sektörler kendiliğinden gelir.
// lastModified yazılmaz: gerçek değişiklik tarihi tutulmuyor, her derlemede "bugün" demek yanlış bilgi olur.
const PAGES = ["", "/moduller", "/sektorler", "/neden-shiftle", "/fiyatlar", "/kaynaklar/ekip-rehberi", "/kaynaklar/vardiya-cizelgesi", "/kvkk", "/kosullar", "/bildirim-rizasi", "/saklama-ve-imha", "/isletmeler-icin-aydinlatma"];

export default function sitemap(): MetadataRoute.Sitemap {
  return [...PAGES, ...MODULE_PAGES.map((m) => `/moduller/${m.slug}`), ...SECTORS.map((s) => `/sektorler/${s.slug}`)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
