/**
 * Glass that sits together adapts together: the pills of one header, or the buttons of a toolbar,
 * would otherwise take different sides over the same photo. Each lens still measures its own
 * backdrop; those that belong together share one luminance, weighted by area, and one side. Moerat's
 * Liquid Glass does this for surfaces grouped by hand; here the layout says what belongs together.
 */
export interface Neighbor {
  readonly host: HTMLElement;
  /** What a fixed lens stays put over; unset for glass that moves with its content. */
  readonly fixedOver?: object;
  readonly size: { width: number; height: number };
  /** The luminance behind it, once measured and while it follows its backdrop. */
  readonly luminance: number | undefined;
  /** Whether it shows its dark side, unless a tint of its own decides that. */
  readonly side: boolean | undefined;
  /** Take the side for a luminance, given the side its neighbors show. */
  settle(luminance: number, now: boolean | undefined): void;
}

/** Bars and buttons adapt together, up to this short side. A card or a sheet decides for itself. */
const SMALL = 88;
/** The widest gap, in CSS px, between glass that belongs together. */
const GAP = 16;

const small = ({ size }: Neighbor) => size.width > 0 && Math.min(size.width, size.height) <= SMALL;

function near(a: DOMRect, b: DOMRect, fixed: boolean) {
  const across = Math.max(a.left, b.left) - Math.min(a.right, b.right),
    down = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
  // Fixed glass in one row, however far apart: a header's pills at either end.
  if (fixed && -down >= Math.min(a.height, b.height) / 2) return true;
  return across <= GAP && down <= GAP;
}

const all = new Set<Neighbor>();

/** The measured glass that belongs with `one`, itself included, and each one's area. */
function around(one: Neighbor) {
  const found = new Map([[one, one.size.width * one.size.height]]);
  if (!small(one)) return found;
  const others = [...all].filter(
    (other) =>
      other !== one &&
      other.luminance !== undefined &&
      other.fixedOver === one.fixedOver &&
      (one.fixedOver || other.host.parentElement === one.host.parentElement) &&
      small(other),
  );
  // Glass on its own, the usual case, reads no layout.
  if (!others.length) return found;
  const boxes = new Map([one, ...others].map((each) => [each, each.host.getBoundingClientRect()]));
  for (const each of found.keys())
    for (const other of others)
      if (!found.has(other) && near(boxes.get(each)!, boxes.get(other)!, !!one.fixedOver))
        found.set(other, other.size.width * other.size.height);
  return found;
}

export const neighbors = {
  add: (one: Neighbor) => void all.add(one),
  delete: (one: Neighbor) => void all.delete(one),
  /** `one` has a new reading: it and the glass around it settle on a side. */
  settle(one: Neighbor) {
    const group = around(one);
    let sum = 0,
      area = 0,
      now: boolean | undefined;
    for (const [each, size] of group) {
      sum += each.luminance! * size;
      area += size;
      now ??= each.side;
    }
    const luminance = area ? sum / area : one.luminance!;
    for (const each of group.keys()) each.settle(luminance, now);
  },
};
