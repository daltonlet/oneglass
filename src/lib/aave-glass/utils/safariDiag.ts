import type { MutableRefObject, RefObject } from "react";
import type {
  LegacyFilterSlot,
  MultiLensEntry,
  MultiLensFilterSlot,
  SafariDiagRect,
} from "../types";

export function showSafariDiagOverlay(
  rect: SafariDiagRect,
  color: string,
  label: string,
  duration = 8000,
): void {
  if (typeof document === "undefined") return;
  let l = document.createElement("div");
  l.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;border:2px solid ${color};pointer-events:none;z-index:2147483646;box-sizing:border-box;`;
  let i = document.createElement("span");
  ((i.textContent = label),
    (i.style.cssText = `position:absolute;left:0;top:-14px;background:${color};color:#fff;font:10px monospace;padding:1px 4px;white-space:nowrap;`),
    l.appendChild(i),
    (l.dataset.safariDiag = "1"),
    document.body.appendChild(l),
    setTimeout(() => l.remove(), duration));
}

export interface SafariDiagnosticsRefs {
  containerRef: RefObject<HTMLElement | null>;
  multiLensActive: boolean;
  lensesRef: MutableRefObject<MultiLensEntry[] | undefined>;
  legacyPoolRef: MutableRefObject<LegacyFilterSlot[]>;
  mlPoolRef: MutableRefObject<MultiLensFilterSlot[]>;
}

