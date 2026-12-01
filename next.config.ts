import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The route explorer lives at /explore, as on the Lofoten site. The site root, the old journey page and the
  // explorer's first addresses (/scroll, /playback) go there (temporary redirects, like Lofoten's).
  async redirects() {
    return [
      { source: "/", destination: "/explore", permanent: false },
      { source: "/journey", destination: "/explore", permanent: false },
      { source: "/scroll", destination: "/explore/scroll", permanent: false },
      { source: "/playback", destination: "/explore/playback", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
