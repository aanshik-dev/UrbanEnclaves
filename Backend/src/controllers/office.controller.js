import * as officeService from "../services/office.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const dashboard = async (req, res, next) => {
  try {
    const data = await officeService.getDashboard(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const agents = async (req, res, next) => {
  try {
    const data = await officeService.getAgents(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const topAgents = async (req, res, next) => {
  try {
    const data = await officeService.getTopAgents(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
