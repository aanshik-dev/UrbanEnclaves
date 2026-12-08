import * as transactionService from "../services/transaction.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const createTransaction = async (req, res, next) => {
  try {
    const data = await transactionService.createTransaction(req.body);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getTransactions = async (req, res, next) => {
  try {
    const data = await transactionService.getTransactions(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getTransactionById = async (req, res, next) => {
  try {
    const data = await transactionService.getTransactionById(req.user, Number(req.params.transactionId));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
