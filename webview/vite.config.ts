/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  plugins: [react(), viteSingleFile()],
  // Dev server only: let the harness load schemas exported to ../build (?schemaUrl=/@fs/...).
  server: { fs: { allow: [".."] } },
  build: {
    // vite-plugin-singlefile inlines all JS/CSS into a single index.html
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    css: false,
  },
});
