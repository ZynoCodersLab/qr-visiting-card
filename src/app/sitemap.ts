import type { MetadataRoute } from "next";
import { getAbsoluteUrl } from "@/lib/site-config";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const homeUrl = getAbsoluteUrl("/");
  if (!homeUrl) {
    return [];
  }

  return [
    {
      url: homeUrl,
    },
  ];
}
