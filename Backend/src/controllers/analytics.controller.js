import * as analyticsService from "../services/analytics.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const revenue = async (req, res, next) => {
  try {
    const type = req.query.type || "MONTHLY";
    const data = await analyticsService.getRevenueAnalytics(req.user, type);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
