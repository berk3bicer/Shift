/* eslint-disable */
// Raf: beş kavanoz. İmlecin üstündeki kavanozun seviyesi asgari çizginin altına iner. (Stok, yakında.)
import HL from "./hairline-kernel";

const { Cam, circ, disposer, facing, fit, mk, place, pointer, poly, open, prism, proj, put, register, ringAt, rrect, run, solid, spring, stepS } = HL;

export default function mount({ stage, svg, read }) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.6);
  const R = 13, H = 56, PAR = 20, GAP = 36;
  const LEVEL = [44, 33, 12, 40, 28];
  fit(C, [[-20, -18, -10], [164, 18, -10], [-20, 18, H + 18], [164, -18, H + 18]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  const slab = solid(g);
  put(slab, prism(P, front, rrect(-20, -18, 164, 18, 4, 5), rrect(-18, -16, 162, 16, 3, 5), -10, 0));

  const jars = LEVEL.map((lv, i) => {
    const x = i * GAP, grp = mk("g", {}, g);
    const at = (ring) => ring.map((q) => ({ u: q.u + x, v: q.v, nu: q.nu, nv: q.nv }));
    const body = at(circ(R, 40)), inner = at(circ(R - 1.6, 40)), lid = at(circ(R - 4, 40)), lidIn = at(circ(R - 5.6, 40));
    const glass = solid(grp);
    put(glass, prism(P, front, body, inner, 0, H));
    mk("path", { class: "nf dash", d: open(ringAt(P, run(body, front), PAR)) }, grp);
    const fill = mk("path", { class: "nf" }, grp);
    const cap = solid(grp);
    put(cap, prism(P, front, lid, lidIn, H, H + 8));
    return { body, fill, glass, level: spring(lv), rest: lv };
  });

  const centres = jars.map((_, i) => P(i * GAP, 0, H / 2)[0]);
  let act = -1;

  function mark() {
    // tek parlak işaret: seçili kavanoz, yoksa zaten asgarinin altında olan
    const lit = act >= 0 ? act : LEVEL.findIndex((l) => l < PAR);
    jars.forEach((j, i) => {
      j.glass.sil.classList.toggle("hi", i === lit);
      j.fill.classList.toggle("hi", i === lit);
    });
  }

  const B = register(stage, (dt) => {
    let moving = false;
    jars.forEach((j) => {
      if (stepS(j.level, dt)) moving = true;
      j.fill.setAttribute("d", poly(ringAt(P, j.body, j.level.x)));
    });
    return moving;
  });
  bag.add(B.unregister);

  function set(a) {
    if (a === act) return;
    act = a;
    jars.forEach((j, i) => (j.level.t = i === a ? Math.min(j.rest, 8) : j.rest));
    mark();
    read.textContent = a < 0 ? "asgari altında 1 kavanoz" : `kavanoz ${a + 1} · asgari altında`;
    B.wake();
  }

  mark();
  read.textContent = "asgari altında 1 kavanoz";
  bag.add(
    pointer(stage, {
      move: ([x]) => {
        let best = 0;
        centres.forEach((c, i) => {
          if (Math.abs(c - x) < Math.abs(centres[best] - x)) best = i;
        });
        set(best);
      },
      leave: () => set(-1),
    }),
  );
  bag.add(() => svg.replaceChildren());
  return { destroy: bag.dispose };
}
