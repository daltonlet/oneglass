export { AaveGlass } from "./components/AaveGlass";
export type { AaveGlassProps } from "./components/AaveGlass";
export { FixedNavbar } from "./components/FixedNavbar";
export type { FixedNavbarProps } from "./components/FixedNavbar";
export { General } from "./components/General/index";
export {
  AAVE_GLASS_SELECTOR,
  DEFAULT_LENS_PARAMS,
  TRANSPARENT_PNG,
} from "./constants";
export type {
  ActiveLensRegistration,
  AaveGlassSelector,
  DisplacementMapParams,
  FilterStats,
  GenerationTimeStats,
  LensGeometry,
  LensParams,
  MultiLensEntry,
  MotionValueLike,
  MotionValueOrStatic,
  RefractionContextValue,
  RefractionTargetRect,
} from "./types";

import { AaveGlass } from "./components/AaveGlass";
import { FixedNavbar } from "./components/FixedNavbar";
import { General } from "./components/General/index";

export type AaveGlassNamespace = typeof AaveGlass & {
  General: typeof General;
  FixedNavbar: typeof FixedNavbar;
};

const AaveGlassWithNamespace = AaveGlass as AaveGlassNamespace;
AaveGlassWithNamespace.General = General;
AaveGlassWithNamespace.FixedNavbar = FixedNavbar;

export { AaveGlassWithNamespace as default };
