import type { Metadata, Viewport } from 'next';
import { GlassProvider } from 'oneglass/react';
import './globals.css';

export const metadata: Metadata = {
  title: 'OneGlass',
  description: 'Liquid glass for the web: WebGL refraction over live DOM, in step with native scrolling.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {/* In the root layout, the engine outlives client-side navigations between pages. */}
        <GlassProvider>{children}</GlassProvider>
      </body>
    </html>
  );
}
