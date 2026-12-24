import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `page.dev.tsx` files (the component storyboard) are routes in development
  // only: a production build keeps the default extensions and skips them.
  ...(process.env.NODE_ENV === "development" && {
    pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"],
  }),
  // The video presentations are a static page outside the app flow.
  rewrites: async () => [
    { source: "/presentazione", destination: "/presentazione.html" },
  ],
  images: {
    unoptimized: true,
  },
  cacheComponents: true,
  // Prefetch the static App Shell of each route (Next.js 16.3+).
  // Will become the default (and the option removed) in the next major.
  partialPrefetching: true,
  reactCompiler: true,
  typedRoutes: true,
  experimental: {
    // `instant()` of the end-to-end tests. Only `pnpm test:e2e` sets it: a
    // public deployment never exposes it.
    exposeTestingApiInProductionBuild: process.env.EXPOSE_TESTING_API === "1",
    serverActions: {
      // Vercel's own limit: a larger request never reaches the app there
      bodySizeLimit: "4.5mb",
    },
  },
};

export default nextConfig;
