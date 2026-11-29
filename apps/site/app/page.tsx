import Link from 'next/link';

const demos = [
  { href: '/navbar', title: 'Document navbar', note: 'A fixed glass bar over a long page, with the tuner.' },
  { href: '/tab-bar', title: 'Tab bar', note: 'A floating tab bar whose lens follows the finger.' },
  { href: '/tab-bar?scroller', title: 'Tab bar in a scroll container', note: 'The same app shell scrolling an element.' },
  { href: '/studies', title: 'Refraction study', note: 'A draggable lens, a scroll panel and glass controls.' },
];

export default function Home() {
  return (
    <div className="site-home">
      <main>
        <h1>OneGlass</h1>
        <p>Liquid glass for the web. Each demo is a client-side navigation away; the engine carries over.</p>
        <ul>
          {demos.map((demo) => (
            <li key={demo.href}>
              <Link href={demo.href}>
                {demo.title}
                <small>{demo.note}</small>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
