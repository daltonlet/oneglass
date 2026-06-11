import type {
  DisplacementSubSlot,
  LegacyFilterSlot,
  MultiLensFilterSlot,
} from "../types";
import { clearSvgFilter } from "./svgFilterStyle";

export function releaseLegacyFilterSlot(slot: LegacyFilterSlot): void {
  slot.assignedTo &&
    (clearSvgFilter(slot.assignedTo),
    (slot.assignedTo.style.willChange = ""),
    (slot.assignedTo = null),
    (slot.assignedRect = null));
}

export function createLegacyFilterSlot(): LegacyFilterSlot {
  return {
    filterEl: null,
    lensEls: [],
    dispEls: [],
    mapMatrixEl: null,
    feImageEl: null,
    version: 0,
    assignedTo: null,
    assignedRect: null,
  };
}

export function resetDisplacementSubSlot(slot: DisplacementSubSlot): void {
  ((slot.lastHref = ""),
    (slot.lastX = ""),
    (slot.lastY = ""),
    (slot.lastW = ""),
    (slot.lastH = ""),
    (slot.lastColorMatrix = ""),
    (slot.lastMaskKey = ""),
    (slot.lastMaskColorMatrix = ""));
}

export function createDisplacementSubSlot(): DisplacementSubSlot {
  return {
    feImageEl: null,
    feColorMatrixEl: null,
    feMaskEl: null,
    feMaskColorMatrixEl: null,
    assignedLensId: null,
    lastHref: "",
    lastX: "",
    lastY: "",
    lastW: "",
    lastH: "",
    lastColorMatrix: "",
    lastMaskKey: "",
    lastMaskColorMatrix: "",
  };
}

export function createMultiLensFilterSlot(): MultiLensFilterSlot {
  return {
    filterEl: null,
    feDispEl: null,
    subSlots: Array.from(
      {
        length: 4,
      },
      createDisplacementSubSlot,
    ),
    assignedTo: null,
    version: 0,
    lastDispScale: "",
    lastFilterW: "",
    lastFilterH: "",
  };
}

export function releaseMultiLensFilterSlot(slot: MultiLensFilterSlot): void {
  for (let t of (slot.assignedTo &&
    (clearSvgFilter(slot.assignedTo),
    (slot.assignedTo.style.willChange = ""),
    (slot.assignedTo = null)),
  slot.subSlots))
    ((t.assignedLensId = null), resetDisplacementSubSlot(t));
  ((slot.lastDispScale = ""), (slot.lastFilterW = ""), (slot.lastFilterH = ""));
}
