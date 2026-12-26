'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Glass,
  GlassActionSheet,
  GlassButton,
  GlassCheckbox,
  GlassDialog,
  GlassInput,
  GlassMenu,
  GlassPageControl,
  GlassPopover,
  GlassProgress,
  GlassRadioGroup,
  GlassSearchField,
  GlassSegmentedControl,
  GlassSelect,
  GlassSheet,
  GlassSlider,
  GlassSpinner,
  GlassStepper,
  GlassSwitch,
  GlassTabBar,
  GlassToolbar,
  useGlassSource,
} from 'oneglass/react';
import { Art } from './art';
import { Code } from './code';
import { Section, Subhead } from './section';

export function Components() {
  return (
    <Section
      id="components"
      eyebrow="Components"
      title="Controls that lift into glass."
      lede="Apple's controls as iOS 27 draws and moves them: a held thumb lifts into a lens over its own track, buttons grow and light up under a finger, and menus, alerts and sheets are panels of glass over the page. Native elements underneath, so keyboards, forms and screen readers work as usual."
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
          name="GlassSegmentedControl"
          note="Tap a segment, or press the selection and drag it across: it lifts into a lens and lands on the nearest. Arrow keys move it."
          demo={<SegmentedDemo />}
          code={`<GlassSegmentedControl
  label="View"
  items={['Day', 'Week', 'Month']}
  value={view}
  onChange={setView}
/>`}
        />
        <Part
          name="GlassButton"
          note="Apple's control glass. A press grows it, a drag stretches it toward your finger, and it lights up where you touch. With an href, or as your router's Link, it's a link."
          demo={<Buttons />}
          art
          code={`<GlassButton icon={<Share />}>Share</GlassButton>
<GlassButton variant="filled">Done</GlassButton>
<GlassButton destructive>Delete</GlassButton>
<GlassButton as={Link} href="/sandbox">Sandbox</GlassButton>`}
        />
        <Part
          name="GlassInput · GlassSearchField"
          note="Native inputs in control glass, with an icon, a clear button and a shortcut hint. Escape clears a search."
          demo={<Fields />}
          art
          code={`<GlassSearchField
  placeholder="Search"
  shortcut="⌘K"
  value={query}
  onChange={(e) => setQuery(e.target.value)}
/>`}
        />
        <Part
          name="GlassStepper · choices · progress"
          note="A stepper that repeats while held, solid checkboxes and radios on native inputs, a progress bar and an activity indicator."
          demo={<Choices />}
          code={`<GlassStepper label="Guests" value={n} onChange={setN} min={1} />
<GlassCheckbox checked={on} onChange={setOn}>Remember me</GlassCheckbox>
<GlassProgress label="Upload" value={40} />`}
        />
        <Part
          name="<Glass interactive>"
          note="Any glass can answer a press the way Apple's does. The engine takes the same option: attachLens(el, material, { interactive: true })."
          demo={<Interactive />}
          art
          code={`<Glass variant="regular" interactive>
  Press me
</Glass>
<Glass variant="clear" tint="#0a84ff" interactive />`}
        />
        <Part
          name="GlassTabBar"
          note="Press and slide across it, or scroll the screen beneath it. Fixed to the page, or, as here, to a scroll container beside it; ink and accent come from CSS."
          demo={<PhoneTabs />}
          code={`const screen = useRef<HTMLDivElement>(null);

<div className="phone">
  <div ref={screen} className="screen">…</div>
  <GlassTabBar
    scroller={screen} /* or position: fixed on the page */
    items={[{ label: 'Home', icon: 'home' }, …]}
    selected={tab}
    onChange={setTab}
  />
</div>`}
        />
        <Part
          name="GlassToolbar · GlassPageControl"
          note="Buttons grouped in one capsule, and the dots under a set of pages: press one, or drag along them. Arrow keys work in both."
          demo={<Bars />}
          art
          code={`<GlassToolbar
  label="Edit"
  items={[
    { label: 'Undo', icon: <Undo />, onSelect: undo },
    { label: 'Bold', icon: <Bold />, active: bold, separator: true },
  ]}
/>
<GlassPageControl count={5} value={page} onChange={setPage} />`}
        />
      </div>

      <Subhead title="What opens over the page">
        Panels show the page through them, and the glass that&apos;s on it too. They move on the compositor with
        iOS&apos;s own timing, open in the browser&apos;s top layer, and are plain elements: nothing to set up or
        portal.
      </Subhead>
      <div className="parts" id="panels">
        <Part
          name="GlassMenu"
          note="Grows out of its button. Click, or press and drag to an item. Rows take icons, a second line, checkmarks and headings."
          demo={<Menu />}
          art
          code={`<GlassMenu
  label="Sort"
  items={[
    { label: 'Newest', checked: sort === 'new', onSelect: … },
    { label: 'Oldest', checked: sort === 'old', onSelect: … },
    { label: 'Delete all', destructive: true, separator: true },
  ]}
/>`}
        />
        <Part
          name="GlassSelect"
          note="A menu that keeps a choice. Type to jump to an option; give it a name and it submits with forms."
          demo={<Select />}
          art
          code={`<GlassSelect
  label="Size"
  options={[
    { value: 's', label: 'Small' },
    { value: 'm', label: 'Medium' },
  ]}
  value={size}
  onChange={setSize}
/>`}
        />
        <Part
          name="GlassDialog"
          note="An alert that has to be answered, or a small dialog with anything in it. Focus stays inside and returns to the button."
          demo={<Dialogs />}
          art
          code={`<GlassDialog
  trigger={<GlassButton destructive>Delete photo</GlassButton>}
  title="Delete this photo?"
  message="It will be removed from all your devices."
  actions={[
    { label: 'Cancel', role: 'cancel' },
    { label: 'Delete', role: 'destructive', onSelect: remove },
  ]}
/>`}
        />
        <Part
          name="GlassSheet"
          note="Slides up from the bottom. Drag it down, flick it, or press outside to put it away. As tall as its content, half the screen, or all of it."
          demo={<Sheets />}
          art
          code={`<GlassSheet
  trigger={<GlassButton>Open sheet</GlassButton>}
  title="Edit photo"
  detent="medium"
>
  …
</GlassSheet>`}
        />
        <Part
          name="GlassActionSheet"
          note="A choice that grows out of the button that asked for it. A press outside dismisses it."
          demo={<Actions />}
          art
          code={`<GlassActionSheet
  trigger={<GlassButton>Actions</GlassButton>}
  title="Harbor walk"
  actions={[
    { label: 'Duplicate', onSelect: duplicate },
    { label: 'Delete', role: 'destructive', onSelect: remove },
  ]}
/>`}
        />
        <Part
          name="GlassPopover"
          note="A panel of anything beside its button. The navbar's glass settings, top right, are one."
          demo={<Popover />}
          art
          code={`<GlassPopover trigger={<GlassButton>Details</GlassButton>}>
  <b>Harbor walk</b>
  <p>Taken in Lisbon, 6:42 in the morning.</p>
</GlassPopover>`}
        />
      </div>
      <p className="sc-note">
        The controls need their stylesheet once: <code>import &apos;oneglass/controls.css&apos;</code>. Without React,
        the same controls bind to your own markup with <code>bindSwitch</code>, <code>bindSlider</code>,{' '}
        <code>bindSegmented</code>, <code>bindStepper</code>, <code>bindInput</code>, <code>bindPress</code>,{' '}
        <code>bindMenu</code>, <code>bindSelect</code>, <code>bindDialog</code>, <code>bindPopover</code>,{' '}
        <code>bindToolbar</code>, <code>bindPageControl</code> and <code>createTabBar</code>.
      </p>

      <Subhead title="Canvas and video">
        Their pixels change without the DOM noticing, so register them with <code>useGlassSource</code>. A video is
        then followed frame by frame on its own; a canvas tells the glass when you&apos;ve drawn. Same-origin (or
        CORS-enabled) sources only, as for any canvas read.
      </Subhead>
      <div className="sources">
        <VideoDemo />
        <CanvasDemo />
      </div>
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

const phoneTabs = [
  { label: 'Home', icon: 'home' },
  { label: 'Messages', icon: 'messages' },
  { label: 'Alerts', icon: 'bell' },
  { label: 'Profile', icon: 'person' },
];
const phoneRows: Record<string, string[]> = {
  Home: ['Morning light', 'Harbor walk', 'Glass study', 'Night market', 'Tide pools', 'Rooftops', 'Field notes'],
  Messages: ['Ana', 'Sam', 'Jules', 'Priya', 'Leo', 'Mina', 'Theo'],
  Alerts: ['Build passed', 'New comment', 'Release ready', 'Deploy done', 'Review asked', 'Mentioned', 'Weekly digest'],
  Profile: ['Account', 'Appearance', 'Notifications', 'Privacy', 'Storage', 'Help', 'About'],
};

/** A phone-sized screen that scrolls under its own tab bar: GlassTabBar beside an element scroller. */
function PhoneTabs() {
  const screen = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState(0);
  const label = phoneTabs[tab].label;
  return (
    <div className="phone">
      <div ref={screen} className="phone-screen">
        <b className="phone-title">{label}</b>
        {phoneRows[label].map((row, i) => (
          <div key={row} className="phone-row" style={{ ['--hue' as string]: (tab * 70 + i * 32) % 360 }}>
            <span aria-hidden="true" />
            {row}
          </div>
        ))}
      </div>
      <GlassTabBar
        className="phone-tabs"
        label="Demo tabs"
        items={phoneTabs}
        selected={tab}
        onChange={setTab}
        scroller={screen}
      />
    </div>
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

function SegmentedDemo() {
  const [view, setView] = useState('Week');
  return (
    <div className="settings">
      <div className="setting setting-column">
        <GlassSegmentedControl label="View" items={['Day', 'Week', 'Month']} value={view} onChange={setView} />
        <span className="part-caption">Showing {view.toLowerCase()}</span>
      </div>
    </div>
  );
}

const share = (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 3v10M6.5 6.5 10 3l3.5 3.5M5 10v6h10v-6" />
  </svg>
);

function Buttons() {
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!saving) return;
    const timer = setTimeout(() => setSaving(false), 1600);
    return () => clearTimeout(timer);
  }, [saving]);
  return (
    <div className="part-row">
      <GlassButton icon={share}>Share</GlassButton>
      <GlassButton icon={share} aria-label="Share" />
      <GlassButton variant="filled" loading={saving} onClick={() => setSaving(true)}>
        {saving ? 'Saving' : 'Save'}
      </GlassButton>
      <GlassButton destructive size="md">
        Delete
      </GlassButton>
      <GlassButton as={Link} href="/sandbox">
        Sandbox
      </GlassButton>
    </div>
  );
}

function Fields() {
  const [query, setQuery] = useState('');
  return (
    <div className="part-column">
      <GlassSearchField placeholder="Search" shortcut="⌘K" value={query} onChange={(e) => setQuery(e.target.value)} />
      <GlassInput placeholder="Name" clearable />
    </div>
  );
}

function Choices() {
  const [guests, setGuests] = useState(2);
  const [remember, setRemember] = useState(true);
  return (
    <div className="part-column">
      <div className="part-row">
        <GlassStepper label="Guests" value={guests} onChange={setGuests} min={1} max={8} />
        <span className="part-caption">
          {guests} guest{guests === 1 ? '' : 's'}
        </span>
      </div>
      <div className="part-row">
        <GlassCheckbox checked={remember} onChange={setRemember}>
          Remember me
        </GlassCheckbox>
        <GlassRadioGroup label="Size" orientation="horizontal" items={['Small', 'Large']} defaultValue="Small" />
      </div>
      <div className="part-row">
        <GlassProgress label="Upload" value={guests * 12.5} />
        <GlassSpinner />
      </div>
    </div>
  );
}

function Interactive() {
  return (
    <div className="part-row">
      <Glass className="press-card" variant="regular" interactive tabIndex={0} role="button">
        Regular
      </Glass>
      <Glass className="press-card" variant="clear" tint="rgb(10 132 255)" interactive tabIndex={0} role="button">
        Tinted
      </Glass>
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
        ...sorts.map((label) => ({ label, checked: label === sort, onSelect: () => setSort(label) })),
        { label: 'Recently viewed', checked: false, disabled: true },
        { label: 'Get started', checked: false, href: '#start', separator: true },
      ]}
    />
  );
}

