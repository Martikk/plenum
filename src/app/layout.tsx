import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "@/components/site/entry";

export const metadata: Metadata = {
  title: "Drevark — Service and project management for HVAC, plumbing and electrical contractors",
  description: "Dispatch, quotes, work orders and invoice review in one place.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Drevark", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#10243b" }, { media: "(prefers-color-scheme: dark)", color: "#111519" }],
};

const themeScript = `try{if(location.pathname==='/'&&(['app.drevark.com','allied.drevark.com'].includes(location.hostname)||localStorage.getItem('plenum-token')||localStorage.getItem('plenum-refresh')))document.documentElement.setAttribute('data-workspace','');var m=localStorage.getItem('plenum-theme');if(m&&m!=='system')document.documentElement.setAttribute('data-theme',m)}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      {/* No explicit <head>: Next builds it, so React doesn't compare it node by node with what the host serves
          (Netlify inserts a comment there). The theme script runs first thing in <body>, before anything paints. */}
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
