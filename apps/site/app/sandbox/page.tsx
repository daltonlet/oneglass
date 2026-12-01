/**
 * Sandbox: a page to edit in your IDE. Save, and Fast Refresh updates the glass in place.
 *
 * Try:
 * - Set PRESET to another name; your editor lists them (regular, clear, field, liquid, frosted, smoked…).
 * - Change or add parameters in MATERIAL; hover a key for what it does, its default and range.
 * - Set `inspection: true` to see exactly what the glass samples.
 * - Change a `borderRadius` in the styles below: the glass takes its shape from it.
 * - Drag the round lens (`drag`), or pass `drag={{ bounds: null }}` to let it leave the stage.
 * - Replace the artwork with your own markup.
 *
 * Everything is in this file, with inline styles, so it also pastes into any React app.
 */
import type { CSSProperties } from 'react';
import type { GlassMaterial, PresetName } from 'oneglass';
import { Glass } from 'oneglass/react';

const PRESET: PresetName = 'regular';
const MATERIAL: GlassMaterial = {
  bevel: 30,
  refraction: -24,
  dispersion: 3,
  blur: 0,
  tint: 0.05,
  // inspection: true,
};

export default function Sandbox() {
  return (
    <div style={styles.page}>
      {/* position: fixed, so the glass follows the page as it scrolls beneath. */}
      <Glass
        as="header"
        style={styles.bar}
        preset={PRESET}
        material={{ ...MATERIAL, bevel: 16, refraction: -12 }}
      >
        <b>Sandbox</b>
        <code style={styles.path}>apps/site/app/sandbox/page.tsx</code>
      </Glass>

      <main style={styles.main}>
        <section style={styles.stage}>
          <h1 style={styles.title}>
            Bend
            <br />
            the light.
          </h1>
          <div style={styles.stripes} />
          <div style={styles.orb} />
          <p style={styles.caption}>Edit the material at the top of this file and save.</p>

          {/* A lens is any element; this one sits across the stripes' edge. Drag it. */}
          <Glass style={styles.lens} preset={PRESET} material={MATERIAL} drag />
        </section>

        <section style={styles.row}>
          {['Small', 'Pill', 'Button'].map((label) => (
            <Glass
              key={label}
              as="button"
              style={styles.pill}
              preset={PRESET}
              material={{ ...MATERIAL, bevel: 12, refraction: -10 }}
            >
              {label}
            </Glass>
          ))}
        </section>

        {Array.from({ length: 8 }, (_, i) => (
          <p key={i} style={styles.copy}>
            <b style={styles.number}>{String(i + 1).padStart(2, '0')}</b> Scroll this under the bar. Glass reads text,
            gradients, borders, radii and images straight from the DOM; there is nothing to register.
          </p>
        ))}
      </main>
    </div>
  );
}

const ink = '#14161c';
const styles = {
  page: {
    minHeight: '100vh',
    background: '#f4f1ea',
    color: ink,
    font: '17px/1.5 system-ui, -apple-system, sans-serif',
  },
  main: { maxWidth: 880, margin: '0 auto', padding: '96px 20px 120px' },
  bar: {
    position: 'fixed',
    zIndex: 10,
    top: 12,
    left: 12,
    right: 12,
    height: 56,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 24px',
    borderRadius: 999,
  },
  path: { font: '13px ui-monospace, monospace', color: '#3a3f4b' },
  stage: {
    position: 'relative',
    height: 520,
    borderRadius: 36,
    overflow: 'hidden',
    background: 'linear-gradient(135deg, #ff5f45, #ffb340 45%, #5b5bff)',
    color: '#fff',
  },
  title: {
    position: 'absolute',
    left: 40,
    top: 32,
    margin: 0,
    font: '800 96px/0.9 Georgia, serif',
    letterSpacing: '-0.03em',
  },
  stripes: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: '42%',
    background: `repeating-linear-gradient(90deg, ${ink} 0 10px, #ffd38a 10px 22px)`,
  },
  orb: {
    position: 'absolute',
    left: '30%',
    top: '58%',
    width: 150,
    height: 150,
    borderRadius: '50%',
    background: 'radial-gradient(circle at 35% 30%, #fff, #38b6ff 45%, #1d3fb8)',
  },
  caption: { position: 'absolute', left: 40, bottom: 28, margin: 0, maxWidth: 300 },
  lens: { position: 'absolute', left: 'calc(58% - 100px)', top: 110, width: 200, height: 200, borderRadius: '50%' },
  row: {
    display: 'flex',
    gap: 12,
    margin: '24px 0',
    padding: 28,
    borderRadius: 28,
    background: `repeating-linear-gradient(135deg, ${ink} 0 14px, #f4f1ea 14px 28px)`,
  },
  pill: {
    height: 48,
    padding: '0 24px',
    border: 0,
    borderRadius: 999,
    background: 'transparent',
    color: ink,
    font: '600 16px system-ui, sans-serif',
  },
  copy: { margin: '0 0 16px' },
  number: { fontFamily: 'ui-monospace, monospace', color: '#ff5f45', marginRight: 8 },
} satisfies Record<string, CSSProperties>;
