import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
const bundleOnly = process.env.VITEST_BUNDLE === "1";

function markReactBundle(): Plugin {
  return {
    name: "mark-react-bundle",
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== "chunk" || !item.fileName.endsWith(".js")) continue;
        const code = item.code.replace(/<\/script/gi, "<\\/script");
        item.code = "/*work-space-react*/\n" + code;
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), markReactBundle()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    outDir: resolve(import.meta.dirname, "../Resources/react"),
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: false,
    assetsDir: "",
    // macOS 14 ships Safari 17. Keep the IIFE inside that engine.
    target: "safari17",
    modulePreload: false,
    lib: {
      entry: resolve(import.meta.dirname, "src/main.tsx"),
      name: "WorkspaceReact",
      formats: ["iife"],
      fileName: () => "workspace-react.js",
    },
    rollupOptions: {
      external: [],
      output: {
        assetFileNames: "workspace-react[extname]",
      },
    },
  },
  test: {
    environment: "node",
    include: bundleOnly ? ["src/bundle-gate.test.ts"] : ["src/**/*.test.ts", "src/**/*.test.tsx"],
    exclude: bundleOnly ? [] : ["src/bundle-gate.test.ts"],
  },
});
