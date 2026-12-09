import type { ReactNode } from "react";

// Re-mounts on every top-level navigation, replaying the page-enter transition.
export default function RootTemplate({ children }: { children: ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
