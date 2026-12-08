import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import {
  addNewProperty,
  getPropertyById,
  updateProperty,
  deleteProperty,
  getMyProperties,
} from "../controllers/property.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me/properties", getMyProperties);
router.post("/", addNewProperty);
router.get("/:propertyId", getPropertyById);
router.put("/:propertyId", updateProperty);
router.delete("/:propertyId", deleteProperty);

export default router;
