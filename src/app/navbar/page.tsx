"use client";

import Link from "next/link";
import { useRef } from "react";
import { FixedNavbar, General } from "@/lib/aave-glass";
import type { LensParams } from "@/lib/aave-glass";
import styles from "./navbar.module.css";

const NAV_TOP = 18;
const NAV_HEIGHT = 74;

const METRICS = [
  { value: "24.8k", label: "Words archived" },
  { value: "08", label: "Field reports" },
  { value: "91%", label: "Reader retention" },
  { value: "4.2", label: "Avg. scroll depth" },
] as const;

const SECTIONS = [
  {
    id: "overview",
    kicker: "Field Notes 01",
    title: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
    aside:
      "Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere cubilia curae; sed a risus id nulla dapibus rhoncus.",
    paragraphs: [
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Vivamus gravida, justo at luctus luctus, metus velit feugiat lectus, vitae pulvinar mauris risus quis purus. Integer facilisis nisi ut sem aliquet, a malesuada lorem feugiat.",
      "Maecenas elementum, turpis vel eleifend pellentesque, nunc lorem tincidunt nibh, non vehicula nisl lectus at metus. In porttitor dictum sapien, eu dignissim justo condimentum non. Suspendisse potenti.",
      "Curabitur faucibus urna ut magna tincidunt, sed malesuada nibh accumsan. Nullam a ultrices sapien. Integer lobortis, libero sed volutpat iaculis, nunc massa sagittis risus, quis tristique leo leo vitae lorem.",
    ],
  },
  {
    id: "research",
    kicker: "Field Notes 02",
    title: "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
    aside:
      "Morbi congue mauris vel lacus consequat, ac tempor enim aliquam. Aenean vitae mi volutpat, egestas lacus non, tempor odio.",
    paragraphs: [
      "Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium. Praesent varius leo eget erat feugiat, vitae semper nibh dictum. Donec vulputate, arcu in scelerisque efficitur, mauris nisi viverra erat, in molestie justo magna a neque.",
      "Aliquam erat volutpat. Pellentesque habitant morbi tristique senectus et netus et malesuada fames ac turpis egestas. Donec sed sem venenatis, consequat urna in, tempor nibh. Etiam porttitor turpis at nunc suscipit, vitae congue mi hendrerit.",
      "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Quisque tristique dictum aliquet. Duis fringilla dui et elit convallis tempus.",
    ],
  },
  {
    id: "metrics",
    kicker: "Field Notes 03",
    title: "Ut enim ad minim veniam, quis nostrud exercitation ullamco.",
    aside:
      "Nam blandit, ipsum vitae sagittis egestas, urna erat cursus mi, nec aliquet magna risus eget nibh. Integer ac tempus ipsum.",
    paragraphs: [
      "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Cras at efficitur eros. Nulla facilisi. Integer mattis posuere est, et posuere lorem varius vitae.",
      "Nam bibendum rutrum tortor, nec eleifend arcu laoreet quis. Sed et arcu lacinia, egestas tortor sed, consequat augue. Donec ullamcorper dolor a pulvinar dictum.",
      "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum. Vestibulum fermentum posuere cursus. Nunc tincidunt aliquet felis, ut aliquet libero tincidunt et.",
    ],
  },
  {
    id: "appendix",
    kicker: "Field Notes 04",
    title: "Quis autem vel eum iure reprehenderit qui in ea voluptate.",
    aside:
      "Fusce sed velit eget ipsum fermentum malesuada. Integer luctus enim sit amet sem pellentesque, ut ultrices neque feugiat.",
    paragraphs: [
      "At vero eos et accusamus et iusto odio dignissimos ducimus qui blanditiis praesentium. Nunc pulvinar sem vel enim laoreet, non faucibus arcu ultrices. Integer vel erat velit.",
      "Temporibus autem quibusdam et aut officiis debitis aut rerum necessitatibus saepe eveniet. Sed ut massa vel lectus vulputate hendrerit. Duis tempor justo et ipsum faucibus, quis mattis purus fermentum.",
      "Itaque earum rerum hic tenetur a sapiente delectus, ut aut reiciendis voluptatibus maiores alias consequatur. Nam et nisl quis mauris malesuada feugiat. Donec dictum risus eu dui lobortis, sit amet convallis velit tristique.",
    ],
  },
] as const;

const BASE_NAV_LENS: LensParams = {
  mapSize: 512,
  depth: 11,
  chromaAmount: 1.12,
  scaleX: 0.75,
  scaleY: 0.75,
  sdfBoundary: true,
  edgeFalloff: true,
  domeDepth: 2,
  splayAmount: 0,
  blurAmount: 4,
  brightness: 0.02,
  specularStrength: 2.15,
  specularRotation: 24,
  glowStrength: 20.4,
  glowSpread: 20.55,
  glowExponent: 2.7,
  edgeStrength: 2.2,
  edgeWidth: 100,
  edgeExponent: 4.2,
  borderColor: "rgba(255,255,255,0.5)",
  borderWidth: 0.5,
  borderOpacity: 0.5,
  borderRadius: 1000,
  edgeShadow: "0 18px 50px rgba(4, 10, 22, 0.2)",
  edgeInsetShadow: "0 1px 0 rgba(255,255,255,0.2)",
  restEdgeShadow: "0 14px 32px rgba(4, 10, 22, 0.2)",
};

