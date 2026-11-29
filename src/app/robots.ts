import type { MetadataRoute } from "next";

// Hidden from search engines until the official launch. To open it later:
// set HIDE_FROM_SEARCH to false here and in layout.tsx (metadata.robots).
export const HIDE_FROM_SEARCH = true;

export default function robots(): MetadataRoute.Robots {
  return HIDE_FROM_SEARCH ? { rules: { userAgent: "*", disallow: "/" } } : { rules: { userAgent: "*", allow: "/" } };
}
