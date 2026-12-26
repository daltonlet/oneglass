/**
 * The bottom corners of iPhones' screens, by the screen's size in CSS px: how round both are, or the
 * left and the right one. From the device profiles in Xcode, which `tests/native/corners.py` compares
 * them with. No browser tells a page, and the user agent only says "iPhone", but the size does.
 *
 * Two sizes were used twice, and get what lies between: 375 × 812 (39 on the X, XS and 11 Pro, 44 on the
 * minis) and 414 × 896 (39 on the Max ones, 41.5 on the XR and 11). Neither is a pixel off by it.
 *
 * Phones with square screens count as 28: iOS gives its own sheet corners of 20 there, 8 from the edge.
 */
const SCREENS: Record<string, number | [number, number]> = {
  '320x568': 28, // SE (1st)
  '375x667': 28, // 6s to 8, SE (2nd, 3rd)
  '414x736': 28, // 6s Plus to 8 Plus
  '375x812': 41.5, // X, XS, 11 Pro, 12 mini, 13 mini
  '414x896': 40, // XR, XS Max, 11, 11 Pro Max
  '390x844': 47.33, // 12 to 14, 12 Pro, 13 Pro, 16e, 17e
  '428x926': 53.33, // 12 Pro Max, 13 Pro Max, 14 Plus
  '393x852': 55, // 14 Pro, 15, 15 Pro, 16
  '430x932': 55, // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  '402x874': 62, // 16 Pro, 17, 17 Pro, 18 Pro
  '420x912': 62, // Air
  '440x956': 62, // 16 Pro Max, 17 Pro Max, 18 Pro Max
  '466x678': [8, 59], // Duo, closed: the hinge is on the left. (Open, it still gives this size.)
};
/** iOS's sheet is never less round than this, however square the screen's corner. */
const LEAST = 8;

/**
 * The radii of the screen's bottom corners, left and right, when the page reaches into them: held
 * upright, in an app on the home screen or a native app's full-screen web view. In Safari itself the
 * toolbar lies between, and the page has corners of its own to go by.
 */
function screenCorners(): [number, number] | undefined {
  // (Only on iOS is it there at all. The viewport goes to the bottom of the screen in a home screen app
  // whether or not it goes to the top, and the safe area says so only with `viewport-fit=cover`.)
  const { standalone } = navigator as { standalone?: boolean };
  if (standalone === undefined || document.documentElement.clientWidth !== screen.width) return;
  if (!standalone && innerHeight !== screen.height) return;
  const found = SCREENS[`${screen.width}x${screen.height}`];
  return typeof found === 'number' ? [found, found] : found;
}

/**
 * How round the bottom corners of something should be, left and right, to run alongside the screen's:
 * as much less as it lies in from the edges, as iOS draws its own sheets. `undefined` for a corner that
 * isn't in one of the screen's. The insets are from the left, the right and the bottom of the viewport.
 */
export function concentric(left: number, right: number, bottom: number) {
  const corners = screenCorners();
  return [left, right].map((side, i) => {
    const inset = Math.max(side, bottom);
    return corners && inset <= corners[i] ? Math.max(LEAST, corners[i] - inset) : undefined;
  });
}
