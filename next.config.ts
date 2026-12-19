import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // `page.dev.tsx` files (the component storyboard) are routes in development
  // only: a production build keeps the default extensions and skips them.
  ...(process.env.NODE_ENV === "development" && {
    pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"],
  }),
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
    serverActions: {
      bodySizeLimit: "50mb",
    },
  },
};

export default nextConfig;
