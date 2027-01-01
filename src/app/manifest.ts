import type { MetadataRoute } from "next";
import { brand, theme } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name,
    short_name: brand.name,
    description: brand.description,
    start_url: "/",
    display: "standalone",
    background_color: theme.light.page,
    theme_color: theme.light.sign,
    shortcuts: [
      { name: "Add a fill-up", url: "/?view=log&add=1" },
      { name: "Trip cost and tools", url: "/?view=tools" },
    ],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
