import * as adminService from "../services/admin.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const runQuery = async (req, res, next) => {
  try {
    const sql = req.body?.query ?? req.query?.query;
    const data = await adminService.runQuery(sql);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
