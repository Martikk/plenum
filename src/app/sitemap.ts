import type { MetadataRoute } from "next";
export const dynamic = "force-static";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "features", "pricing"].map((path) => ({
    url: "https://drevark.com/" + path,
  }));
}
