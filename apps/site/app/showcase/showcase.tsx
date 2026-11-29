'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { presetNames, presets, type PresetName } from 'oneglass';
import {
  Glass,
  GlassMenu,
  GlassSlider,
  GlassSwitch,
  GlassTabBar,
  useGlassEngine,
  useGlassSource,
} from 'oneglass/react';
import { Art } from './art';
import { Code } from './code';
import { MaterialLab } from './material-lab';
import { useTheme, type Theme, type ThemeChoice } from './theme';

const sections = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'presets', label: 'Presets', icon: 'layers' },
  { id: 'lab', label: 'Lab', icon: 'search' },
  { id: 'controls', label: 'Controls', icon: 'M7 7.5h10a4.5 4.5 0 0 1 0 9H7a4.5 4.5 0 0 1 0-9z' },
  { id: 'scrolling', label: 'Scroll', icon: 'M12 3.5l5 5H7zM12 20.5l-5-5h10zM9.5 10.5h5v3h-5z' },
  { id: 'live', label: 'Live', icon: 'M8 5.5v13l10.5-6.5z' },
];

/** Glass for the page's own chrome (bars, toolbars, menus): milky light or dark, by theme. */
const chromeFor = (theme: Theme): PresetName => (theme === 'dark' ? 'liquidDark' : 'liquid');

export function Showcase() {
  const { theme, choice, choose, attribute } = useTheme();
  const chrome = chromeFor(theme);
  const [section, setSection] = useState(0);
  const [labPreset, setLabPreset] = useState<PresetName>('clear');
  const jumping = useRef(0);

  // The tab bar follows the section in view; a tap scrolls to its section.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (performance.now() < jumping.current) return;
        for (const entry of entries)
          if (entry.isIntersecting) setSection(sections.findIndex((s) => s.id === entry.target.id));
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    for (const s of sections) observer.observe(document.getElementById(s.id)!);
    return () => observer.disconnect();
  }, []);
  const go = (index: number) => {
    setSection(index);
    jumping.current = performance.now() + 900;
    document.getElementById(sections[index].id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="sc" data-theme={attribute}>
      <Glass as="header" className="sc-nav" preset={chrome} material={{ radius: 999 }}>
        <Link href="/" className="sc-brand">
          <span className="sc-logo" aria-hidden="true" />
          OneGlass
        </Link>
        <nav className="sc-links" aria-label="Sections">
          {sections.slice(1, 5).map((s, i) => (
            <a key={s.id} href={`#${s.id}`} onClick={(e) => (e.preventDefault(), go(i + 1))}>
              {s.label}
            </a>
          ))}
        </nav>
        <ThemeToggle choice={choice} onChange={choose} />
        <Link href="/sandbox" className="sc-cta">
          Sandbox
        </Link>
      </Glass>

      <main>
        <Hero chrome={chrome} onExplore={() => go(1)} />
        <Section
          id="presets"
          eyebrow="Presets"
          title="Eleven materials to start from."
          lede="Pass one as preset, then override any parameter. Each tile is a lens over the same artwork; open one in the lab to tune it."
        >
          <PresetGallery onOpen={(name) => (setLabPreset(name), go(2))} />
          <Code>{`<Glass as="nav" preset="frosted" material={{ radius: 999, tint: 0.3 }}>
  …
</Glass>`}</Code>
        </Section>
        <Section
          id="lab"
          eyebrow="Material lab"
          title="Every parameter, live."
          lede="Sliders are generated from the exported parameters table. The code below the panel is the JSX for what you see."
        >
          <MaterialLab preset={labPreset} onPreset={setLabPreset} chrome={chrome} />
        </Section>
        <Section
          id="controls"
          eyebrow="Controls"
          title="Switch, slider and menu."
          lede="Sized after iOS 26: thumbs lift into magnifying lenses while held, and the menu grows from its button. Import oneglass/controls.css once."
        >
          <Controls chrome={chrome} />
        </Section>
        <Section
          id="scrolling"
          eyebrow="Scrolling"
          title="Glass that keeps up."
          lede="Fixed glass, like the bars on this page, follows native scrolling every frame. A lens can follow a scroll panel too: pass its ref as scroller."
        >
          <Scrolling />
        </Section>
        <Section
          id="live"
          eyebrow="Live sources"
          title="Canvas and video, too."
          lede="Register a canvas or video with useGlassSource. Video frames are followed on their own; for a canvas, call the function it returns after drawing."
        >
          <Live />
        </Section>
        <GetStarted />
        <footer className="sc-footer">
          <EngineStats />
          <p>
            <Link href="/">All demos</Link>
            <Link href="/sandbox">Sandbox</Link>
            <a href="https://github.com/daltonlet/dalton-liquid-glass/tree/main/packages/oneglass#readme">Docs</a>
          </p>
        </footer>
      </main>

      <GlassTabBar
        // Items, colours and materials are read when the bar mounts: rebuild it for the theme.
        key={theme}
        className="sc-tabs"
        label="Showcase sections"
        items={sections.map(({ label, icon }) => ({ label, icon }))}
        material={{ ...presets[chrome].material, radius: 999 }}
        ink={theme === 'dark' ? '#f5f5f7' : '#1d1d1f'}
        selectedInk={theme === 'dark' ? '#2997ff' : '#0071e3'}
        selected={section}
        onChange={go}
      />
    </div>
  );
}

