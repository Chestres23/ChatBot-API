import { Router } from "express";
import { syncNow } from "../controllers/sync.controller.js";

const router = Router();

router.post("/", syncNow);

if (String(process.env.ALLOW_GET_SYNC ?? "").toLowerCase() === "true") {
  router.get("/", syncNow);
}

export default router;
