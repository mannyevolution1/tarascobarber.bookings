import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import type { ApiRequest, ApiResponse } from "./api/_lib/http";
import bookingsHandler from "./api/bookings";
import availabilityHandler from "./api/availability";
import adminHandler from "./api/admin";
import servicesHandler from "./api/services";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "100kb" }));

  // Mount Vercel-compatible API handlers on Express for local dev / AI Studio preview
  app.get("/api/availability", (req, res) =>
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

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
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
