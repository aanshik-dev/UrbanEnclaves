import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import {
  getAllListingProperties,
  createListing,
  updateListedProperties,
  deleteListingProperties,
  getMyListings,
  acceptListing,
  leaveListing,
} from "../controllers/listing.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me/listings", getMyListings);
router.get("/", getAllListingProperties);
router.post("/", createListing);
router.put("/:listingId/accept", acceptListing);
router.patch("/:id/leave", leaveListing);
router.put("/:listingId", updateListedProperties);
router.delete("/:listingId", deleteListingProperties);

export default router;
