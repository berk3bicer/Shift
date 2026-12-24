import clsx from "clsx";
import { at } from "./parts";

// Panelin dönen rakamlı saati (web RollingClock). Büyüklüğü yazı boyundan gelir. `from` verilirse
// değişen haneler sahnede sırası gelince (`delay`) o saatten bu saate döner; yoksa durağandır.
const wrap = (n: number, size: number) => ((n % size) + size) % size;

function Drum({ value, size, roll }: { value: number; size: number; roll?: boolean }) {
  return (
    <span className="drum">
      <span className={clsx("drum-reel", roll && "is-roll")}>
        {[-2, -1, 0, 1].map((k) => <span key={k}>{wrap(value + k, size)}</span>)}
      </span>
    </span>
  );
}

export default function BigClock({ time, from, delay = 0, className }: { time: string; from?: string; delay?: number; className?: string }) {
  const [a, b, , c, d] = time;
  const turned = (i: number) => from !== undefined && from[i] !== time[i];
  return (
    <span style={at(delay)} className={clsx("flex w-fit items-center font-sans font-semibold leading-none tracking-normal tabular-nums", className)}>
      <Drum value={+a} size={3} roll={turned(0)} />
      <Drum value={+b} size={10} roll={turned(1)} />
      <span className="drum-colon" />
      <Drum value={+c} size={6} roll={turned(3)} />
      <Drum value={+d} size={10} roll={turned(4)} />
    </span>
  );
}
