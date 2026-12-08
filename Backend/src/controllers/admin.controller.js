import * as adminService from "../services/admin.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const dashboard = async (_req, res, next) => {
  try {
    const data = await adminService.getDashboard();
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const activateAgent = async (req, res, next) => {
  try {
    await adminService.activateAgent(Number(req.params.agentId));
    sendSuccess(res, "Agent Activated");
  } catch (err) {
    next(err);
  }
};

export const deactivateAgent = async (req, res, next) => {
  try {
    await adminService.deactivateAgent(Number(req.params.agentId));
    sendSuccess(res, "Agent Deactivated");
  } catch (err) {
    next(err);
  }
};

export const runQuery = async (req, res, next) => {
  try {
    const data = await adminService.runQuery(req.body.query);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const revenue = async (_req, res, next) => {
  try {
    const data = await adminService.getRevenueAnalytics();
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const deals = async (_req, res, next) => {
  try {
    const data = await adminService.getDealsAnalytics();
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const topAgents = async (_req, res, next) => {
  try {
    const data = await adminService.getTopAgents();
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
