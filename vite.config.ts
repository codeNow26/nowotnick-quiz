import { defineConfig } from "vite";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ command }) => {
  // One ID for the entire multi-environment production build, including SSR.
  const buildId = command === "build" ? (process.env.QUIZ_INTERNAL_BUILD_ID ||= randomUUID()) : "";
  if (buildId) {
    writeFileSync(resolve("public", "app-version.json"), JSON.stringify({ version: buildId }) + "\n");
  }
  return {
  define: { "import.meta.env.VITE_APP_BUILD_ID": JSON.stringify(buildId) },
  plugins: [
    tanstackStart({
      server: {
        entry: "server",
      },
    }),
   nitro({
  preset: "vercel",
}),
    viteReact(),
    tailwindcss(),
    tsConfigPaths(),
  ],

  resolve: {
    alias: {
      "@": "/src",
    },
    dedupe: ["react", "react-dom", "@tanstack/react-router"],
  },
  };
});