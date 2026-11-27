import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
const proxy = {
  "/api": process.env.API_PROXY_TARGET || "http://127.0.0.1:8765",
};
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["seal.svg"],
      manifest: {
        name: "ReLearn — رحلة استعادة المعرفة",
        short_name: "ReLearn",
        description: "تعلم دون انقطاع",
        theme_color: "#7958AF",
        background_color: "#F8F3EB",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/seal.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
      },
    }),
  ],
  server: { proxy },
  preview: { proxy },
});
