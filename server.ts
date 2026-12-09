import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { handleAIRequest } from "./lib/ai/gateway.js";
import { handleNotify } from "./lib/push/notify.js";
import { handleBillingWebhook } from "./lib/billing/revenuecat.js";
import { handleCommunityPrices } from "./lib/prices/community.js";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "1mb", extended: true }));

const PORT = 3000;

// Tüm yapay zekâ uç noktaları lib/ai içinde (Vercel ile aynı kod).
app.post("/api/gemini/:action", async (req, res) => {
  const result: { status: number; body: unknown; headers?: Record<string, string> } = req.params.action === "notify"
    ? await handleNotify(req.body, req.headers.authorization)
    : req.params.action === "billing-webhook"
      ? await handleBillingWebhook(req.body, req.headers.authorization)
      : req.params.action === "community-prices"
        ? await handleCommunityPrices(req.body, req.headers.authorization)
        : await handleAIRequest(req.params.action, req.body, req.headers.authorization);
  if (result.headers) res.set(result.headers);
  res.status(result.status).json(result.body);
});

// Serve static assets or mount Vite dev server
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Geliştirme sunucusu aynı ağdaki başka cihazlara açılmaz (kaynak dosyaları sunar)
  const host = process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
  app.listen(PORT, host, () => {
    console.log(`Server running at http://${host}:${PORT}`);
  });
}

startServer();
