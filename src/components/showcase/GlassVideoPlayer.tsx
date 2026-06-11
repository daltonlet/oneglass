"use client";

/**
 * Structural port of reference module 33360 (3963356e871bc455.js).
 * WebGL glass rendering uses the same control layout and lens defaults.
 */
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cls } from "./classes";
import {
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
} from "./VideoIcons";
import { useVideoGlass } from "./video/useVideoGlass";

const VIDEO_SRC =
  "https://github.com/chthomos/video-media-samples/raw/refs/heads/master/big-buck-bunny-1080p-30sec.mp4";
const PLACEHOLDER =
  "https://images.unsplash.com/photo-1490750967868-88aa4480c946?w=960&q=80";

const PLAY_SIZE = 56;
const SKIP_SIZE = 40;
const GAP = 24;
const SKIP_SEC = 5;

const TAP_SPRING = { type: "spring" as const, stiffness: 500, damping: 32 };
const SKIP_SPRING = {
  type: "spring" as const,
  stiffness: 1000,
  damping: 40,
  mass: 1.5,
};

export function GlassVideoPlayer() {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [ready, setReady] = useState(false);
  const [glReady, setGlReady] = useState(false);
  const [glFailed, setGlFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [size, setSize] = useState({ w: 192, h: 108 });

  const progress = useMotionValue(0);
  const progressPct = useTransform(progress, (v) => `${100 * v}%`);
  const barStretch = useMotionValue(0);
  const barStretchSpring = useSpring(barStretch, { stiffness: 550, damping: 35 });
  const controlsAlpha = useMotionValue(0);
  const controlsAlphaSpring = useSpring(controlsAlpha, {
    stiffness: 300,
    damping: 30,
  });

  const scale0 = useSpring(1, SKIP_SPRING);
  const scale1 = useSpring(1, TAP_SPRING);
  const scale2 = useSpring(1, SKIP_SPRING);

  const showControls =
    hovered || focused || (hasInteracted === false && ready);

  useEffect(() => {
    controlsAlpha.set(showControls ? 1 : 0);
  }, [showControls, controlsAlpha]);

  const { updateMap, render, setScales } = useVideoGlass({
    canvasRef,
    videoRef,
    size,
    playSize: PLAY_SIZE,
    skipSize: SKIP_SIZE,
    gap: GAP,
    showSkip: true,
    showBar: true,
    onReady: () => setGlReady(true),
    onFail: () => setGlFailed(true),
    barStretch: barStretchSpring,
    controlsAlpha: controlsAlphaSpring,
  });

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    const onReady = () => {
      setReady(true);
      v.play().catch(() => { });
    };
    if (v.readyState >= 2) onReady();
    v.addEventListener("loadeddata", onReady);
    return () => v.removeEventListener("loadeddata", onReady);
  }, []);

  useEffect(() => {
    if (!ready || !glReady) return;
    updateMap();
  }, [ready, glReady, size, updateMap]);

  useEffect(() => {
    if (!ready || (!glReady && !glFailed)) return;
    let raf = 0;
    const tick = () => {
      render();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, glReady, glFailed, render]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => {
      if (v.duration > 0) progress.set(v.currentTime / v.duration);
    };
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("timeupdate", onTime);
    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("timeupdate", onTime);
    };
  }, [progress, ready]);

  useEffect(() => {
    setScales([scale0.get(), scale1.get(), scale2.get()]);
    const unsubs = [
      scale0.on("change", (v) =>
        setScales([v, scale1.get(), scale2.get()]),
      ),
      scale1.on("change", (v) =>
        setScales([scale0.get(), v, scale2.get()]),
      ),
      scale2.on("change", (v) =>
        setScales([scale0.get(), scale1.get(), v]),
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [scale0, scale1, scale2, setScales]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    setHasInteracted(true);
    if (v.paused) void v.play();
    else v.pause();
  }, []);

  const skip = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v || !isFinite(v.duration)) return;
    setHasInteracted(true);
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
  }, []);

  const pressScale = (idx: number, v = 0.8) => {
    if (idx === 0) scale0.set(v);
    else if (idx === 1) scale1.set(v);
    else scale2.set(v);
  };
  const releaseScale = (idx: number) => {
    if (idx === 0) scale0.set(1);
    else if (idx === 1) scale1.set(1);
    else scale2.set(1);
  };

  const marginX = size.w > 0 ? 0.05 * size.w : 24;
  const marginY = size.w > 0 ? 0.05 * size.h : 24;
  const barH = 30;
  const barPad = 14;
  const trackW = Math.max(1, size.w - 2 * marginX - 2 * barPad);
  const barScaleX = useTransform(
    barStretchSpring,
    (v) => 1 + Math.abs(v) / trackW,
  );
  const barOrigin = useTransform(barStretchSpring, (v) => (v >= 0 ? 0 : 1));

  return (
    <div
      ref={rootRef}
      className={cls.video.player}
      style={{ width: "100%", height: "100%" }}
      onMouseEnter={() => {
        setHovered(true);
        setHasInteracted(true);
      }}
      onMouseLeave={() => setHovered(false)}
      onFocus={(e) => {
        if (
          e.target instanceof HTMLElement &&
          e.target.matches(":focus-visible")
        ) {
          setFocused(true);
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setFocused(false);
        }
      }}
    >
      <img
        src={PLACEHOLDER}
        alt="Video player demo showing a field of flowers with glass controls."
        className={cls.video.placeholder}
      />
      <video
        ref={videoRef}
        // src={VIDEO_SRC}
        loop
        muted
        autoPlay
        playsInline
        crossOrigin="anonymous"
        // className={cls.video.video}
        style={{ opacity: ready ? 1 : 0, aspectRatio: "16/9", width: "100%", height: "100%" }}
      >
        <source src={VIDEO_SRC} type="video/mp4" />
      </video>
      <canvas
        ref={canvasRef}
        className={cls.video.glCanvas}
        style={{ opacity: glReady && !glFailed ? 1 : 0 }}
      />

      <motion.div
        className={cls.video.controls}
        initial={{ opacity: 0, filter: "blur(4px)" }}
        animate={{
          opacity: showControls && (glReady || glFailed) ? 1 : 0,
          filter: showControls && (glReady || glFailed) ? "blur(0px)" : "blur(4px)",
        }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        style={{
          pointerEvents: showControls && (glReady || glFailed) ? "auto" : "none",
          gap: GAP,
        }}
      >
        <motion.button
          type="button"
          className={`${cls.video.button} ${cls.video.buttonSmall}`}
          style={{ width: SKIP_SIZE, height: SKIP_SIZE }}
          onClick={() => skip(-SKIP_SEC)}
          whileTap={{ scale: 0.8 }}
          transition={SKIP_SPRING}
          onPointerDown={() => pressScale(0)}
          onPointerUp={() => releaseScale(0)}
          onPointerCancel={() => releaseScale(0)}
          aria-label={`Rewind ${SKIP_SEC} seconds`}
        >
          <SkipBackIcon />
        </motion.button>

        <motion.button
          type="button"
          className={`${cls.video.button} ${cls.video.buttonLarge}`}
          style={{ width: PLAY_SIZE, height: PLAY_SIZE }}
          onClick={togglePlay}
          whileTap={{ scale: 0.8 }}
          transition={TAP_SPRING}
          onPointerDown={() => pressScale(1)}
          onPointerUp={() => releaseScale(1)}
          onPointerCancel={() => releaseScale(1)}
          aria-label={playing ? "Pause" : "Play"}
        >
          <AnimatePresence mode="popLayout">
            {playing ? (
              <motion.span
                key="pause"
                className={cls.video.playPauseIcon}
                initial={{ scale: 0.5, filter: "blur(2px)", opacity: 0 }}
                animate={{ scale: 1, filter: "blur(0px)", opacity: 1 }}
                exit={{ scale: 0.5, filter: "blur(2px)", opacity: 0 }}
              >
                <PauseIcon />
              </motion.span>
            ) : (
              <motion.span
                key="play"
                className={cls.video.playPauseIcon}
                initial={{ scale: 0.5, filter: "blur(2px)", opacity: 0 }}
                animate={{ scale: 1, filter: "blur(0px)", opacity: 1 }}
                exit={{ scale: 0.5, filter: "blur(2px)", opacity: 0 }}
              >
                <PlayIcon />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        <motion.button
          type="button"
          className={`${cls.video.button} ${cls.video.buttonSmall}`}
          style={{ width: SKIP_SIZE, height: SKIP_SIZE }}
          onClick={() => skip(SKIP_SEC)}
          whileTap={{ scale: 0.8 }}
          transition={SKIP_SPRING}
          onPointerDown={() => pressScale(2)}
          onPointerUp={() => releaseScale(2)}
          onPointerCancel={() => releaseScale(2)}
          aria-label={`Forward ${SKIP_SEC} seconds`}
        >
          <SkipForwardIcon />
        </motion.button>

        <motion.div
          className={cls.video.barControls}
          style={{
            bottom: marginY,
            left: marginX,
            right: marginX,
            height: barH,
            paddingLeft: barPad,
            paddingRight: barPad,
            scaleX: barScaleX,
            originX: barOrigin,
          }}
          role="slider"
          aria-label="Seek"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.get() * 100)}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            const seek = (clientX: number) => {
              const v = videoRef.current;
              const root = rootRef.current;
              if (!v || !root || !isFinite(v.duration)) return;
              const rect = root.getBoundingClientRect();
              const x0 = rect.left + marginX + barPad;
              const w = rect.width - 2 * marginX - 2 * barPad;
              const t = Math.max(0, Math.min(1, (clientX - x0) / w));
              v.currentTime = t * v.duration;
              progress.set(t);
            };
            seek(e.clientX);
            const move = (ev: PointerEvent) => seek(ev.clientX);
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
        >
          <div className={cls.video.barTrack}>
            <motion.div
              className={cls.video.barProgress}
              style={{ width: progressPct }}
            />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
