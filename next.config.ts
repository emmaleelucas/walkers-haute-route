import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The route explorer lives at /explore. The site root, the old journey page and the explorer's earlier addresses
  // (/scroll, /explore/scroll: the scroll story, gone as on the Lofoten site; /playback) go there (temporary redirects).
  async redirects() {
    return [
      { source: "/", destination: "/explore", permanent: false },
      { source: "/journey", destination: "/explore", permanent: false },
      { source: "/scroll", destination: "/explore", permanent: false },
      { source: "/explore/scroll", destination: "/explore", permanent: false },
      { source: "/playback", destination: "/explore/flyover", permanent: false },
      { source: "/explore/playback", destination: "/explore/flyover", permanent: false },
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
