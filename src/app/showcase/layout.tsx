import "@/styles/showcase.css";
import type { ReactNode } from "react";

export default function ShowcaseLayout({ children }: { children: ReactNode }) {
  return (
    <div className="light local-theme-light" style={{ minHeight: "100vh" }}>
      {children}
    </div>
  );
}
