'use client';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import Link from 'next/link';
import type { PresetName } from 'oneglass';
import { Glass, GlassTabBar, useGlassEngine } from 'oneglass/react';
import { BarSettings, useBarGlass } from './bar-settings';
import { Hero } from './hero';
import { HowItWorks } from './how';
import { MaterialLab } from './material-lab';
import { Components } from './parts';
import { PresetGallery } from './presets';
import { Section } from './section';
import { GetStarted } from './start';
import { useTheme, type ThemeChoice } from './theme';

const sections = [
  { id: 'overview', label: 'Home', nav: '', icon: 'home' },
  {
    id: 'how',
    label: 'How',
    nav: 'How it works',
    icon: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z',
  },
  { id: 'presets', label: 'Presets', nav: 'Presets', icon: 'layers' },
  { id: 'lab', label: 'Lab', nav: 'Lab', icon: 'M4 7.5h8.5M16.5 7.5H20M4 16.5h3.5M11.5 16.5H20M14.5 5v5M9.5 14v5' },
  {
    id: 'components',
    label: 'Controls',
    nav: 'Components',
    icon: 'M7 7.5h10a4.5 4.5 0 0 1 0 9H7a4.5 4.5 0 0 1 0-9z',
  },
  { id: 'start', label: 'Start', nav: 'Get started', icon: 'M8 5.5v13l10.5-6.5z' },
];

/**
 * The showcase. Its chrome (navbar, tab bar, lab toolbar, menu) uses `liquid` glass, which follows
 * the `color-scheme` the theme sets on `.sc`; the tab bar takes its ink and accent from CSS.
 */
export function Showcase() {
  const { choice, choose, attribute } = useTheme();
  const [labPreset, setLabPreset] = useState<PresetName>('clear');
  // The navbar's and tab bar's glass, set from the navbar's settings panel.
  const bars = useBarGlass();
  // The section in view is the tab bar's state alone: held here, every section change re-rendered
  // the whole page, sliders included.
  const tabs = useRef<(index: number) => void>(null);
  const go = (index: number) => {
    tabs.current?.(index);
    document.getElementById(sections[index].id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const at = (id: string) => sections.findIndex((s) => s.id === id);

  return (
    <div className="sc" data-theme={attribute}>
      <Glass as="header" className="sc-nav" preset={bars.preset} material={bars.material}>
        <Link href="/" className="sc-brand">
          <span className="sc-logo" aria-hidden="true" />
          OneGlass
        </Link>
        <nav className="sc-links" aria-label="Sections">
          {sections.slice(1).map((s, i) => (
            <a key={s.id} href={`#${s.id}`} onClick={(e) => (e.preventDefault(), go(i + 1))}>
              {s.nav}
            </a>
          ))}
        </nav>
        <BarSettings glass={bars.glass} onChange={bars.set} />
        <ThemeToggle choice={choice} onChange={choose} />
        <a className="sc-cta" href={DOCS}>
          Docs
        </a>
      </Glass>

      <main>
        <Hero onExplore={() => go(at('how'))} />
        <HowItWorks />
        <Section
          id="presets"
          eyebrow="Presets"
          title="Eleven materials to start from."
          lede={
            <>
              Name one as <code>preset</code> and override any parameter in <code>material</code>. Each sits on the same
              backdrop here; open one in the lab to tune it.
            </>
          }
        >
          <PresetGallery onOpen={(name) => (setLabPreset(name), go(at('lab')))} />
        </Section>
        <Section
          id="lab"
          eyebrow="Material lab"
          title="Then make it yours."
          lede="Every parameter, with sliders generated from the exported parameters table. The code under the panel is the JSX for what you see."
        >
          <MaterialLab preset={labPreset} onPreset={setLabPreset} />
        </Section>
        <Components />
        <GetStarted />
        <Footer />
      </main>

      <SectionTabs select={tabs} onChange={go} preset={bars.preset} material={bars.material} />
    </div>
  );
}

const items = sections.map(({ label, icon }) => ({ label, icon }));

/** The tab bar, following the section in view; a tap scrolls to its section. */
function SectionTabs({
  select,
  onChange,
  preset,
  material,
}: {
  select: MutableRefObject<((index: number) => void) | null>;
  onChange: (index: number) => void;
  preset: ReturnType<typeof useBarGlass>['preset'];
  material: ReturnType<typeof useBarGlass>['material'];
}) {
  const [section, setSection] = useState(0);
  const jumping = useRef(0);
  select.current = (index) => {
    setSection(index);
    // A jump's smooth scroll passes other sections; the bar stays on its target.
    jumping.current = performance.now() + 900;
  };
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (performance.now() < jumping.current) return;
        for (const entry of entries)
          if (entry.isIntersecting) setSection(sections.findIndex((s) => s.id === entry.target.id));
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    for (const s of sections) {
      const section = document.getElementById(s.id);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, []);
  return (
    <GlassTabBar
      className="sc-tabs"
      label="Showcase sections"
      items={items}
      selected={section}
      onChange={onChange}
      material={{ preset, ...material }}
    />
  );
}

const DOCS = 'https://github.com/daltonlet/dalton-liquid-glass/tree/main/packages/oneglass#readme';

function Footer() {
  return (
    <footer className="sc-footer">
      <div className="sc-footer-brand">
        <span className="sc-logo" aria-hidden="true" />
        <p>
          <b>OneGlass</b> Liquid glass for the web.
        </p>
      </div>
      <nav aria-label="More">
        <a href={DOCS}>Documentation</a>
        <Link href="/sandbox">Sandbox</Link>
        <Link href="/">Engine demos</Link>
        <a href="https://github.com/daltonlet/dalton-liquid-glass">GitHub</a>
      </nav>
      <EngineStats />
    </footer>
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

/** useGlassEngine gives the engine once it runs: statistics, tuning and frame measurement. */
function EngineStats() {
  const engine = useGlassEngine();
  const [text, setText] = useState('');
  useEffect(() => {
    if (!engine) return;
    // For tests and the console: the showcase's engine, for `stats()` and `measureFrames()`.
    (window as { __glassEngine?: typeof engine }).__glassEngine = engine;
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
