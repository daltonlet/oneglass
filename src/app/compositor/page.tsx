import type { Metadata } from 'next';
import { DocumentNavbar } from './navbar';
import { publication } from '../../../playground/publication.mjs';
import '../../../playground/navbar.css';
export const metadata: Metadata = { title: 'Glass studies · Document navbar' };
export default function Page() {
  return (
    <div className="glass-publication">
      <DocumentNavbar />
      <main
        id="document"
        className="publication-main"
        dangerouslySetInnerHTML={{ __html: publication('/compositor/studies') }}
      />
    </div>
  );
}
