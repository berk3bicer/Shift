// Dolap: üç raflı soğutucu; imleç sağa gittikçe kapağı açılır, yükseklik rafı seçer. (Hijyen, planlanıyor.)
import HL from "./hairline-kernel";

const { Cam, clamp, disposer, facing, fit, mk, open, pointer, poly, prism, proj, put, rad, register, rrect, seg, solid, spring, stepS } = HL;

export default function mount({ stage, svg, read }) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.55);
  const W = 70, D = 40, H = 116, SHELF = [22, 52, 82];
  fit(C, [[0, 0, 0], [W, 0, 0], [0, D, 0], [0, 0, H], [W, 0, H], [W + 10, D + W, 0]], 200, 166);
  const P = proj(C), front = facing(C);
  const g = mk("g", {}, svg);

  const box = solid(g);
  put(box, prism(P, front, rrect(0, 0, W, D, 6, 6), rrect(1.6, 1.6, W - 1.6, D - 1.6, 4.4, 6), 0, H));
  // ön ağız ve raflar (ön yüz: y = D)
  const face = (u, z) => P(u, D, z);
  mk("path", { class: "nf", d: poly([face(7, 8), face(W - 7, 8), face(W - 7, H - 8), face(7, H - 8)]) }, g);
  const shelves = SHELF.map((z) => {
    const grp = mk("g", {}, g);
    const line = mk("path", { class: "nf", d: open([face(7, z), face(W - 7, z)]) }, grp);
    const items = [16, 34, 52].map((u) =>
      mk("path", { class: "nf lo", d: poly([face(u - 6, z), face(u + 6, z), face(u + 6, z + 16), face(u - 6, z + 16)]) }, grp),
    );
    return { line, items };
  });

  const door = mk("path", { class: "sil" }, g);
  const handle = mk("path", { class: "nf" }, g);
  const swing = spring(28);
  let shelf = -1;

  function draw() {
    const t = rad(swing.x);
    const at = (u, z) => P(u * Math.cos(t), D + u * Math.sin(t), z); // menteşe sol ön köşede
    door.setAttribute("d", poly([at(0, 0), at(W, 0), at(W, H), at(0, H)]));
    handle.setAttribute("d", seg(at(W - 9, H * 0.45), at(W - 9, H * 0.68)));
  }

  function mark() {
    const lit = shelf < 0 ? 1 : shelf;
    shelves.forEach((s, i) => {
      s.line.classList.toggle("hi", i === lit);
      s.items.forEach((el) => el.classList.toggle("lo", i !== lit));
    });
  }

  const B = register(stage, (dt) => {
    const moving = stepS(swing, dt);
    draw();
    return moving;
  });
  bag.add(B.unregister);
  draw();
  mark();
  read.textContent = "kapak aralık";

  // raf seçimi kapalı düzlemdeki sabit yüksekliklerle
  const rows = SHELF.map((z) => face(W / 2, z + 8)[1]);
  bag.add(
    pointer(stage, {
      move: ([x, y]) => {
        let best = 0;
        rows.forEach((r, i) => {
          if (Math.abs(r - y) < Math.abs(rows[best] - y)) best = i;
        });
        shelf = best;
        swing.t = clamp(40 + ((x - 120) / 200) * 85, 40, 112);
        mark();
        read.textContent = `raf ${3 - best}`;
        B.wake();
      },
      leave: () => {
        shelf = -1;
        swing.t = 28;
        mark();
        read.textContent = "kapak aralık";
        B.wake();
      },
    }),
  );
  bag.add(() => svg.replaceChildren());
  return { destroy: bag.dispose };
}
