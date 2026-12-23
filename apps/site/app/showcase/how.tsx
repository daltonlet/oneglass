'use client';
import { useRef, useState } from 'react';
import { Glass } from 'oneglass/react';
import { Adapts } from './adapts';
import { Art } from './art';
import { Code } from './code';
import { Section, Subhead } from './section';

const steps = [
  {
    title: 'Read',
    body: 'It walks the elements under each lens: text at the positions the browser measured, backgrounds, gradients, borders, corner radii and images.',
  },
  {
    title: 'Paint',
    body: 'It paints them into texture tiles, lazily, as each tile is first needed. A DOM change repaints only what it touched.',
  },
  {
    title: 'Refract',
    body: 'A WebGL 2 shader bends the tiles through the lens: rim, frost, tone, color fringe and light. In a worker where the browser allows.',
  },
];

export function HowItWorks() {
  return (
    <Section
      id="how"
      eyebrow="How it works"
      title="Glass that reads the page."
      lede="No screenshots and no duplicated markup. Your content stays in the DOM, interactive and accessible; the engine rebuilds what sits under each lens and refracts it on the GPU."
    >
      <ol className="pipeline">
        {steps.map((step, i) => (
          <li key={step.title}>
            <span className="pipeline-number">{i + 1}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </li>
        ))}
      </ol>

      <Subhead title="Two kinds of glass">
        The engine picks one for each element. You don&apos;t configure anything to get either.
      </Subhead>
      <div className="kinds">
        <Fixed />
        <Flowing />
      </div>

      <Adapts />
    </Section>
  );
}

function Fixed() {
  const panel = useRef<HTMLDivElement>(null);
  const hues = [8, 28, 45, 145, 190, 212, 250, 280, 320];
  return (
    <article className="kind">
      <div className="kind-demo scroll-frame">
        <div ref={panel} className="scroll-panel">
          {Array.from({ length: 24 }, (_, i) => (
            <div key={i} className="scroll-row" style={{ ['--hue' as string]: hues[i % hues.length] }}>
              <b>{String(i + 1).padStart(2, '0')}</b>
              <span>Row {i + 1}</span>
            </div>
          ))}
        </div>
        <Glass
          fixed
          className="scroll-lens"
          scroller={panel}
          preset="clear"
          material={{ bevel: 20, refraction: -16, dispersion: 2 }}
        />
      </div>
      <h3>
        Fixed <span>stays put while content scrolls beneath</span>
      </h3>
      <p>
        Navbars, tab bars, toolbars: any <code>position: fixed</code> element. It redraws on every display frame from a
        scroll position sampled twice a frame, so it keeps up with momentum and rubber-banding. Scroll the panel, or
        this page: the bars above and below are fixed glass.
      </p>
      <Code>{`<Glass as="nav" preset="liquid" className="bar" />
// .bar { position: fixed; top: 12px; … }

// Over a scroll panel rather than the page:
<Glass fixed scroller={panelRef} className="lens" />`}</Code>
    </article>
  );
}

function Flowing() {
  const [hover, setHover] = useState(false);
  const [held, setHeld] = useState(false);
  const deep = hover || held;
  return (
    <article className="kind">
      <div className="kind-demo flowing-demo">
        <Art kind="aurora" />
        <div className="flowing-word" aria-hidden="true">
          Drag
        </div>
        <Glass
          className="flowing-card"
          preset="clear"
          material={{ bevel: 34, refraction: deep ? -40 : -18, magnify: deep ? 1.12 : 1, dispersion: deep ? 4 : 2 }}
          drag={{ onHold: setHeld }}
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          onFocus={() => setHover(true)}
          onBlur={() => setHover(false)}
          tabIndex={0}
          aria-label="Movable glass card. Use the arrow keys to move it."
        >
          <b>{held ? 'Deeper.' : 'Drag me'}</b>
        </Glass>
      </div>
      <h3>
        Flowing <span>moves with the page, or your finger</span>
      </h3>
      <p>
        Cards, buttons, control thumbs: everything else. It redraws only when it, or what&apos;s under it, changes, and
        only while on screen. While it moves, it&apos;s drawn in the same frame that moved it, so the glass never trails
        the element. Material props apply in place, and the glass springs between them, so state can drive them.
      </p>
      <Code>{`const [held, setHeld] = useState(false);

<Glass
  preset="clear"
  drag={{ onHold: setHeld }}
  material={{ refraction: held ? -40 : -18 }}
/>`}</Code>
    </article>
  );
}
