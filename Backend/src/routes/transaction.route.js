import { Router } from "express";
import verifyToken from "../middlewares/authMiddleware.js";
import {
  createTransaction,
  getTransactions,
  getTransactionById,
} from "../controllers/transaction.controller.js";

const router = Router();

router.use(verifyToken);

router.get("/me/transactions", getTransactions);
router.post("/", createTransaction);
router.get("/:transactionId", getTransactionById);

export default router;
