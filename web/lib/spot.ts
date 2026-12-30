// Aramadan gidilen yeri gösterir: sayfa açılınca ekrandaki adıyla bulur, görünür yere kaydırır ve
// kısa süre çerçeveler (.spot). Hiçbir düğmeye basmaz; yalnız aranan iş üç nokta menüsündeyse o menüyü açar.
export type Spot = { href: string; at?: string; menu?: string };

const CANDIDATES = "button, a, h2, h3, label, legend, select, p, section[aria-label]";
const WAIT_MS = 8000;
const SHOW_MS = 2600;
let run = 0;

const visible = (el: Element) => el.getClientRects().length > 0 && !el.closest("[inert]");
const nameOf = (el: Element) => (el.getAttribute("aria-label") ?? el.textContent ?? "").trim();

function find(root: Element, name: string): HTMLElement | undefined {
  const all = Array.from(root.querySelectorAll<HTMLElement>(CANDIDATES)).filter(visible);
  // Sayı taşıyan düğmeler: "Haftayı yayınla (5 taslak)", "Bekleyen2".
  return all.find((el) => nameOf(el) === name) ?? all.find((el) => !el.matches("p") && nameOf(el).startsWith(name));
}

function show(el: HTMLElement) {
  const section = el.matches("h2") ? el.closest<HTMLElement>("[data-section]") : null;
  const box = section?.querySelector<HTMLElement>("[data-section-body] > *") ?? el.closest<HTMLElement>("h2, p")?.closest<HTMLElement>("[data-card]") ?? (el.matches("label, h3") ? el.parentElement! : el);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Uzun kart ortalanırsa başlığı ekranın üstünde kalır; başlığın kendisi ortaya gelir.
  (section ?? (box.offsetHeight > innerHeight / 2 ? el : box)).scrollIntoView({ block: section ? "start" : "center", behavior: still ? "auto" : "smooth" });
  // Klavye ve ekran okuyucu da oraya geçer.
  if (!el.matches("button, a, select")) el.tabIndex = -1;
  el.focus({ preventScroll: true });
  box.classList.add("spot");
  setTimeout(() => box.classList.remove("spot"), SHOW_MS);
}

export function showSpot({ href, at, menu }: Spot) {
  const id = ++run;
  document.querySelectorAll(".spot").forEach((el) => el.classList.remove("spot"));
  if (!at) return;
  // Beklerken başka bir işe başlayanın odağı elinden alınmaz.
  const stop = () => { if (id === run) run++; };
  // Seçimi yapan Enter ya da dokunuşun kendisi sayılmasın diye dinleme bir sonraki turda başlar.
  setTimeout(() => {
    addEventListener("pointerdown", stop, { once: true });
    addEventListener("keydown", stop, { once: true });
  });
  const until = Date.now() + WAIT_MS;
  let opened = false;
  const tick = () => {
    if (id !== run || Date.now() > until) return;
    const main = location.pathname === href ? document.querySelector("main") : null;
    const el = main && find(main, at);
    if (el) return show(el);
    const trigger = main && menu && !opened ? Array.from(main.querySelectorAll<HTMLElement>("[aria-haspopup=menu]")).find((b) => visible(b) && nameOf(b) === menu) : null;
    if (trigger) {
      opened = true;
      trigger.click();
    }
    setTimeout(tick, 80);
  };
  setTimeout(tick, 80);
}
