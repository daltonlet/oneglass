"use client";

/**
 * Ported from reference module 2606 (77837f59d698aeb9.js).
 */
import { animate, useMotionValue, useTransform } from "framer-motion";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { cls } from "./classes";
import { HubsIcon, ReservesIcon, SpokesIcon } from "./ToggleIcons";
import { TOGGLE_LENS_BASE, TOGGLE_THEME } from "./lensPresets";
import { GlassInsetSurface } from "./shared/GlassControlSurface";
import { useLensOverrides } from "./shared/useLensOverrides";

const ITEMS = [
  {
    code: "hubs",
    name: "Hubs",
    color1: "#00aeff",
    color2: "#008aff",
    Icon: HubsIcon,
  },
  {
    code: "spokes",
    name: "Spokes",
    color1: "#bdbbff",
    color2: "#9896ff",
    Icon: SpokesIcon,
  },
  {
    code: "reserves",
    name: "Reserves",
    color1: "#39beb7",
    color2: "#00827b",
    Icon: ReservesIcon,
  },
] as const;

type ItemCode = (typeof ITEMS)[number]["code"];

const TRAVEL_SPRING = { type: "spring" as const, stiffness: 50, damping: 13 };
const CONTENT_ZOOM = 1;
const EDGE_BOOST = 1.25;
const GLASS_INSET_X = 40;
const GLASS_INSET_Y = 80;

export function GlassToggleGroup({
  selected,
  onChange,
}: {
  selected: ItemCode;
  onChange: (v: ItemCode) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<ItemCode, HTMLButtonElement>());

  const normX = useMotionValue(0.5);
  const normY = useMotionValue(0.5);
  const lensW = useMotionValue(50);
  const lensH = useMotionValue(20);
  const squish = useMotionValue(0);

  const animLensW = useTransform(
    () => lensW.get() * (1 - squish.get() * 0.3),
  );
  const animLensH = useTransform(
    () => lensH.get() * (1 + squish.get() * 4),
  );
  const zoom = useTransform(
    () => 1 + (animLensH.get() / lensH.get() - 1) * CONTENT_ZOOM,
  );

  const overrides = useLensOverrides(TOGGLE_THEME, "light");
  const lens = useMemo(
    () => ({
      ...TOGGLE_LENS_BASE,
      ...overrides,
      specularDark: false,
    }),
    [overrides],
  );

  const updateLens = useCallback(
    (opts?: { instant?: boolean }) => {
      const root = rootRef.current;
      const active = itemRefs.current.get(selected);
      if (!root || !active || active.offsetParent == null) return;

      const rootRect = root.getBoundingClientRect();
      const itemRect = active.getBoundingClientRect();

      const contentW = rootRect.width + GLASS_INSET_X * 2;
      const contentH = rootRect.height + GLASS_INSET_Y * 2;

      const x =
        (itemRect.left + itemRect.width / 2 - (rootRect.left - GLASS_INSET_X)) /
        contentW;
      const y =
        (itemRect.top + itemRect.height / 2 - (rootRect.top - GLASS_INSET_Y)) /
        contentH;
      const w = itemRect.width / 2;
      const h = itemRect.height / 2;

      if (opts?.instant) {
        normX.set(x);
        normY.set(y);
        lensW.set(w);
        lensH.set(h);
      } else {
        animate(normX, x, TRAVEL_SPRING);
        animate(normY, y, TRAVEL_SPRING);
        animate(lensW, w, TRAVEL_SPRING);
        animate(lensH, h, TRAVEL_SPRING);
      }
    },
    [selected, normX, normY, lensW, lensH],
  );

  const firstMount = useRef(true);
  useLayoutEffect(() => {
    updateLens({ instant: firstMount.current });
    firstMount.current = false;
  }, [updateLens, selected]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let instant = true;
    const ro = new ResizeObserver(() => {
      updateLens({ instant });
      instant = false;
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, [updateLens]);

  // Velocity squish (module 2606)
  useEffect(() => {
    let vel = 0;
    let acc = 0;
    let running = false;
    let raf = 0;
    let lastT = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastT) / 1000, 0.033);
      lastT = now;
      const speed = Math.abs(normX.getVelocity());
      const target = Math.min(0.3, Math.sqrt(speed) * 0.134);
      const force = -66 * (vel - target) - 4.5 * acc;
      acc += force * dt;
      vel += acc * dt;
      squish.set(vel);
      if (
        Math.abs(vel) < 5e-4 &&
        Math.abs(acc) < 0.005 &&
        speed < 0.005
      ) {
        running = false;
        squish.set(0);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const unsub = normX.on("change", () => {
      if (running) return;
      running = true;
      lastT = performance.now();
      raf = requestAnimationFrame(tick);
    });

    return () => {
      unsub();
      cancelAnimationFrame(raf);
    };
  }, [normX, squish]);

  return (
    <div ref={rootRef}>
      <GlassInsetSurface
        insetX={GLASS_INSET_X}
        insetY={GLASS_INSET_Y}
        lens={lens}
        x={normX}
        y={normY}
        lensW={animLensW}
        lensH={animLensH}
        autoBorderRadius
        zoom={zoom}
        depth={TOGGLE_LENS_BASE.depth! * EDGE_BOOST}
        refractionSource={
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
            }}
            aria-hidden
          >
            <div
              className={`${cls.toggle.toggleGroup} ${cls.toggle.toggleGroupOverlay}`}
            >
              {ITEMS.map((item) => (
                <div
                  key={item.code}
                  className={`${cls.toggle.toggleItem} ${cls.toggle.toggleItemOverlay}`}
                  style={
                    {
                      "--color-1": item.color1,
                      "--color-2": item.color2,
                    } as React.CSSProperties
                  }
                >
                  <item.Icon />
                  <span className={cls.toggle.itemLabel}>{item.name}</span>
                </div>
              ))}
            </div>
          </div>
        }
      >
        <div
          role="group"
          className={cls.toggle.toggleGroup}
          style={{ outline: "none" }}
        >
          {ITEMS.map((item) => (
            <button
              key={item.code}
              ref={(el) => {
                if (el) itemRefs.current.set(item.code, el);
                else itemRefs.current.delete(item.code);
              }}
              type="button"
              role="radio"
              aria-checked={selected === item.code}
              className={cls.toggle.toggleItem}
              data-state={selected === item.code ? "on" : "off"}
              style={
                selected === item.code
                  ? { color: "var(--fg-1)" }
                  : undefined
              }
              onClick={() => onChange(item.code)}
            >
              <item.Icon />
              <span className={cls.toggle.itemLabel}>{item.name}</span>
            </button>
          ))}
        </div>
      </GlassInsetSurface>
    </div>
  );
}
