'use client';
import { useEffect, useRef, useState } from 'react';
import {
  GlassLens,
  GlassNavigation,
  GlassProvider,
  GlassScene,
  GlassSlider,
  GlassSwitch,
  useGlassEngine,
  useGlassScene,
} from '@/lib/liquid-glass/react';
import { attachPrint } from '../../../playground/live-print';
import { dragLens, names } from '../../../playground/interaction';

function Rows() {
  return (
    <div className="rows">
      {names.map((n, i) => (
        <div key={n} className="note-row">
          <span className="note-number">{String(i + 1).padStart(2, '0')}</span>
          <span className="note-name">{n}</span>
        </div>
      ))}
    </div>
  );
}
function Stats() {
  const engine = useGlassEngine(),
    output = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    if (!engine) return;
    const timer = setInterval(() => {
      const s = engine.stats(),
        message = s.backend + ' · ' + s.textMeasurements + ' text measurements · ' + s.presented + ' frames';
      if (output.current && output.current.value !== message) output.current.value = message;
    }, 350);
    return () => clearInterval(timer);
  }, [engine]);
  return <output ref={output} aria-live="off" />;
}
function LivePrint({ playing }: { playing: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    scene = useGlassScene();
  useEffect(() => {
    if (!scene || !canvas.current) return;
    return attachPrint(scene, canvas.current, playing);
  }, [scene, playing]);
  return (
    <canvas
      ref={canvas}
      width={240}
      height={32}
      style={{ position: 'absolute', bottom: 12, right: 12, width: '28%', height: 24 }}
      aria-label="Moving ruled print"
    />
  );
}
function Lab() {
  const [inspection, setInspection] = useState(false),
    [playing, setPlaying] = useState(false),
    [refraction, setRefraction] = useState(11);
  const panel = useRef<HTMLDivElement>(null),
    plate = useRef<HTMLDivElement>(null),
    drag = useRef<ReturnType<typeof dragLens> | null>(null);
  useEffect(() => {
    const controller = dragLens(plate.current!.querySelector<HTMLElement>('.sample-lens')!, () => {});
    drag.current = controller;
    return () => {
      controller.dispose();
      drag.current = null;
    };
  }, []);
  const material = { inspection, refraction, radius: 38 };
  return (
    <main className="workbench">
      <header className="mast">
        <div className="wordmark">Glass studies</div>
        <span className="engine-label"><a href="/compositor">Fixed navbar ↗</a></span>
      </header>
      <section className="intro">
        <h1>Refraction study</h1>
        <p>Drag the lens across the print. Switch to alignment view to inspect the reconstructed backdrop.</p>
      </section>
      <div className="toolbar" data-glass-exclude>
        <button aria-pressed={inspection} onClick={() => setInspection((v) => !v)}>
          Alignment view
        </button>
        <button onClick={() => drag.current?.reset()}>Center lens</button>
        <Stats />
      </div>
      <div className="plate" id="print" ref={plate}>
        <div className="print">
          <div className="printline">FIELD NOTES &nbsp; / &nbsp; OPTICS</div>
          <h2>
            Light in
            <br />
            transit.
          </h2>
          <p>A fixed point changes the way we read a moving surface.</p>
          <div className="stripe" />
          <div className="target" />
          <LivePrint playing={playing} />
        </div>
        <GlassLens
          className="sample-lens"
          material={material}
          label="Movable lens, use arrow keys"
          tabIndex={0}
        />
      </div>
      <div className="controls-row">
        <div className="tool-group">
          Live print <GlassSwitch label="Animate print" onChange={setPlaying} />
        </div>
        <div className="tool-group">
          Refraction{' '}
          <GlassSlider label="Refraction" min={0} max={36} defaultValue={11} onChange={setRefraction} />
        </div>
        <GlassNavigation
          label="Sections"
          items={[
            { label: 'Print', href: '#print' },
            { label: 'Scroll panel', href: '#panel' },
            { label: 'Document', href: '#document' },
          ]}
        />
      </div>
      <section className="panel-row" id="panel">
        <div>
          <h2>Independent scroll</h2>
          <p>Scroll inside the panel. The lens samples this surface in its own coordinate space.</p>
        </div>
        <div className="panel-frame">
          <div className="scroll-port" ref={panel}>
            <Rows />
          </div>
          <GlassScene root={panel}>
            <GlassLens className="panel-lens" material={material} />
          </GlassScene>
        </div>
      </section>
      <section className="long-copy" id="document">
        <h2>Document scroll</h2>
        <p>Scroll the page to move the print behind the fixed lens.</p>
        <Rows />
      </section>
      <GlassLens className="fixed-lens" material={material} />
    </main>
  );
}
export function CompositorLab() {
  return (
    <div className="lab">
      <GlassProvider>
        <GlassScene>
          <Lab />
        </GlassScene>
      </GlassProvider>
    </div>
  );
}
