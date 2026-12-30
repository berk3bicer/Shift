import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";
import { MODULE_PAGES } from "@/lib/modules";

// Arama motorlarına sitenin sayfa listesi. Yeni sayfa eklenince buraya da ekle; modüller kendiliğinden gelir.
// lastModified yazılmaz: gerçek değişiklik tarihi tutulmuyor, her derlemede "bugün" demek yanlış bilgi olur.
const PAGES = ["", "/moduller", "/neden-shift", "/fiyatlar", "/kaynaklar/ekip-rehberi", "/kaynaklar/vardiya-cizelgesi", "/kvkk", "/kosullar", "/bildirim-rizasi", "/saklama-ve-imha", "/isletmeler-icin-aydinlatma"];

export default function sitemap(): MetadataRoute.Sitemap {
  return [...PAGES, ...MODULE_PAGES.map((m) => `/moduller/${m.slug}`)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
