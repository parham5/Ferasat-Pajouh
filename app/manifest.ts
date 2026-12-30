import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ferasat Pajouh Language Academy",
    short_name: "Ferasat Pajouh",
    description: "English and Istanbul Turkish language academy in Tabriz",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f3ea",
    theme_color: "#ff6b00",
    orientation: "portrait",
    scope: "/",
    lang: "fa",
    dir: "rtl",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable"
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      },
      {
        src: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "any"
      }
    ],
    shortcuts: [
      {
        name: "Student Portal",
        short_name: "Student Portal",
        url: "/student",
        description: "Student portal dashboard",
        icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192" }]
      },
      {
        name: "Teacher Portal",
        short_name: "Teacher Portal",
        url: "/teacher",
        description: "Teacher portal dashboard",
        icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192" }]
      },
      {
        name: "Admin Portal",
        short_name: "Admin Portal",
        url: "/admin",
        description: "Admin portal dashboard",
        icons: [{ src: "/icons/icon-192x192.png", sizes: "192x192" }]
      }
    ],
    related_applications: [],
    prefer_related_applications: false
  };
}
