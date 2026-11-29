import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lifestyle",
    short_name: "Lifestyle",
    description: "Food, training, groceries and budget.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#0B0D1A",
    theme_color: "#0B0D1A",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
