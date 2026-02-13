import { Router } from "express";
import { chat } from "../controllers/chat.controller.js";

const router = Router();
router.post("/", chat);


if (String(process.env.ALLOW_GET_CHAT ?? "").toLowerCase() === "true") {
	router.get("/", (req, res) => {
		req.body = { message: String(req.query.message || "") };
		return chat(req, res);
	});
}
export default router;
