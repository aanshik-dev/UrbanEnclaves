import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import { dashboard, agents, topAgents } from "../controllers/office.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me/dashboard", dashboard);
router.get("/me/agents", agents);
router.get("/analytics/top-agents", topAgents);

export default router;
