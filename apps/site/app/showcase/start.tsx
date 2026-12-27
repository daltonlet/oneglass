'use client';
import { useState, type ReactNode } from 'react';
import { Glass } from 'oneglass/react';
import { Code } from './code';
import { Segmented } from './material-lab';
import { Section, Subhead } from './section';

type Stack = 'react' | 'vanilla';
const recipes: Record<Stack, { title: string; file: string; code: string }[]> = {
  react: [
    { title: 'Install', file: 'terminal', code: 'npm install oneglass' },
    {
      title: 'Make something glass',
      file: 'navbar.tsx',
      code: `import { Glass } from 'oneglass/react';

export function Navbar() {
  // Apple's regular glass by default; variant="clear", a tint,
  // or any of OneGlass's presets (preset="liquid").
  return (
    <Glass as="nav" className="navbar">
      …
    </Glass>
  );
}`,
    },
    {
      title: 'Optional: one engine, and a fallback',
      file: 'app/layout.tsx',
      code: `import { GlassProvider } from 'oneglass/react';
import 'oneglass/fallback.css'; // CSS glass until WebGL draws

<body>
  <GlassProvider>{children}</GlassProvider>
</body>`,
    },
  ],
  vanilla: [
    { title: 'Install', file: 'terminal', code: 'npm install oneglass' },
    {
      title: 'Attach a lens',
      file: 'main.ts',
      code: `import { createGlassEngine } from 'oneglass';

const engine = createGlassEngine();
const scene = engine.createScene();
scene.attachLens(document.querySelector('nav')!, {
  variant: 'regular', // or a preset: 'liquid', 'frosted'…
});`,
    },
    {
      title: 'Optional: a fallback',
      file: 'index.html',
      code: `<!-- import 'oneglass/fallback.css' in your bundle -->
<nav class="navbar" data-glass="pending">
  …
</nav>`,
    },
  ],
};

export function GetStarted() {
  const [stack, setStack] = useState<Stack>('react');
  return (
    <Section
      id="start"
      eyebrow="Get started"
      title="Glass in three steps."
      lede="Use the React components, or the engine directly on any page: Vue, Svelte, Astro or plain HTML."
    >
      <Segmented
        label="Stack"
        options={[
          ['react', 'React'],
          ['vanilla', 'Any framework'],
        ]}
        value={stack}
        onChange={setStack}
      />
      <ol className="steps">
        {recipes[stack].map((step, i) => (
          <li key={step.title} className="step">
            <span className="step-number">{i + 1}</span>
            <h3>{step.title}</h3>
            <Code file={step.file}>{step.code}</Code>
          </li>
        ))}
      </ol>

      <Subhead title="What the glass can see">
        The engine repaints the page from the DOM, so it sees most of what CSS draws, but not all of it. Each tile below
        has a magnifying lens over its right side (drag it around): what is missing in the lens is missing from the
        glass.
      </Subhead>
      <Visibility />
    </Section>
  );
}

const seen: { label: string; ok: boolean; note: string; content: ReactNode }[] = [
  {
    label: 'Text',
    ok: true,
    note: 'At the browser’s own positions.',
    content: <span className="see-text">Glass</span>,
  },
  {
    label: 'Gradients',
    ok: true,
    note: 'Linear, radial and repeating.',
    content: <span className="see-gradient" />,
  },
  {
    label: 'Borders and corners',
    ok: true,
    note: 'Per-corner and elliptical radii.',
    content: <span className="see-border" />,
  },
  {
    label: 'Patterns',
    ok: true,
    note: 'Sized, positioned and repeated gradient layers.',
    content: <span className="see-pattern" />,
  },
  {
    label: '::before and ::after',
    ok: true,
    note: 'Absolutely positioned ones: underlines, overlays, badges.',
    content: <span className="see-pseudo">Glass</span>,
  },
  {
    label: 'Box shadows',
    ok: true,
    note: 'Outer and inset, blurred and spread.',
    content: <span className="see-shadow" />,
  },
  { label: 'Conic gradients', ok: true, note: 'And repeating ones.', content: <span className="see-conic" /> },
  {
    label: 'Transforms',
    ok: true,
    note: '2D: rotate, scale, skew, nested. Not 3D.',
    content: <span className="see-transform">Tilt</span>,
  },
  {
    label: 'Background images',
    ok: true,
    note: 'Same-origin or CORS; sized and repeated.',
    content: <span className="see-image" />,
  },
  {
    label: 'Filters',
    ok: true,
    note: 'Blur, drop shadow and the color filters.',
    content: <span className="see-filter" />,
  },
  {
    label: 'Inline SVG',
    ok: true,
    note: 'Paths, shapes, gradients, clips and masks: icon sets work.',
    content: (
      <svg
        className="see-svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"
          fill="#ffd33c"
          stroke="#e0a800"
        />
        <circle cx="12" cy="12" r="2.2" />
      </svg>
    ),
  },
  {
    label: 'Gradient text',
    ok: true,
    note: 'background-clip: text.',
    content: <span className="see-gradient-text">Glass</span>,
  },
  {
    label: 'Animations',
    ok: true,
    note: 'Transitions and CSS animations, followed frame by frame.',
    content: <span className="see-spin" />,
  },
  {
    label: 'Other glass',
    ok: false,
    note: 'Lenses don’t refract each other yet.',
    content: (
      <Glass as="span" className="see-glass" preset="frosted">
        Glass
      </Glass>
    ),
  },
];

function Visibility() {
  return (
    <ul className="see-grid">
      {seen.map((item) => (
        <li key={item.label} className="see">
          <span className="see-stage">
            {item.content}
            <Glass
              as="span"
              className="see-lens"
              preset="clear"
              // No veil or saturation: this lens shows what the glass sees, true to color.
              material={{ magnify: 1.15, bevel: 14, refraction: -8, dispersion: 0, tint: 0, saturation: 1, rimLine: 0 }}
              drag
            />
          </span>
          <span className={item.ok ? 'see-label see-yes' : 'see-label see-no'}>
            <span aria-hidden="true">{item.ok ? '✓' : '✕'}</span> {item.label}
            <span className="visually-hidden">{item.ok ? ': drawn' : ': not drawn'}</span>
          </span>
          <span className="see-note">{item.note}</span>
        </li>
      ))}
    </ul>
  );
}