function Select() {
  const [size, setSize] = useState('m');
  return (
    <GlassSelect
      label="Print size"
      options={[
        { value: 's', label: 'Small', description: '10 × 15 cm' },
        { value: 'm', label: 'Medium', description: '20 × 30 cm' },
        { value: 'l', label: 'Large', description: '50 × 70 cm' },
        { value: 'xl', label: 'Poster', description: 'Out of stock', disabled: true },
      ]}
      value={size}
      onChange={setSize}
    />
  );
}

function Dialogs() {
  const [photos, setPhotos] = useState(12);
  return (
    <div className="part-column part-center">
      <div className="part-row">
        <GlassDialog
          trigger={<GlassButton destructive>Delete photo</GlassButton>}
          title="Delete this photo?"
          message="It will be removed from all your devices."
          actions={[
            { label: 'Cancel', role: 'cancel' },
            { label: 'Delete', role: 'destructive', onSelect: () => setPhotos((n) => Math.max(0, n - 1)) },
          ]}
        />
        <GlassDialog
          trigger={<GlassButton>Rename</GlassButton>}
          title="Rename album"
          actions={[{ label: 'Cancel', role: 'cancel' }, { label: 'Save' }]}
        >
          <GlassInput aria-label="Album name" defaultValue="Harbor walk" clearable />
        </GlassDialog>
      </div>
      <span className="part-caption">{photos} photos</span>
    </div>
  );
}

