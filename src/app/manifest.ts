import type { MetadataRoute } from "next";
import { brand, theme } from "@/config/brand";
import { withBase } from "@/lib/base-path";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name,
    short_name: brand.name,
    description: brand.description,
    start_url: withBase("/"),
    display: "standalone",
    background_color: theme.light.page,
    theme_color: theme.light.sign,
    shortcuts: [
      { name: "Add a fill-up", url: withBase("/?view=log&add=1") },
      { name: "Trip cost and tools", url: withBase("/?view=tools") },
    ],
    icons: [
      { src: withBase("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: withBase("/icon-512.png"), sizes: "512x512", type: "image/png" },
      { src: withBase("/icon-maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
