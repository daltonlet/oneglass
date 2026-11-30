'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Glass, GlassMenu, GlassSlider, GlassSwitch, useGlassSource } from 'oneglass/react';
import { Art } from './art';
import { Code } from './code';
import { Section, Subhead } from './section';

export function Components() {
  return (
    <Section
      id="components"
      eyebrow="Components"
      title="Controls that lift into glass."
      lede="Sized and sprung after iOS 26: a held thumb grows into a magnifying lens and squashes with speed, and the menu grows out of its button. Native elements underneath, so keyboards and screen readers work as usual."
    >
      <div className="parts">
        <Part
          name="GlassSwitch"
          note="Tap, drag across, or press Space. Give it a name and it submits with forms."
          demo={<Switches />}
          code={`<GlassSwitch
  label="Notifications"
  checked={on}
  onChange={setOn}
/>`}
        />
        <Part
          name="GlassSlider"
          note="A native range input with the switch's glass thumb. Rubber-bands past the ends."
          demo={<Slider />}
          code={`<GlassSlider
  label="Brightness"
  value={level}
  onChange={setLevel}
/>`}
        />
        <Part
          name="GlassMenu"
          note="Opens in the top layer, so no container clips it. Click, or press and drag to an item. Items take icons and can be disabled."
          demo={<Menu />}
          art
          code={`<GlassMenu
  label="Sort"
  items={[
    { label: 'Newest', onSelect: () => sort('new') },
    { label: 'Help', href: '/help', separator: true },
  ]}
/>`}
        />
        <Part
          name="GlassTabBar"
          note="The bar at the bottom of this page. Press and slide across it; ink and accent come from CSS."
          demo={
            <div className="tabbar-pointer">
              <span>It&apos;s right there</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v15M6 13l6 6 6-6" />
              </svg>
            </div>
          }
          code={`<GlassTabBar
  className="tabs" /* position: fixed */
  items={[{ label: 'Home', icon: 'home' }, …]}
  selected={tab}
  onChange={setTab}
/>`}
        />
      </div>
      <p className="sc-note">
        The controls need their stylesheet once: <code>import &apos;oneglass/controls.css&apos;</code>. Without React,
        the same controls bind to your own markup with <code>bindSwitch</code>, <code>bindSlider</code>,{' '}
        <code>bindMenu</code> and <code>createTabBar</code>.
      </p>

      <Subhead title="Canvas and video">
        Glass reads canvas and video once they&apos;re registered, since their pixels change without the DOM noticing.
        Video frames are followed on their own; for a canvas, call the function <code>useGlassSource</code> returns
        after drawing.
      </Subhead>
      <Live />
    </Section>
  );
}

function Part({
  name,
  note,
  demo,
  code,
  art,
}: {
  name: string;
  note: string;
  demo: ReactNode;
  code: string;
  art?: boolean;
}) {
  return (
    <article className="part">
      <div className={art ? 'part-demo part-demo-art' : 'part-demo'}>
        {art && <Art kind="aurora" />}
        {demo}
      </div>
      <h3>{name}</h3>
      <p>{note}</p>
      <Code>{code}</Code>
    </article>
  );
}

function Switches() {
  const [on, setOn] = useState(true);
  return (
    <div className="settings">
      <div className="setting">
        <span>Notifications</span>
        <GlassSwitch label="Notifications" name="notifications" checked={on} onChange={setOn} />
      </div>
      <div className="setting">
        <span>Reduce motion</span>
        <GlassSwitch label="Reduce motion" name="reduce-motion" />
      </div>
    </div>
  );
}

function Slider() {
  const [level, setLevel] = useState(60);
  return (
    <div className="settings">
      <div className="setting setting-column">
        <span>
          Brightness <output>{level}%</output>
        </span>
        <GlassSlider label="Brightness" className="slider-wide" value={level} onChange={setLevel} />
      </div>
    </div>
  );
}

function Menu() {
  const sorts = ['Newest', 'Oldest', 'Most popular'];
  const [sort, setSort] = useState(sorts[0]);
  return (
    <GlassMenu
      label={`Sort: ${sort}`}
      items={[
        ...sorts.map((label) => ({
          label,
          icon: label === sort ? <Check /> : undefined,
          onSelect: () => setSort(label),
        })),
        { label: 'Recently viewed', disabled: true },
        { label: 'Get started', href: '#start', separator: true },
      ]}
    />
  );
}

function Check() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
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
        <Glass className="live-lens" preset="magnifier" material={{ bevel: 44, refraction: -22 }} />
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
