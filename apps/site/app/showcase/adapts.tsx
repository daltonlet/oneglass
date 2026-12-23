'use client';
import { useRef, useState } from 'react';
import { Glass, GlassSlider } from 'oneglass/react';
import { Code } from './code';
import { Segmented } from './material-lab';
import { Subhead } from './section';

/** Glass that follows its backdrop: its side, its veil and its frost. Nothing here is configured. */
export function Adapts() {
  return (
    <div id="adapts">
      <Subhead title="It adapts to what's behind it">
        Regular glass turns light or dark with its backdrop, and its text turns with it. Clear glass veils and frosts
        itself just enough to stay readable. Both are the default.
      </Subhead>
      <div className="kinds">
        <Sides />
        <Readable />
        <Frost />
      </div>
    </div>
  );
}

const bands = [
  { kind: 'paper', title: 'Morning', body: 'A bright page. The bar stays light and its labels stay black.' },
  {
    kind: 'night',
    title: 'Midnight',
    body: 'A dark section slides under. The glass goes dark, and the labels turn white.',
  },
  { kind: 'sun', title: 'Golden hour', body: 'Warm color. Bright enough for dark labels.' },
  { kind: 'sea', title: 'Deep water', body: 'Saturated blue reads as dark, so the glass does too.' },
];

function Sides() {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <article className="kind">
      <div className="kind-demo scroll-frame">
        <div ref={panel} className="scroll-panel bands">
          {[...bands, ...bands].map((band, i) => (
            <section key={i} className={`band band-${band.kind}`}>
              <h4>{band.title}</h4>
              <p>{band.body}</p>
            </section>
          ))}
        </div>
        <Glass fixed className="side-bar" scroller={panel}>
          <b>Library</b>
          <span>Search</span>
          <span>You</span>
        </Glass>
        <div className="side-pills">
          <Glass fixed className="side-pill" scroller={panel}>
            <span>Back</span>
          </Glass>
          <Glass fixed className="side-pill" scroller={panel}>
            <span>Next</span>
          </Glass>
        </div>
      </div>
      <h3>
        Light or dark <span>scroll the panel</span>
      </h3>
      <p>
        It leans to your page&apos;s own scheme and waits out thin stripes, so it doesn&apos;t blink. Small glass side
        by side, like the two pills, changes together.
      </p>
      <Code>{`<Glass as="nav" className="bar">
  <a href="/library">Library</a>
</Glass>

// Keep it to the page's color-scheme instead:
<Glass scheme="auto" />`}</Code>
    </article>
  );
}

function Readable() {
  const [adapts, setAdapts] = useState('on');
  return (
    <article className="kind">
      <div className="kind-demo readable-demo">
        <div className="readable-photo" />
        <div className="readable-white" />
        <p className="readable-text">
          Small print is the hardest backdrop for clear glass: dark strokes on white, right where a label needs quiet.
          Drag the glass over this paragraph, then turn the adapting off to see what it was up against. The words behind
          the label soften, and a soft veil settles over them. Over a plain photo it does almost nothing.
        </p>
        <Glass
          className="readable-lens"
          preset="clear"
          scheme={adapts === 'on' ? undefined : 'auto'}
          drag
          tabIndex={0}
          aria-label="Movable clear glass. Use the arrow keys to move it."
        >
          <b>Now playing</b>
        </Glass>
      </div>
      <h3>
        Clear, and readable <span>drag the glass</span>
      </h3>
      <p>
        Clear glass measures how bright and how busy its backdrop is, then dims and frosts to match. Over something
        calm, it stays clear.
      </p>
      <Segmented
        label="Clear glass"
        options={[
          ['on', 'Adapts'],
          ['off', 'As is'],
        ]}
        value={adapts}
        onChange={setAdapts}
      />
      <Code>{`<Glass preset="clear" drag>Now playing</Glass>`}</Code>
    </article>
  );
}

const lines = [
  'Frost is an average, and an average is only as good as what it counts.',
  'Sample a few points and thin strokes slip between them, so small type sparkles as it scrolls.',
  'OneGlass counts every pixel, on a grid that belongs to the page rather than to the glass.',
  'Scroll this column under the bar: the blur moves with the words and nothing shimmers.',
];

function Frost() {
  const panel = useRef<HTMLDivElement>(null);
  const [blur, setBlur] = useState(8);
  return (
    <article className="kind kind-wide">
      <div className="kind-demo scroll-frame frost-demo">
        <div ref={panel} className="scroll-panel fine-print">
          <div className="fine-columns">
            {Array.from({ length: 24 }, (_, i) => (
              <p key={i}>{[...lines.slice(i % 4), ...lines.slice(0, i % 4)].join(' ')}</p>
            ))}
          </div>
        </div>
        <Glass
          fixed
          className="scroll-lens frost-lens"
          scroller={panel}
          material={{ preset: 'regular', blur, tint: 0.2 }}
        />
      </div>
      <h3>
        A blur that holds still <span>scroll, and change it</span>
      </h3>
      <p>
        Within one color level (of 255) of a true Gaussian, on average. A finished blur is kept while the page scrolls
        under the glass, and most frames reuse it.
      </p>
      <div className="bar-setting">
        <span>
          Blur <output>{+blur.toFixed(1)}</output>
        </span>
        <GlassSlider label="Blur" className="bar-slider" min={0} max={24} step={0.5} value={blur} onChange={setBlur} />
      </div>
    </article>
  );
}
