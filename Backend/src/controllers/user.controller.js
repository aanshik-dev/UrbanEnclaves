import * as userService from "../services/user.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const getUserById = async (req, res, next) => {
  try {
    const data = await userService.getUserById(Number(req.params.id));
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getMyProfile = async (req, res, next) => {
  try {
    const data = await userService.getCurrentUserProfile(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const createOrUpdateProfile = async (req, res, next) => {
  try {
    const data = await userService.createOrUpdateProfile(req.user, req.body);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const deleteMyAccount = async (req, res, next) => {
  try {
    await userService.softDeleteCurrentUser(req.user);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
};