function Section({
  id,
  eyebrow,
  title,
  lede,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="sc-section">
      <header className="sc-heading">
        <p className="sc-eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        <p className="sc-lede">{lede}</p>
      </header>
      {children}
    </section>
  );
}

const icons: Record<ThemeChoice, ReactNode> = {
  light: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
    </svg>
  ),
  system: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="12" rx="2" />
      <path d="M9 20h6M12 16.5V20" />
    </svg>
  ),
  dark: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
    </svg>
  ),
};
function ThemeToggle({ choice, onChange }: { choice: ThemeChoice; onChange: (choice: ThemeChoice) => void }) {
  return (
    <div className="theme-toggle" role="radiogroup" aria-label="Theme">
      {(['light', 'system', 'dark'] as const).map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={choice === option}
          aria-label={`${option[0].toUpperCase()}${option.slice(1)} theme`}
          onClick={() => onChange(option)}
        >
          {icons[option]}
        </button>
      ))}
    </div>
  );
}

function Hero({ chrome, onExplore }: { chrome: PresetName; onExplore: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <section id="overview" className="sc-hero">
      <div className="sc-hero-copy">
        <p className="sc-eyebrow">oneglass · React</p>
        <h1>
          Liquid glass,
          <br />
          made from your real DOM.
        </h1>
        <p className="sc-lede">
          WebGL refraction over the page you already have. Fixed glass follows native scrolling frame by frame,
          including iOS momentum and rubber-band overscroll. Server-rendered markup, glass after hydration.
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
            Explore
          </button>
        </div>
      </div>

      <div className="sc-stage">
        <Art kind="type" word="Glass" />
        <Glass
          className="sc-stage-lens"
          preset="clear"
          material={{ radius: 999, bevel: 40, refraction: -30, dispersion: 3.5 }}
        />
        <Glass className="sc-stage-card" preset={chrome} material={{ radius: 28, bevel: 22, refraction: -18 }}>
          <span className="sc-stage-chip">{'<Glass />'}</span>
          <b>Every surface here is glass.</b>
          <span>Refraction, frost and light, drawn from the content behind it.</span>
        </Glass>
        <Glass className="sc-stage-pill" preset={chrome} material={{ radius: 999, bevel: 16, refraction: -14 }}>
          <span>Fixed bars</span>
          <span>Controls</span>
          <span>Lenses</span>
        </Glass>
      </div>
    </section>
  );
}

function PresetGallery({ onOpen }: { onOpen: (name: PresetName) => void }) {
  return (
    <div className="presets">
      <Art kind="stripes" />
      {presetNames.map((name) => (
        <Glass
          key={name}
          as="button"
          type="button"
          className="preset"
          preset={name}
          material={{ radius: 28 }}
          onClick={() => onOpen(name)}
        >
          <span className="preset-name">{presets[name].label}</span>
          <code className="preset-key">{name}</code>
        </Glass>
      ))}
      {/* No preset: a material of your own. */}
      <Glass
        className="preset preset-own"
        material={{ radius: 28, bevel: 18, refraction: -16, blur: 3, tint: 0.3, tintColor: '#7aa7ff', dispersion: 2 }}
      >
        <span className="preset-name">Your own</span>
        <code className="preset-key">material={'{…}'}</code>
      </Glass>
    </div>
  );
}

function Controls({ chrome }: { chrome: PresetName }) {
  const [on, setOn] = useState(true);
  const [level, setLevel] = useState(60);
  const [sort, setSort] = useState('Newest');
  const sorts = ['Newest', 'Oldest', 'Most popular'];
  return (
    <div className="controls">
      <article className="control-card">
        <div className="control-demo">
          <div className="setting">
            <span>Notifications</span>
            <GlassSwitch label="Notifications" checked={on} onChange={setOn} />
          </div>
          <div className="setting">
            <span>Reduce motion</span>
            <GlassSwitch label="Reduce motion" />
          </div>
        </div>
        <h3>GlassSwitch</h3>
        <p>
          64 × 28, with a 37 × 24 thumb that grows to 59 × 39 and turns to glass while held. Tap, drag, Space or Enter.
        </p>
        <Code>{`<GlassSwitch label="Notifications" checked={on} onChange={setOn} />`}</Code>
      </article>
      <article className="control-card">
        <div className="control-demo">
          <div className="setting setting-column">
            <span>
              Brightness <output>{level}%</output>
            </span>
            <GlassSlider label="Brightness" className="slider-wide" value={level} onChange={setLevel} />
          </div>
        </div>
        <h3>GlassSlider</h3>
        <p>A native range input with a 6 px groove, an accent fill and the switch&apos;s glass thumb.</p>
        <Code>{`<GlassSlider label="Brightness" value={level} onChange={setLevel} />`}</Code>
      </article>
      <article className="control-card">
        <div className="control-demo control-demo-art">
          <Art kind="aurora" />
          <GlassMenu
            label={`Sort: ${sort}`}
            preset={chrome}
            items={[
              ...sorts.map((label) => ({ label, onSelect: () => setSort(label) })),
              { label: 'Read the docs', href: '#start', separator: true },
            ]}
          />
        </div>
        <h3>GlassMenu</h3>
        <p>
          A 48 px glass button and a 264 px panel that grows from it, in the top layer. Click, or press and drag to an
          item.
        </p>
        <Code>{`<GlassMenu
  label={\`Sort: \${sort}\`}
  items={[{ label: 'Newest', onSelect: () => setSort('Newest') }]}
/>`}</Code>
      </article>
    </div>
  );
}

