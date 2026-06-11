import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aave Glass Demo",
  description: "Interactive demo of Aave Glass refraction effects",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
