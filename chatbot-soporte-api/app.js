import dotenv from "dotenv";
dotenv.config();

import express from "express";
import cors from "cors";

import chatRoutes from "./src/routes/chat.routes.js";
import ingestRoutes from "./src/routes/ingest.routes.js";
import syncRoutes from "./src/routes/sync.routes.js";
import { startSyncScheduler } from "./src/controllers/sync.controller.js";

console.log("LM URL:", process.env.LMSTUDIO_BASE_URL);
console.log("MODEL:", process.env.LOCAL_LLM_MODEL);

const app = express();
app.use(cors());
app.use(express.json({ limit: "3mb" }));

app.use("/api/chat", chatRoutes);
app.use("/api/ingest", ingestRoutes);
app.use("/api/sync", syncRoutes);

if (String(process.env.ALLOW_SHUTDOWN ?? "").toLowerCase() === "true") {
  app.post("/__shutdown", (_req, res) => {
    res.json({ ok: true });
    setTimeout(() => process.exit(0), 50);
  });
}

app.get("/health", (req, res) => res.json({ ok: true }));

const port = Number(process.env.PORT || 3005);
const host = String(process.env.HOST || "0.0.0.0");

app.listen(port, host, () => {
  console.log(`Chatbot soporte API running on http://${host}:${port}`);
  startSyncScheduler();
});