function Scrolling() {
  const panel = useRef<HTMLDivElement>(null);
  const hues = [8, 28, 45, 145, 190, 212, 250, 280, 320];
  return (
    <div className="split">
      <div className="scroll-frame">
        <div ref={panel} className="scroll-panel">
          {Array.from({ length: 24 }, (_, i) => (
            <div key={i} className="scroll-row" style={{ ['--hue' as string]: hues[i % hues.length] }}>
              <b>{String(i + 1).padStart(2, '0')}</b>
              <span>Row {i + 1}</span>
            </div>
          ))}
        </div>
        <Glass
          className="scroll-lens"
          scroller={panel}
          preset="clear"
          material={{ radius: 999, bevel: 20, refraction: -16, dispersion: 2 }}
        />
      </div>
      <Code>{`const panel = useRef(null);

<div className="frame">
  <div ref={panel} className="panel">{rows}</div>
  <Glass scroller={panel} className="lens" />
</div>

// An app shell that scrolls an element instead of the page:
<GlassScroller as="main" className="app">{children}</GlassScroller>`}</Code>
    </div>
  );
}

function Live() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const changed = useGlassSource(canvas);
  useEffect(() => {
    const c = canvas.current!;
    const ctx = c.getContext('2d')!;
    let frame = 0,
      visible = false;
    const draw = (t: number) => {
      frame = requestAnimationFrame(draw);
      if (!visible) return;
      const { width: w, height: h } = c;
      ctx.fillStyle = '#0b0d16';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 10; i++) {
        const x = ((t / 12 + i * 130) % (w + 200)) - 100;
        ctx.fillStyle = `hsl(${(i * 36 + t / 40) % 360} 85% 62%)`;
        ctx.beginPath();
        ctx.arc(x, h / 2 + Math.sin(t / 700 + i) * h * 0.28, 40, 0, Math.PI * 2);
        ctx.fill();
      }
      changed();
    };
    const observer = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    observer.observe(c);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [changed]);
  return (
    <div className="split">
      <div className="live">
        <canvas ref={canvas} width={1200} height={600} aria-label="Animated circles" />
        <Glass className="live-lens" preset="magnifier" material={{ radius: 999, bevel: 44, refraction: -22 }} />
      </div>
      <Code>{`const canvas = useRef(null);
const changed = useGlassSource(canvas);

function draw() {
  paint(canvas.current.getContext('2d'));
  changed(); // resample the canvas
}`}</Code>
    </div>
  );
}

function GetStarted() {
  return (
    <section id="start" className="sc-section">
      <header className="sc-heading">
        <p className="sc-eyebrow">Get started</p>
        <h2>Three steps.</h2>
      </header>
      <div className="steps">
        <div className="step">
          <span className="step-number">1</span>
          <h3>Install</h3>
          <Code file="terminal">{`npm install oneglass`}</Code>
        </div>
        <div className="step">
          <span className="step-number">2</span>
          <h3>Add the provider</h3>
          <Code file="app/layout.tsx">{`import { GlassProvider } from 'oneglass/react';

<body>
  <GlassProvider>{children}</GlassProvider>
</body>`}</Code>
        </div>
        <div className="step">
          <span className="step-number">3</span>
          <h3>Make something glass</h3>
          <Code file="navbar.tsx">{`import { Glass } from 'oneglass/react';

<Glass as="nav" preset="liquid" material={{ radius: 999 }}>
  …
</Glass>`}</Code>
        </div>
      </div>
    </section>
  );
}

/** useGlassEngine gives the engine once it runs: statistics, tuning and frame measurement. */
function EngineStats() {
  const engine = useGlassEngine();
  const [text, setText] = useState('');
  useEffect(() => {
    if (!engine) return;
    const update = () => {
      const s = engine.stats();
      setText(`${s.backend} renderer · ${s.presented} frames · ${s.sceneReads} scene reads`);
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [engine]);
  // Excluded from the glass: its text changes every second, which would otherwise re-read the page.
  return (
    <p className="sc-stats" data-glass-exclude>
      {text || 'Engine starting…'}
    </p>
  );
}
