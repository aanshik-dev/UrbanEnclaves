import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import { revenue } from "../controllers/analytics.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/revenue", revenue);

export default router;
