import { fileURLToPath } from "node:url";
import preact from "@preact/preset-vite";
import { defineConfig, type Plugin } from "vite";

// Three pages: the app at /app, the spend screen at /spend, and the landing page,
// which the service serves at / (services/api/src/app.ts).
const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The landing sends an old link to a study, /#<study>, on to the app before it
// paints: public/deeplink.js, put in the landing's head here, ahead of its styles.
const deepLinks: Plugin = {
  name: "deep-links",
  transformIndexHtml: {
    order: "pre",
    handler(_html, { filename }) {
      if (filename === page("landing/index.html")) return [{ tag: "script", attrs: { src: "/deeplink.js" }, injectTo: "head" }];
    },
  },
};

export default defineConfig({
  plugins: [preact(), deepLinks],
  build: {
    sourcemap: true,
    target: "es2022",
    rollupOptions: { input: { app: page("app/index.html"), spend: page("spend/index.html"), landing: page("landing/index.html") } },
  },
  server: { proxy: { "/v1": "http://127.0.0.1:4100" } },
});
