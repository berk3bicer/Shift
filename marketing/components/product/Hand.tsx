import clsx from "clsx";
import { at } from "./parts";

export function HandIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M4 3.5 19.5 12l-6.8 1.7L9.4 20 4 3.5Z" fill="#170e08" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Sahnede işi yapan imleç: bulunduğu düğmeye gelir ve basar (`at` + 1100 ms). `carry`: kartı taşıyıp bırakır. */
export default function Hand({ at: ms, carry }: { at: number; carry?: boolean }) {
  return (
    <span aria-hidden="true" className={clsx("act-hand", carry && "is-carry")} style={at(ms)}>
      <HandIcon size={26} />
    </span>
  );
}
