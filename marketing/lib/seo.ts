import type { Metadata } from "next";
import { SITE_URL } from "./config";
import { LEGAL } from "./legal";

// Her sayfanın arama ve paylaşım bilgisi buradan çıkar. Next, alt sayfanın `openGraph` nesnesini üsttekiyle
// birleştirmez, yerine koyar; o yüzden alanların hepsi her seferinde birlikte yazılır.
const OG_IMAGE = { url: "/opengraph-image.png", width: 1200, height: 630, alt: "Shiftle logosu ve “Vardiyalı ekipler için” yazısı" };

/** `path`: "/" ya da "/moduller/vardiya" gibi, sonunda eğik çizgi olmadan. */
export function pageMeta({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, siteName: "Shiftle", locale: "tr_TR", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}

const abs = (path: string) => new URL(path, SITE_URL).href;

/** Google'ın arama sonucunda göstereceği site adı; yalnız ana sayfada durur. */
export const SITE_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": abs("/#website"),
  url: abs("/"),
  name: "Shiftle",
  inLanguage: "tr",
};

/** Markanın kim olduğu; yalnız ana sayfada durur. Telefon yazılmaz: sitede görünen iletişim e-postadır. */
export const ORG_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": abs("/#organization"),
  url: abs("/"),
  name: "Shiftle",
  description: "Vardiyayla çalışan işletmeler için Türkçe vardiya planlama ve ekip yönetimi programı.",
  logo: abs("/apple-icon.png"),
  ...(LEGAL.email && { email: LEGAL.email }),
};

/** Yazı sayfası. `modified` sayfada yazan son kontrol tarihiyle birlikte elle güncellenir. */
export function articleLd({ headline, path, modified }: { headline: string; path: string; modified: string }) {
  const org = { "@type": "Organization", "@id": ORG_LD["@id"], name: "Shiftle", url: abs("/") };
  return { "@context": "https://schema.org", "@type": "Article", headline, mainEntityOfPage: abs(path), inLanguage: "tr", dateModified: modified, author: org, publisher: org };
}

export type Crumb = { name: string; path: string };

/** Sayfada görünen yolun aynısı; görünmeyen bir yol için kullanılmaz. */
export function breadcrumbLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.path) })),
  };
}
