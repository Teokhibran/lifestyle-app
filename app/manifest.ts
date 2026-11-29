import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lifestyle",
    short_name: "Lifestyle",
    description: "Food, training, groceries and budget.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#F4F5FA",
    theme_color: "#6D28D9",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
