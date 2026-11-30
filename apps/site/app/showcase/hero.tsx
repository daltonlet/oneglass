'use client';
import { useState } from 'react';
import { Glass } from 'oneglass/react';
import { Art } from './art';
import { Segmented } from './material-lab';

type View = 'glass' | 'sees';

/**
 * The opening: what OneGlass is, how to install it, and a stage of real lenses with a switch that
 * shows what they read from the page (each lens's `inspection`).
 */
export function Hero({ onExplore }: { onExplore: () => void }) {
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState<View>('glass');
  const inspection = view === 'sees';
  return (
    <section id="overview" className="sc-hero">
      <div className="sc-hero-copy">
        <p className="sc-eyebrow">oneglass</p>
        <h1>
          Liquid glass,
          <br />
          made from your real DOM.
        </h1>
        <p className="sc-lede">
          A WebGL engine that rebuilds the page beneath each glass element and bends it through a lens: rolled rims,
          frost, color fringes and light. Fixed glass keeps pace with native scrolling, iOS momentum and rubber-banding
          included.
        </p>
        <div className="sc-hero-actions">
          <button
            type="button"
            className="install"
            onClick={() =>
              navigator.clipboard?.writeText('npm install oneglass').then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              })
            }
          >
            <code>npm install oneglass</code>
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button type="button" className="button-primary" onClick={onExplore}>
            How it works
          </button>
        </div>
        <ul className="sc-facts">
          <li>
            <b>Every browser</b> The same refraction in Safari, Chrome and Firefox. No SVG filters.
          </li>
          <li>
            <b>Any framework</b> A plain TypeScript engine, with React bindings.
          </li>
          <li>
            <b>Server-rendered</b> Plain markup first; glass after hydration.
          </li>
          <li>
            <b>Off the main thread</b> Drawn in a worker where the browser allows.
          </li>
        </ul>
      </div>

      <figure className="sc-stage-figure">
        <div className="sc-stage" data-view={view}>
          <Art kind="type" word="Glass" />
          <Glass
            className="sc-stage-lens"
            preset="clear"
            material={{ bevel: 40, refraction: -30, dispersion: 3.5, inspection }}
            drag
            tabIndex={0}
            aria-label="Movable lens. Use the arrow keys to move it."
          />
          <Glass className="sc-stage-card" preset="liquid" material={{ bevel: 22, refraction: -18, inspection }}>
            <span className="sc-stage-chip">{'<Glass />'}</span>
            <b>Every surface here is glass.</b>
            <span>Refraction, frost and light, drawn from the content behind it.</span>
          </Glass>
          <Glass className="sc-stage-pill" preset="liquid" material={{ bevel: 16, refraction: -14, inspection }}>
            <Segmented
              label="Show"
              options={[
                ['glass', 'Glass'],
                ['sees', 'What it sees'],
              ]}
              value={view}
              onChange={setView}
            />
          </Glass>
        </div>
        <figcaption aria-live="polite">
          {inspection
            ? 'Each lens now draws the page it rebuilt, without optics. It lines up with everything around it: that is your DOM, read and repainted.'
            : 'Three lenses over ordinary HTML: a heading, gradients and stripes. Drag the round one, or switch to “What it sees”.'}
        </figcaption>
      </figure>
    </section>
  );
}
