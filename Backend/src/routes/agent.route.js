import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import {
  getDashboard,
  getMyPerformance,
  getAgentPerformance,
  getAllPerformance,
  getAvailableListings,
} from "../controllers/agent.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me/dashboard", getDashboard);
router.get("/me/performance", getMyPerformance);
router.get("/performance", getAllPerformance);
router.get("/listings/available", getAvailableListings);
router.get("/:agentId/performance", getAgentPerformance);

export default router;
