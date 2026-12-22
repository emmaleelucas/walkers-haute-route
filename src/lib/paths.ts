/** The site's pages. Everything lives under /explore, as on the Lofoten site; / redirects there (next.config.ts). */
export const PAGES = {
  explore: "/explore",
  /** The 3D flyover along the route (it was called Playback on the Lofoten site). */
  flyover: "/explore/flyover",
} as const;

/**
 * Public files (geo data, images). next/link adds a Next `basePath` by itself,
 * but image src and fetch() URLs don't, so they go through here.
 */
export function assetPath(p: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return `${base}${p.startsWith("/") ? p : `/${p}`}`;
}
