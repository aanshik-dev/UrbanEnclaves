import * as propertyService from "../services/property.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const addNewProperty = async (req, res, next) => {
  try {
    const data = await propertyService.addProperty(req.user, req.body);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getPropertyById = async (req, res, next) => {
  try {
    const data = await propertyService.getPropertyById(Number(req.params.propertyId));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const updateProperty = async (req, res, next) => {
  try {
    const data = await propertyService.updateProperty(req.user, Number(req.params.propertyId), req.body);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const deleteProperty = async (req, res, next) => {
  try {
    const msg = await propertyService.deletePropertyById(req.user, Number(req.params.propertyId));
    sendSuccess(res, msg);
  } catch (err) {
    next(err);
  }
};

export const getMyProperties = async (req, res, next) => {
  try {
    const data = await propertyService.getMyProperties(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};
