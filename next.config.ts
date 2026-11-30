import type { NextConfig } from "next";

// GitHub Pages project site: https://verma-ro.github.io/felt-theory/
const basePath = "/felt-theory";

const nextConfig: NextConfig = {
  // Fully client-side app: the build writes static HTML into `out/`.
  output: "export",
  basePath,
  assetPrefix: basePath,
  // Directory indexes so /odds, /practice, and /play resolve on GitHub Pages.
  trailingSlash: true,
};

export default nextConfig;
