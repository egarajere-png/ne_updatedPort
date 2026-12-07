import { defineConfig } from "vite";
import { cpSync } from "node:fs";
import { resolve } from "node:path";

const copyConfiguredAssets = {
  name: "copy-configured-assets",
  apply: "build",
  closeBundle() {
    cpSync(resolve("assets"), resolve("dist/assets"), { recursive: true });
  },
};

export default defineConfig({o
  plugins: [copyConfiguredAssets],
  server: {
    open: true,
  },
});
