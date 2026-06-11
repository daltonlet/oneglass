"use client";

import Link from "next/link";
import { GlassSlider } from "@/components/showcase/GlassSlider";
import { GlassSwitch } from "@/components/showcase/GlassSwitch";
import { GlassToggleGroup } from "@/components/showcase/GlassToggleGroup";
import { GlassVideoPlayer } from "@/components/showcase/GlassVideoPlayer";
import { ShowcaseDemoFrame } from "@/components/showcase/ShowcaseDemoFrame";
import { cls } from "@/components/showcase/classes";
import { useState } from "react";

export default function ShowcasePage() {
  const [switchOn, setSwitchOn] = useState(true);
  const [slider, setSlider] = useState(50);
  const [toggle, setToggle] = useState<"hubs" | "spokes" | "reserves">(
    "hubs",
  );

  return (
    <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px 20px 80px" }}>
      <div style={{ marginBottom: 32 }}>
        <Link
          href="/"
          style={{ fontSize: 13, color: "var(--fg-3)", textDecoration: "none" }}
        >
          ← Back
        </Link>
        <h1
          style={{
            margin: "12px 0 6px",
            fontSize: 28,
            fontWeight: 500,
            color: "var(--fg-1)",
          }}
        >
          Component showcase
        </h1>
        <p style={{ margin: 0, color: "var(--fg-3)", fontSize: 14 }}>
          Faithful ports of the Aave Design glass primitives — each demo uses
          the reference stage, CSS, and lens configuration from index.html.
        </p>
      </div>

      <ShowcaseDemoFrame borderRadius={25}>
        <GlassSwitch checked={switchOn} onChange={setSwitchOn} />
      </ShowcaseDemoFrame>

      <ShowcaseDemoFrame borderRadius={23.3}>
        <GlassSlider value={slider} onChange={setSlider} />
      </ShowcaseDemoFrame>

      <ShowcaseDemoFrame borderRadius={25}>
        <GlassToggleGroup selected={toggle} onChange={setToggle} />
      </ShowcaseDemoFrame>

      <ShowcaseDemoFrame
        borderRadius={12}
        contentClassName={cls.videoContainer}
        fullBleed
      >
        <GlassVideoPlayer />
      </ShowcaseDemoFrame>
    </main>
  );
}
