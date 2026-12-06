import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/main.ts"],
  format: "esm",
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  dts: false,
  // Workspace packages ship TypeScript source, so they are bundled in;
  // npm dependencies stay external and are installed alongside.
  deps: { alwaysBundle: [/^@card-32\//] },
});
