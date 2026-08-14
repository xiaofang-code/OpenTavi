import { homedir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vite";
import { createWebApp } from "./src/host.ts";

export default defineConfig({
  build: {
    // tsc -b already emits JS into dist/; keep the Vite UI bundle separate.
    outDir: "ui",
    emptyOutDir: true,
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  plugins: [
    {
      name: "opentavi-host",
      async configureServer(server) {
        const app = await createWebApp({
          homeDir: process.env.OPENTAVI_HOME ?? join(homedir(), ".opentavi"),
        });
        server.middlewares.use((req, res, next) => {
          void app.handle(req, res).then((handled) => {
            if (!handled) next();
          });
        });
      },
    },
  ],
});
