import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fully client-side app: the build writes static HTML into `out/` for Netlify.
  output: "export",
};

export default nextConfig;
