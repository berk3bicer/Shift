// Derlenmiş sitenin arama ve paylaşım bilgilerini denetler. Kullanım: npm run build && npm run check:seo
// Site haritasındaki her sayfa: tek başlık, tek açıklama, kendi adresini gösteren canonical ve og:url, dolu paylaşım kartı,
// tek h1, geçerli JSON-LD ve hedefi var olan bağlantılar. Açık olmayan modülün sayfasında kayıt çağrısı bulunmaz.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const APP = ".next/server/app";
const PILOT = process.env.NEXT_PUBLIC_PILOT_MODE !== "false";
const REDIRECTS = new Set(["/kaynaklar/kafe-rehberi", "/neden-shift"]);
const CLOSED = ["/moduller/ay-sonu", "/moduller/belge-takibi"]; // pilotta sayfası yok
const errors = [];
const fail = (page, text) => errors.push(`${page}: ${text}`);

const decode = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const htmlOf = (path) => join(APP, path === "/" ? "index.html" : `${path.slice(1)}.html`);
const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m && decode(m[1]); };
const metas = (html, key) => [...html.matchAll(/<meta\s[^>]*>/g)].map((m) => m[0]).filter((t) => attr(t, "name") === key || attr(t, "property") === key).map((t) => attr(t, "content"));

const locs = [...readFileSync(join(APP, "sitemap.xml.body"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]));
const origin = locs[0].origin;
const paths = locs.map((u) => u.pathname);
if (new Set(paths).size !== paths.length) fail("site haritası", "aynı adres iki kez yazılmış");
const pages = new Map();
for (const p of paths) {
  if (!existsSync(htmlOf(p))) fail(p, "site haritasında var, sayfası yok");
  else pages.set(p, readFileSync(htmlOf(p), "utf8"));
}

const seen = { title: new Map(), description: new Map() };
for (const [p, html] of pages) {
  const one = (what, list) => {
    if (list.length !== 1 || !list[0]?.trim()) fail(p, `${what} ${list.length} tane (1 olmalı): ${list.join(" ¦ ")}`);
    return list[0] ?? "";
  };
  const title = one("title", [...html.matchAll(/<title>([^<]*)<\/title>/g)].map((m) => decode(m[1])));
  const description = one("description", metas(html, "description"));
  for (const [k, v] of [["title", title], ["description", description]]) {
    if (seen[k].has(v)) fail(p, `${k} ${seen[k].get(v)} ile aynı`);
    seen[k].set(v, p);
  }
  const same = (what, url) => { if (!url || new URL(url).href !== new URL(p, origin).href) fail(p, `${what} başka adres: ${url}`); };
  same("canonical", one("canonical", [...html.matchAll(/<link\s[^>]*rel="canonical"[^>]*>/g)].map((m) => attr(m[0], "href"))));
  same("og:url", one("og:url", metas(html, "og:url")));
  if (one("og:title", metas(html, "og:title")) !== title) fail(p, "og:title sayfa başlığından farklı");
  if (one("og:description", metas(html, "og:description")) !== description) fail(p, "og:description açıklamadan farklı");
  for (const k of ["og:site_name", "og:locale", "og:type", "og:image", "og:image:alt", "twitter:title", "twitter:image", "twitter:image:alt"]) one(k, metas(html, k));
  if (one("twitter:card", metas(html, "twitter:card")) !== "summary_large_image") fail(p, "twitter:card büyük görsel değil");
  if (metas(html, "robots").some((r) => /noindex/.test(r))) fail(p, "site haritasında ama noindex");

  const h1 = [...html.matchAll(/<h1[\s>]/g)].length;
  if (h1 !== 1) fail(p, `${h1} tane h1`);

  const types = [];
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(json);
      types.push(d["@type"]);
      if (d["@type"] === "BreadcrumbList" && d.itemListElement.at(-1).item !== `${origin}${p}`) fail(p, "sayfa yolu başka sayfada bitiyor");
    } catch { fail(p, "JSON-LD okunamıyor"); }
  }
  const want = p === "/" ? "WebSite,Organization" : p === "/kaynaklar/ekip-rehberi" ? "Article" : /^\/(moduller|sektorler)\/./.test(p) ? "BreadcrumbList" : "";
  if (types.join() !== want) fail(p, `JSON-LD "${types.join()}", beklenen "${want}"`);

  for (const [, raw] of html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) {
    const url = new URL(decode(raw), new URL(p, origin));
    if (url.origin !== origin) continue;
    const file = join("public", decodeURIComponent(url.pathname));
    if (/\.\w+$/.test(url.pathname)) { if (!existsSync(file)) fail(p, `dosya yok: ${raw}`); continue; }
    if (REDIRECTS.has(url.pathname)) fail(p, `yönlenen adrese bağlantı: ${raw}`);
    else if (!pages.has(url.pathname)) fail(p, `kırık bağlantı: ${raw}`);
    else if (url.hash && !pages.get(url.pathname).includes(`id="${decodeURIComponent(url.hash.slice(1))}"`)) fail(p, `hedefi olmayan bağlantı: ${raw}`);
  }
}

for (const p of CLOSED) if (pages.has(p) === PILOT) fail(p, PILOT ? "pilotta kapalı olmalı" : "açık derlemede olmalı");

// Stok modülü henüz yok: her yerde planlandığı yazmalı, sayfasından kayda çağrılmamalı.
const stock = pages.get("/moduller/stok-tedarik") ?? "";
const main = /<main[\s\S]*<\/main>/.exec(stock)?.[0] ?? "";
if (!/henüz kullanıma açılmadı/.test(main.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "))) fail("/moduller/stok-tedarik", "henüz açık olmadığı yazmıyor");
if (/\/register"/.test(main)) fail("/moduller/stok-tedarik", "kayıt çağrısı var");

// Olmayan sayfa hiçbir adresi asıl adres diye göstermez.
const missing = readFileSync(join(APP, "_not-found.html"), "utf8");
if (/rel="canonical"/.test(missing) || metas(missing, "og:url").length) fail("404", "canonical ya da og:url taşıyor");
if (!metas(missing, "robots").some((r) => /noindex/.test(r))) fail("404", "noindex yok");

if (errors.length) {
  console.error(errors.join("\n") + `\n\n${errors.length} sorun.`);
  process.exit(1);
}
console.log(`${pages.size} sayfanın arama bilgileri temiz${PILOT ? " (pilot)" : ""}.`);
