import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import {
  getUserById,
  getMyProfile,
  createOrUpdateProfile,
  deleteMyAccount,
} from "../controllers/user.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me", getMyProfile);
router.post("/me", createOrUpdateProfile);
router.delete("/me", deleteMyAccount);
router.get("/:id", getUserById);

export default router;
