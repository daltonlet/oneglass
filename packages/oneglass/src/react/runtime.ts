import { createGlassEngine, type GlassEngine, type GlassEngineOptions, type GlassScene } from 'oneglass';

/**
 * The engine behind a React tree, created on first use in the browser and never on the server.
 *
 * Engines and scenes are reference-counted, and released a moment after their last user unmounts
 * rather than at once. React runs effects twice in Strict Mode, and a client-side navigation
 * unmounts one page's lenses in the same commit that mounts the next page's: both would otherwise
 * tear the engine down and build it again, rereading the document and dropping its tiles.
 *
 * Lenses follow a scroller: the nearest `GlassScroller` around them, else the runtime's primary
 * scroller (an app shell's main scroller, registered by a `GlassScroller`), else the page.
 */
export class GlassRuntime {
  private engine: GlassEngine | null = null;
  private users = 0;
  private scenes = new Map<HTMLElement | null, { scene: GlassScene; users: number; timer?: number }>();
  private engineTimer?: number;
  private primaryRoot: HTMLElement | null = null;
  private listeners = new Set<() => void>();
  private engineListeners = new Set<() => void>();

  constructor(readonly options: GlassEngineOptions = {}) {}

  /** Hold the engine; call the returned function to release it. Browser only. */
  acquire(): [GlassEngine, () => void] {
    clearTimeout(this.engineTimer);
    if (!this.engine) {
      this.engine = createGlassEngine(this.options);
      this.engineChanged();
    }
    this.users++;
    let held = true;
    return [
      this.engine,
      () => {
        if (!held) return;
        held = false;
        if (--this.users) return;
        this.engineTimer = window.setTimeout(() => {
          if (this.users || !this.engine) return;
          for (const entry of this.scenes.values()) clearTimeout(entry.timer);
          this.scenes.clear();
          this.engine.dispose();
          this.engine = null;
          this.engineChanged();
        }, RELEASE_DELAY);
      },
    ];
  }

  /** Hold the scene for a scroller, or for the page with null. */
  scene(root: HTMLElement | null): [GlassScene, () => void] {
    const [engine, releaseEngine] = this.acquire();
    let entry = this.scenes.get(root);
    if (entry) clearTimeout(entry.timer);
    else {
      entry = { scene: engine.createScene({ root: root ?? document.body }), users: 0 };
      this.scenes.set(root, entry);
    }
    entry.users++;
    const held = entry;
    let holding = true;
    return [
      held.scene,
      () => {
        if (!holding) return;
        holding = false;
        if (!--held.users)
          held.timer = window.setTimeout(() => {
            if (held.users || this.scenes.get(root) !== held) return;
            this.scenes.delete(root);
            held.scene.dispose();
          }, RELEASE_DELAY);
        releaseEngine();
      },
    ];
  }

  private debugHolders = 0;
  private debugOpenedHere = false;
  /**
   * Keep the engine's debug panel open (`<Glass debug>`); the returned function lets it close. A
   * panel something else opened (`?glass-debug`, the provider's `debug`) stays open.
   */
  holdDebug(): () => void {
    const [engine, release] = this.acquire();
    if (!this.debugHolders++) this.debugOpenedHere = engine.debugReport() === undefined;
    engine.debug(true);
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      if (!--this.debugHolders && this.debugOpenedHere) engine.debug(false);
      release();
    };
  }

  /** The engine if glass has started it, else null. For `useSyncExternalStore`. */
  readonly current = () => this.engine;
  /** Called when the engine starts or stops. */
  readonly subscribeEngine = (listener: () => void) => {
    this.engineListeners.add(listener);
    return () => void this.engineListeners.delete(listener);
  };
  private engineChanged() {
    for (const listener of this.engineListeners) listener();
  }

  /** The scroller that lenses outside any `GlassScroller` follow; null for the page. */
  readonly primary = () => this.primaryRoot;
  setPrimary(root: HTMLElement | null) {
    if (root === this.primaryRoot) return;
    this.primaryRoot = root;
    for (const listener of this.listeners) listener();
  }
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
}

// Long enough to cover a navigation's commit and Strict Mode's second effect pass.
const RELEASE_DELAY = 250;

let fallback: GlassRuntime | undefined;
/** The runtime for components rendered without a `GlassProvider`. */
export const defaultRuntime = () => (fallback ??= new GlassRuntime());
