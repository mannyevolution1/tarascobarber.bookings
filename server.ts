import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import type { ApiRequest, ApiResponse } from "./api/_lib/http.js";
import availabilityHandler from "./api/availability.js";
import bookingsHandler from "./api/bookings.js";
import adminHandler from "./api/admin.js";
import servicesHandler from "./api/services.js";
import settingsHandler from "./api/settings.js";
import customersHandler from "./api/customers.js";
import transactionsHandler from "./api/transactions.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "2mb" }));

  // Mount Vercel-compatible API handlers on Express for local dev / AI Studio preview
  app.all("/api/availability", (req, res) =>
    availabilityHandler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  );
  app.all("/api/bookings", (req, res) =>
    bookingsHandler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  );
  app.all("/api/admin", (req, res) =>
    adminHandler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  );
  app.all("/api/services", (req, res) =>
    servicesHandler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  );
  app.all("/api/settings", (req, res) =>
    settingsHandler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  );
  app.all("/api/customers", (req, res) =>
    customersHandler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  );
  app.all("/api/transactions", (req, res) =>
    transactionsHandler(req as unknown as ApiRequest, res as unknown as ApiResponse)
  );

  if (process.env.NODE_ENV !== "production") {
    // Prevent Vite 6 middlewareMode from attempting a WebSocket connection on port 24678
    app.get("/@vite/client", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.send(
        [
          `const sheetsMap = new Map();`,
          `export function createHotContext() {`,
          `  return { accept() {}, acceptExports() {}, dispose() {}, prune() {}, invalidate() {}, decline() {}, on() {}, off() {}, send() {} };`,
          `}`,
          `export function updateStyle(id, content) {`,
          `  let style = sheetsMap.get(id);`,
          `  if (!style) {`,
          `    style = document.createElement("style");`,
          `    style.setAttribute("type", "text/css");`,
          `    style.setAttribute("data-vite-dev-id", id);`,
          `    style.textContent = content;`,
          `    document.head.appendChild(style);`,
          `    sheetsMap.set(id, style);`,
          `  } else {`,
          `    style.textContent = content;`,
          `  }`,
          `}`,
          `export function removeStyle(id) {`,
          `  const style = sheetsMap.get(id);`,
          `  if (style) {`,
          `    document.head.removeChild(style);`,
          `    sheetsMap.delete(id);`,
          `  }`,
          `}`,
          `export function injectQuery(url) { return url; }`,
          `export class ErrorOverlay extends HTMLElement {}`,
        ].join("\n")
      );
    });

    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === "true" ? null : {},
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Tarasco Barber Shop server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
