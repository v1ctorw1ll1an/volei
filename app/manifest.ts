import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/settings";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { clubName } = await getSettings();
  return {
    name: clubName,
    short_name: clubName.length > 12 ? "Vôlei" : clubName,
    description: "Grupos do vôlei: lista de quem vai, divisão do valor e caixa do grupo.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1d232a",
    theme_color: "#4f46e5",
    categories: ["sports", "social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Organizar vôlei", url: "/eventos/novo", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
