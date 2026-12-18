"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";

const Workspace = dynamic(() => import("../shell").then((m) => m.Shell));
const subscribe = () => () => {};
const publicBuild = () => !!process.env.NEXT_PUBLIC_API_URL;

// Static export shares one index between the website and the installed app.
// Keep existing signed-in sessions and queued work on their original origin.
function isVisitor() {
  if (!publicBuild() || /^(app|allied)\.drevark\.com$/.test(location.hostname))
    return false;
  try {
    return !(
      localStorage.getItem("plenum-token") ||
      localStorage.getItem("plenum-refresh")
    );
  } catch {
    return true;
  }
}

export function useVisitor() {
  return useSyncExternalStore(subscribe, isVisitor, publicBuild);
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const visitor = useVisitor();
  if ((path === "/" && visitor) || path === "/pricing" || path === "/features")
    return children;
  return <Workspace>{children}</Workspace>;
}