export function installSafariDiagnostics({
  containerRef: em,
  multiLensActive: er,
  lensesRef: tT,
  legacyPoolRef: ty,
  mlPoolRef: tb,
}: SafariDiagnosticsRefs): () => void {
  let e = window;
  e.__diagDropdown = (id) => {
    let t = document.querySelector(`[data-glass-dropdown="${id}"]`),
      n = t?.parentElement ?? null,
      l = tT.current?.find((entry) => entry.id === id),
      i = em.current,
      s = i?.getBoundingClientRect();
    if (l && s) {
      r("dropdown", {
        id,
        contentRect: t?.getBoundingClientRect() ?? null,
        parentRect: n?.getBoundingClientRect() ?? null,
        contentComputedWidth: t && getComputedStyle(t).width,
        parentComputedWidth: n && getComputedStyle(n).width,
        containerRect: s,
        lens: {
          lensW: l.lensW,
          lensH: l.lensH,
          x: l.x.get(),
          y: l.y.get(),
          regionScale: l.regionScale.get(),
          displScale: l.displScale.get(),
        },
      });
      t && showSafariDiagOverlay(t.getBoundingClientRect(), "blue", "content (motion.div)");
      n &&
        showSafariDiagOverlay(
          n.getBoundingClientRect(),
          "red",
          "parent (DropdownMenu.Content)",
        );
      let lensX = l.x.get() * s.width,
        lensY = l.y.get() * s.height;
      showSafariDiagOverlay(
        {
          left: s.left + lensX - l.lensW,
          top: s.top + lensY - l.lensH,
          width: 2 * l.lensW,
          height: 2 * l.lensH,
        },
        "lime",
        "registered lens rect",
      );
    }
  };
  let t = /url\(\s*["']?#([^"')\s]+)["']?\s*\)/,
    r = (name: string, data: unknown) => {
      let serialized = JSON.stringify(
        data,
        (_key, value) =>
          value instanceof DOMRect
            ? {
                x: value.x,
                y: value.y,
                width: value.width,
                height: value.height,
                top: value.top,
                left: value.left,
              }
            : typeof value === "number"
              ? Math.round(100 * value) / 100
              : value,
        2,
      );
      (console.log(`[SAFARI-DIAG ${name}]
${serialized}
[END-DIAG ${name}]`),
        navigator.clipboard?.writeText &&
          navigator.clipboard.writeText(serialized).catch(() => {}));
    },
    n = (filterEl: Element | null) => {
      if (!filterEl) return null;
      let attrs = (el: Element, names: string[]) =>
        Object.fromEntries(names.map((name) => [name, el.getAttribute(name)]));
      return {
        region: attrs(filterEl, ["x", "y", "width", "height"]),
        feImages: Array.from(filterEl.querySelectorAll("feImage")).map(
          (el) => ({
            ...attrs(el, ["x", "y", "width", "height", "result"]),
            href:
              el.getAttribute("href") ||
              el.getAttributeNS("http://www.w3.org/1999/xlink", "href"),
          }),
        ),
        feColorMatrices: Array.from(
          filterEl.querySelectorAll("feColorMatrix"),
        ).map((el) => attrs(el, ["in", "values", "result"])),
        feFloods: Array.from(filterEl.querySelectorAll("feFlood")).map((el) =>
          attrs(el, ["x", "y", "width", "height", "result"]),
        ),
        feDisplacementMaps: Array.from(
          filterEl.querySelectorAll("feDisplacementMap"),
        ).map((el) =>
          attrs(el, [
            "in",
            "in2",
            "scale",
            "xChannelSelector",
            "yChannelSelector",
            "result",
          ]),
        ),
        feMerges: Array.from(filterEl.querySelectorAll("feMerge")).map(
          (el) => ({
            result: el.getAttribute("result"),
            nodes: Array.from(el.querySelectorAll("feMergeNode")).map(
              (node) => node.getAttribute("in"),
            ),
          }),
        ),
      };
    };
  return (
    (e.__diagFilterState = (selector) => {
      let l = document.querySelector(selector) as HTMLElement | null,
        i = l?.style.filter ?? "",
        s = i.match(t),
        a = s ? s[1] : null,
        o = a ? document.getElementById(a) : null;
      (r("filter-state", {
        selector,
        elFound: !!l,
        targetRect: l?.getBoundingClientRect() ?? null,
        targetStyleFilter: i,
        filterId: a,
        filterElExists: !!o,
        filterContents: n(o),
      }),
        l && showSafariDiagOverlay(l.getBoundingClientRect(), "orange", `target: ${selector}`));
    }),
    (e.__diagPool = () => {
      r("pools", {
        legacy: ty.current.map((slot, index) => ({
          slot: index,
          filterId: slot.filterEl?.id ?? null,
          filterScales: slot.dispEls.map(
            (el) => el?.getAttribute("scale") ?? null,
          ),
          assignedTo: slot.assignedTo?.dataset
            ? JSON.stringify(slot.assignedTo.dataset)
            : null,
          assignedRect: slot.assignedTo?.getBoundingClientRect() ?? null,
        })),
        ml: tb.current.map((slot, index) => ({
          slot: index,
          filterId: slot.filterEl?.id ?? null,
          activeSubSlots: slot.subSlots.filter((sub) => sub.assignedLensId)
            .length,
          assignedRect: slot.assignedTo?.getBoundingClientRect() ?? null,
          subs: slot.subSlots.map((sub) => ({
            lensId: sub.assignedLensId,
            lastHref: sub.lastHref ? sub.lastHref.slice(0, 40) : null,
            lastX: sub.lastX,
            lastY: sub.lastY,
            lastW: sub.lastW,
            lastH: sub.lastH,
          })),
        })),
        multiLensActive: er,
      });
    }),
    (e.__diagLayerInfo = (selector) => {
      let el = document.querySelector(selector);
      if (!el)
        return void console.log(
          "[SAFARI-DIAG] layer: element not found",
          selector,
        );
      let style = getComputedStyle(el);
      (r("layer", {
        selector,
        rect: el.getBoundingClientRect(),
        filter: style.filter,
        backdropFilter:
          style.backdropFilter ||
          (style as CSSStyleDeclaration & { webkitBackdropFilter?: string })
            .webkitBackdropFilter,
        transform: style.transform,
        willChange: style.willChange,
        isolation: style.isolation,
        position: style.position,
        zIndex: style.zIndex,
        display: style.display,
        padding: style.padding,
        margin: style.margin,
      }),
        showSafariDiagOverlay(el.getBoundingClientRect(), "magenta", selector));
    }),
    (e.__diagClear = () => {
      document
        .querySelectorAll("[data-safari-diag]")
        .forEach((el) => el.remove());
    }),
    (e.__diagAllFilters = () => {
      let entries = Array.from(
        document.querySelectorAll<HTMLElement>("[style*='filter']"),
      )
        .filter(
          (el) => el.style.filter && el.style.filter.includes("url("),
        )
        .map((el) => {
          let filter = el.style.filter,
            match = filter.match(t),
            filterId = match ? match[1] : null,
            filterEl = filterId ? document.getElementById(filterId) : null;
          return {
            tag: el.tagName.toLowerCase(),
            rect: el.getBoundingClientRect(),
            filter,
            filterId,
            filterElExists: !!filterEl,
            filterContents: n(filterEl),
            firstTextInside:
              el.textContent?.trim().slice(0, 60) || "(empty)",
          };
        });
      (r("all-filters", entries),
        entries.forEach((entry, index) => {
          showSafariDiagOverlay(
            entry.rect,
            ["orange", "cyan", "yellow", "pink", "lime"][index % 5],
            `filter-target #${index}: ${entry.firstTextInside.slice(0, 24)}`,
          );
        }));
    }),
    (e.__diagFiltersInDom = () => {
      let filters = Array.from(document.querySelectorAll("filter")),
        ids = filters.map((filter) => filter.id);
      console.log(
        "[SAFARI-DIAG] filters-in-dom",
        "count:",
        filters.length,
        "ids:",
        ids,
      );
    }),
    (e.__diagInvert = (selector: string, absoluteUrl = false) => {
      const NS = "http://www.w3.org/2000/svg";
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) return void console.log("[SAFARI-DIAG] invert: element not found", selector);
      let svg = document.getElementById("diag-invert-svg") as SVGSVGElement | null;
      if (!svg) {
        svg = document.createElementNS(NS, "svg") as unknown as SVGSVGElement;
        svg.id = "diag-invert-svg";
        svg.setAttribute("aria-hidden", "true");
        svg.style.cssText = "position:fixed;width:0;height:0;pointer-events:none";
        const filter = document.createElementNS(NS, "filter");
        filter.id = "diag-invert";
        const fe = document.createElementNS(NS, "feColorMatrix");
        fe.setAttribute("type", "matrix");
        fe.setAttribute("values", "-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  0 0 0 1 0");
        filter.appendChild(fe);
        svg.appendChild(filter);
        document.body.appendChild(svg);
      }
      const url = absoluteUrl
        ? `url("${window.location.href.split("#")[0]}#diag-invert")`
        : 'url("#diag-invert")';
      target.style.filter = url;
      target.style.setProperty("-webkit-filter", url);
      console.log(
        "[SAFARI-DIAG] invert filter applied to", selector,
        "| url:", url,
        "| IS THE PAGE CONTENT COLOR-INVERTED? If yes -> SVG filters DO work on this element. If no -> Safari cannot apply ANY svg filter to this element.",
      );
    }),
    (e.__diagDisplace = (selector: string) => {
      const NS = "http://www.w3.org/2000/svg";
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) return void console.log("[SAFARI-DIAG] displace: element not found", selector);
      // build a small horizontal-gradient displacement map via canvas
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext("2d")!;
      const grad = ctx.createLinearGradient(0, 0, 64, 0);
      grad.addColorStop(0, "rgb(0,128,128)");
      grad.addColorStop(1, "rgb(255,128,128)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      const dataUrl = c.toDataURL("image/png");
      let svg = document.getElementById("diag-displace-svg") as SVGSVGElement | null;
      if (svg) svg.remove();
      svg = document.createElementNS(NS, "svg") as unknown as SVGSVGElement;
      svg.id = "diag-displace-svg";
      svg.setAttribute("aria-hidden", "true");
      svg.style.cssText = "position:fixed;width:0;height:0;pointer-events:none";
      const rect = target.getBoundingClientRect();
      const filter = document.createElementNS(NS, "filter");
      filter.id = "diag-displace";
      filter.setAttribute("filterUnits", "userSpaceOnUse");
      filter.setAttribute("primitiveUnits", "userSpaceOnUse");
      filter.setAttribute("x", "0");
      filter.setAttribute("y", "0");
      filter.setAttribute("width", String(rect.width));
      filter.setAttribute("height", String(rect.height));
      const feImg = document.createElementNS(NS, "feImage");
      feImg.setAttribute("href", dataUrl);
      feImg.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", dataUrl);
      feImg.setAttribute("x", "0");
      feImg.setAttribute("y", "0");
      feImg.setAttribute("width", String(rect.width));
      feImg.setAttribute("height", String(Math.min(300, rect.height)));
      feImg.setAttribute("preserveAspectRatio", "none");
      feImg.setAttribute("result", "map");
      const feDisp = document.createElementNS(NS, "feDisplacementMap");
      feDisp.setAttribute("in", "SourceGraphic");
      feDisp.setAttribute("in2", "map");
      feDisp.setAttribute("scale", "80");
      feDisp.setAttribute("xChannelSelector", "R");
      feDisp.setAttribute("yChannelSelector", "G");
      filter.appendChild(feImg);
      filter.appendChild(feDisp);
      svg.appendChild(filter);
      document.body.appendChild(svg);
      const url = 'url("#diag-displace")';
      target.style.filter = url;
      target.style.setProperty("-webkit-filter", url);
      console.log(
        "[SAFARI-DIAG] displacement test filter applied to", selector,
        "| IS THE TOP ~300px OF CONTENT VISIBLY SMEARED/SHIFTED HORIZONTALLY? If yes -> feImage+feDisplacementMap works on this element. If no (or content unchanged/disappeared) -> this primitive combination is broken in this browser for HTML elements.",
      );
    }),
    (e.__diagClearTest = (selector: string) => {
      const target = document.querySelector<HTMLElement>(selector);
      if (!target) return;
      target.style.filter = "";
      target.style.removeProperty("-webkit-filter");
      document.getElementById("diag-invert-svg")?.remove();
      document.getElementById("diag-displace-svg")?.remove();
      console.log("[SAFARI-DIAG] test filters cleared from", selector);
    }),
    console.log(
      "[SAFARI-DIAG] helpers installed:",
      "__diagDropdown(id), __diagFilterState(selector), __diagAllFilters(), __diagFiltersInDom(), __diagPool(), __diagLayerInfo(selector), __diagClear(), __diagInvert(selector, absoluteUrl?), __diagDisplace(selector), __diagClearTest(selector)",
    ),
    () => {
      (delete e.__diagDropdown,
        delete e.__diagFilterState,
        delete e.__diagPool,
        delete e.__diagLayerInfo,
        delete e.__diagClear,
        delete e.__diagAllFilters,
        delete e.__diagFiltersInDom,
        delete e.__diagInvert,
        delete e.__diagDisplace,
        delete e.__diagClearTest);
    }
  );
}