function Sheets() {
  const [warmth, setWarmth] = useState(40),
    [grain, setGrain] = useState(15),
    [auto, setAuto] = useState(true);
  return (
    <GlassSheet trigger={<GlassButton>Open sheet</GlassButton>} title="Edit photo" detent="medium">
      <div className="sheet-rows">
        <div className="setting setting-column">
          <span>
            Warmth <output>{warmth}%</output>
          </span>
          <GlassSlider label="Warmth" className="slider-wide" value={warmth} onChange={setWarmth} />
        </div>
        <div className="setting setting-column">
          <span>
            Grain <output>{grain}%</output>
          </span>
          <GlassSlider label="Grain" className="slider-wide" value={grain} onChange={setGrain} />
        </div>
        <div className="setting">
          <span>Enhance automatically</span>
          <GlassSwitch label="Enhance automatically" checked={auto} onChange={setAuto} />
        </div>
        <button type="button" className="lg-action" data-dialog-close>
          Done
        </button>
      </div>
    </GlassSheet>
  );
}

function Actions() {
  const [last, setLast] = useState('');
  const pick = (label: string) => ({ label, onSelect: () => setLast(label) });
  return (
    <div className="part-column part-center">
      <GlassActionSheet
        trigger={<GlassButton>Actions</GlassButton>}
        title="Harbor walk"
        actions={[pick('Save to Files'), pick('Duplicate'), { ...pick('Delete'), role: 'destructive' }]}
      />
      <span className="part-caption">{last ? `Picked ${last}` : 'Nothing picked'}</span>
    </div>
  );
}

