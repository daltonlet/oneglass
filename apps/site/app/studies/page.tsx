import type { Metadata } from 'next';
import { CompositorLab } from './workbench';
import '../../../../playground/lab.css';
import 'oneglass/controls.css';

export const metadata: Metadata = { title: 'Glass studies · Refraction study' };
export default function Page() {
  return <CompositorLab />;
}
