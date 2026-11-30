import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // Build stamp sent with error reports, so a problem can be tied to a deploy.
  env: { NEXT_PUBLIC_BUILD: new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "") },
};

export default nextConfig;
