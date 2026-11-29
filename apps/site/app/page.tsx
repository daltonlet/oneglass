import Link from 'next/link';
import { Glass } from 'oneglass/react';

const start = [
  { href: '/showcase', title: 'Showcase', note: 'Every component and hook, a material lab, and the code for each.' },
  { href: '/sandbox', title: 'Sandbox', note: 'One short file to edit in your IDE. Save and the glass updates.' },
];
const engine = [
  { href: '/navbar', title: 'Document navbar', note: 'A fixed glass bar over a long page, with the tuner.' },
  { href: '/tab-bar', title: 'Tab bar', note: 'A floating tab bar whose lens follows the finger.' },
  { href: '/tab-bar?scroller', title: 'Tab bar in a scroll container', note: 'The same app shell scrolling an element.' },
  { href: '/studies', title: 'Refraction study', note: 'A draggable lens, a scroll panel and glass controls.' },
];

function Demos({ items }: { items: typeof start }) {
  return (
    <ul>
      {items.map((demo) => (
        // A client component rendered from this server page: the markup is server-rendered and the
        // glass attaches after hydration.
        <Glass as="li" key={demo.href} preset="liquid" material={{ radius: 20 }}>
          <Link href={demo.href}>
            {demo.title}
            <small>{demo.note}</small>
          </Link>
        </Glass>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <div className="site-home">
      <div className="home-rules" aria-hidden="true" />
      <main>
        <h1>OneGlass</h1>
        <p>Liquid glass for React and the web. Every page here is a client-side navigation away; the engine carries over.</p>
        <Demos items={start} />
        <h2>Engine demos</h2>
        <Demos items={engine} />
      </main>
    </div>
  );
}