function SampleDocument({
  registerSection,
}: {
  registerSection?: (id: string) => (node: HTMLElement | null) => void;
}) {
  return (
    <article className={styles.document}>
      <section className={styles.hero}>
        <div className={styles.heroHeader}>
          <span className={styles.eyebrow}>Sample Scroll Viewport</span>
          <h1 className={styles.heroTitle}>
            A fixed glass navbar bending a living editorial page.
          </h1>
          <p className={styles.heroLead}>
            Lorem ipsum dolor sit amet, consectetur adipiscing elit. This page is
            intentionally long so the bar can stay pinned while the document
            slips underneath it.
          </p>
        </div>

        <div className={styles.heroGrid}>
          <div className={styles.heroPanel}>
            <span className={styles.panelKicker}>Issue No. 08</span>
            <p className={styles.panelCopy}>
              A quiet reading surface, warm gradients, and a single refractive
              object that behaves like a polished slab of glass rather than a
              generic frosted header.
            </p>
          </div>
          <div className={styles.heroPanelAlt}>
            <span className={styles.panelLabel}>Editorial System</span>
            <div className={styles.panelLines}>
              <span />
              <span />
              <span />
            </div>
          </div>
        </div>
      </section>

      <section className={styles.metricStrip}>
        {METRICS.map((metric) => (
          <div key={metric.label} className={styles.metricCard}>
            <span className={styles.metricValue}>{metric.value}</span>
            <span className={styles.metricLabel}>{metric.label}</span>
          </div>
        ))}
      </section>

      {SECTIONS.map((section, index) => (
        <section
          key={section.id}
          ref={registerSection?.(section.id)}
          className={styles.section}
        >
          <div className={styles.sectionHeader}>
            <span className={styles.sectionIndex}>
              {String(index + 1).padStart(2, "0")}
            </span>
            <div>
              <span className={styles.eyebrow}>{section.kicker}</span>
              <h2 className={styles.sectionTitle}>{section.title}</h2>
            </div>
          </div>

          <div className={styles.sectionGrid}>
            <div className={styles.copyColumn}>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className={styles.paragraph}>
                  {paragraph}
                </p>
              ))}
            </div>
            <aside className={styles.asideCard}>
              <span className={styles.asideLabel}>Margin Note</span>
              <p className={styles.asideCopy}>{section.aside}</p>
            </aside>
          </div>
        </section>
      ))}

      <section className={styles.footerBand}>
        <span className={styles.eyebrow}>Closing Note</span>
        <p className={styles.footerCopy}>
          Lorem ipsum dolor sit amet, consectetur adipiscing elit. Pellentesque
          porttitor viverra augue, sed posuere lacus fermentum at. Integer ut
          neque ac lorem hendrerit pretium quis non nunc.
        </p>
      </section>
    </article>
  );
}

export default function NavbarDemoPage() {
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const goTo = (id: string) => {
    sectionRefs.current[id]?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const registerSection = (id: string) => (node: HTMLElement | null) => {
    sectionRefs.current[id] = node;
  };

  return (
    <General.Provider>
      <div className={styles.page}>
        <div className={styles.ambient} />

        <FixedNavbar
          top={NAV_TOP}
          width="var(--page-width)"
          height={NAV_HEIGHT}
          lens={BASE_NAV_LENS}
          surfaceClassName={styles.navMeasure}
          contentClassName={styles.navContent}
          tintColor="black"
          tintOpacity={0.25}
          tintBlur={2}
          shadowOpacity={1}
          restShadowOpacity={1}
          zIndex={10}
          filterResolution={1}
        >
          <div className={styles.brandStack}>
            <Link href="/" className={styles.brandBack}>
              Back
            </Link>
            <div>
              <span className={styles.brandEyebrow}>Aave Glass</span>
              <span className={styles.brandTitle}>Fixed Navbar Study</span>
            </div>
          </div>

          <div className={styles.navLinks}>
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                className={styles.navButton}
                onClick={() => goTo(section.id)}
              >
                {section.id}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={styles.cta}
            onClick={() => goTo("appendix")}
          >
            Read to end
          </button>
        </FixedNavbar>

        <General.RefractionTarget allowBleed={false} className={styles.viewportTarget}>
          <General.ScrollRoot className={styles.viewport}>
            <SampleDocument registerSection={registerSection} />
          </General.ScrollRoot>
        </General.RefractionTarget>
      </div>
    </General.Provider>
  );
}