function Popover() {
  return (
    <GlassPopover trigger={<GlassButton>Details</GlassButton>} aria-label="Details">
      <b>Harbor walk</b>
      <br />
      Taken in Lisbon, 6:42 in the morning.
    </GlassPopover>
  );
}

const glyph = (d: string) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

function Bars() {
  const [bold, setBold] = useState(true),
    [page, setPage] = useState(1);
  return (
    <div className="part-column part-center">
      <GlassToolbar
        label="Edit"
        items={[
          { label: 'Undo', icon: glyph('M7 4 3.5 7.5 7 11M4 7.5h7.5a4.5 4.5 0 0 1 0 9H9') },
          { label: 'Redo', icon: glyph('M13 4l3.5 3.5L13 11m3-3.5H8.5a4.5 4.5 0 0 0 0 9H11'), disabled: true },
          {
            label: 'Bold',
            icon: glyph('M6.5 4h4.2a3 3 0 0 1 0 6H6.5zm0 6h5a3 3 0 0 1 0 6h-5z'),
            active: bold,
            separator: true,
            onSelect: () => setBold(!bold),
          },
          { label: 'Share', icon: share },
        ]}
      />
      <GlassPageControl label="Photo" count={5} value={page} onChange={setPage} />
    </div>
  );
}

function VideoDemo() {
  const video = useRef<HTMLVideoElement>(null);
  // A video is followed frame by frame once registered: nothing else to call.
  useGlassSource(video);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = video.current!;
    // Start only for visitors who haven't asked for reduced motion; the button plays it either way.
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) v.play().catch(() => {});
  }, []);
  return (
    <figure className="source">
      <div className="live live-video">
        <video
          ref={video}
          src="/media/glass-loop.mp4"
          poster="/media/glass-loop.jpg"
          muted
          loop
          playsInline
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          aria-label="A looping clip of moving color, stripes and the word Video"
        />
        <Glass
          className="video-lens"
          preset="magnifier"
          material={{ bevel: 40, refraction: -20 }}
          drag
          tabIndex={0}
          aria-label="Movable magnifier. Use the arrow keys to move it."
        />
        <Glass className="video-bar" preset="liquid">
          <button
            type="button"
            onClick={() => (playing ? video.current?.pause() : video.current?.play())}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {playing ? <path d="M8 5.5v13M16 5.5v13" /> : <path d="M8 5.5v13l10.5-6.5z" />}
            </svg>
          </button>
          <span>Glass over live video</span>
        </Glass>
      </div>
      <figcaption>
        <b>Video</b> Register it once; every frame reaches the glass. Drag the magnifier.
      </figcaption>
      <Code>{`const video = useRef<HTMLVideoElement>(null);
useGlassSource(video); // follows every frame

<div className="player">
  <video ref={video} src="/clip.mp4" autoPlay muted loop playsInline />
  <Glass preset="liquid" className="controls">…</Glass>
</div>

// Without React:
scene.registerSource(videoElement);`}</Code>
    </figure>
  );
}

function CanvasDemo() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const redraw = useGlassSource(canvas);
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
      redraw();
    };
    const observer = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
    observer.observe(c);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [redraw]);
  return (
    <figure className="source">
      <div className="live">
        <canvas ref={canvas} width={1200} height={600} aria-label="Animated circles" />
        <Glass className="live-lens" preset="magnifier" material={{ bevel: 44, refraction: -22 }} drag />
      </div>
      <figcaption>
        <b>Canvas</b> Call the returned function after each draw. Drag the lens.
      </figcaption>
      <Code>{`const canvas = useRef<HTMLCanvasElement>(null);
const redraw = useGlassSource(canvas);

useEffect(() => {
  const ctx = canvas.current!.getContext('2d')!;
  let frame = requestAnimationFrame(function draw(t) {
    paint(ctx, t); // your drawing
    redraw();      // the glass resamples the canvas
    frame = requestAnimationFrame(draw);
  });
  return () => cancelAnimationFrame(frame);
}, [redraw]);

// Without React:
const source = scene.registerSource(canvasElement);
source.invalidate(); // after each draw`}</Code>
    </figure>
  );
}
