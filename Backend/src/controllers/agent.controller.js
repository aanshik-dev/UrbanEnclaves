import * as agentService from "../services/agent.service.js";
import * as listingService from "../services/listing.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const getDashboard = async (req, res, next) => {
  try {
    const data = await agentService.getMyDashboard(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getMyPerformance = async (req, res, next) => {
  try {
    const data = await agentService.getMyPerformance(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getAgentPerformance = async (req, res, next) => {
  try {
    const data = await agentService.getAgentPerformance(req.user, Number(req.params.agentId));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getAllPerformance = async (req, res, next) => {
  try {
    const data = await agentService.getAllPerformance(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getAvailableListings = async (req, res, next) => {
  try {
    const data = await listingService.getAvailableListingsForAgent(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
