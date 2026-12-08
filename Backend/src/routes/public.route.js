import { Router } from "express";
import { runQuery } from "../controllers/public.controller.js";

const router = Router();

router.get("/query", runQuery);

export default router;
