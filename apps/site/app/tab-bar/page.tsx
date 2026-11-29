import type { Metadata } from 'next';
import { TabBarDemo } from './demo';
import 'oneglass/controls.css';
import '../../../../playground/navbar.css';
import '../../../../playground/tabbar.css';

export const metadata: Metadata = { title: 'Glass studies · Tab bar' };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const query = await searchParams;
  return <TabBarDemo scroller={'scroller' in query} />;
}
