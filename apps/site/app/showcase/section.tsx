import type { ReactNode } from 'react';

/** A showcase section: eyebrow, title and lede, then its demos. */
export function Section({
  id,
  eyebrow,
  title,
  lede,
  children,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="sc-section">
      <header className="sc-heading">
        <p className="sc-eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        {lede && <p className="sc-lede">{lede}</p>}
      </header>
      {children}
    </section>
  );
}

/** A smaller heading inside a section. */
export function Subhead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="sc-subhead">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </header>
  );
}
