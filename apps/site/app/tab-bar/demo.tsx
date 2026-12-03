'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Glass, GlassScroller, GlassTabBar } from 'oneglass/react';
import { sections } from '../../../../playground/tabbar-content';
import { ridaClear } from '../../../../playground/rida-clear';

const material = { ...ridaClear, radius: 999 };
const items = sections.map(({ label, icon }) => ({ label, icon }));

/**
 * The tab bar demo as an app would write it. With `scroller`, the content scrolls in a
 * full-screen GlassScroller and both fixed bars follow it instead of the page.
 */
export function TabBarDemo({ scroller }: { scroller: boolean }) {
  const [selected, setSelected] = useState(0);
  const content = (
    <>
      <div className="tab-demo-header">
        <p>
          Press and hold a tab, then drag. {scroller ? 'This page scrolls inside an element.' : 'This page scrolls the document.'}{' '}
          <Link href={scroller ? '/tab-bar' : '/tab-bar?scroller'}>{scroller ? 'Scroll the page' : 'Scroll an element'}</Link>
          {' · '}
          <Link href="/">All demos</Link>
        </p>
      </div>
      <main className="feed" id="feed" dangerouslySetInnerHTML={{ __html: sections[selected].render() }} />
    </>
  );
  return (
    <div className="tab-demo">
      <Glass as="header" className="tab-top" id="topbar" material={material}>
        <h1 id="section-title">{sections[selected].label}</h1>
      </Glass>
      {scroller ? <GlassScroller className="app-scroller">{content}</GlassScroller> : content}
      <GlassTabBar
        id="tabbar"
        className="tab-bar"
        label="Sections"
        items={items}
        material={material}
        selectedInk="#0a6cff"
        selected={selected}
        onChange={setSelected}
      />
    </div>
  );
}
