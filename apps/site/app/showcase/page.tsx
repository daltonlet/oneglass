import type { Metadata } from 'next';
import { Showcase } from './showcase';
import 'oneglass/controls.css';
import './showcase.css';

export const metadata: Metadata = {
  title: 'OneGlass · Showcase',
  description: 'Every OneGlass React component and hook, with the code for each.',
};

export default function Page() {
  return <Showcase />;
}
