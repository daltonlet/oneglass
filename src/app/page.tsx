import Link from "next/link";

export default function HomePage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        padding: 32,
        userSelect: "none",
      }}
    >
      <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0 }}>Aave Glass Demo</h1>
      <p
        style={{
          maxWidth: 480,
          textAlign: "center",
          color: "var(--fg-3)",
          lineHeight: 1.5,
          margin: 0,
        }}
      >
        Drag glass lenses over a live image to observe SVG displacement refraction,
        including Safari-specific filter pooling and ID versioning.
      </p>
      <nav style={{ display: "flex", gap: 16 }}>
        <Link
          href="/single"
          style={{
            padding: "12px 24px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.1)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Single lens
        </Link>
        <Link
          href="/multi"
          style={{
            padding: "12px 24px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.1)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Multi lens
        </Link>
        <Link
          href="/showcase"
          style={{
            padding: "12px 24px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.1)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Components
        </Link>
        <Link
          href="/navbar"
          style={{
            padding: "12px 24px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.1)",
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Navbar
        </Link>
      </nav>
    </main>
  );
}
