import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig, type Plugin } from "vitest/config";

/** Gives a picture import the shape Next gives it, so `placeholder="blur"` works in tests. */
const pictureImports: Plugin = {
  name: "picture-imports",
  enforce: "pre",
  load(id) {
    if (!/\.(jpg|webp)$/.test(id)) return;
    const src = `/${id.split("/").pop()}`;
    return `export default ${JSON.stringify({ src, width: 1600, height: 1000, blurDataURL: "data:image/png;base64,AAAA" })};`;
  },
};

export default defineConfig({
  plugins: [pictureImports, react(), tsconfigPaths()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    globals: false,
  },
});
