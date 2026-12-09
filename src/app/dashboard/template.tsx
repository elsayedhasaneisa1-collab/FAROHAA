import type { ReactNode } from "react";

// Animates only the dashboard content area so the sidebar stays still.
export default function DashboardTemplate({ children }: { children: ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
