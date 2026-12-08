import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import authorizeRoles from "../middlewares/roleMiddleware.js";
import {
  dashboard,
  activateAgent,
  deactivateAgent,
  runQuery,
  revenue,
  deals,
  topAgents,
} from "../controllers/admin.controller.js";

const router = Router();

router.use(verifyToken, authorizeRoles("ADMIN"));

router.get("/dashboard", dashboard);
router.put("/agents/:agentId/activate", activateAgent);
router.put("/agents/:agentId/deactivate", deactivateAgent);
router.post("/query", runQuery);
router.get("/analytics/revenue", revenue);
router.get("/analytics/deals", deals);
router.get("/analytics/top-agents", topAgents);

export default router;
