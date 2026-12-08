import * as authService from "../services/auth.service.js";
import { sendSuccess } from "../utils/apiResponse.js";

export const sendOtp = async (req, res, next) => {
  try {
    await authService.sendSignupOtp(req.body.email);
    sendSuccess(res, "OTP Sent");
  } catch (err) {
    next(err);
  }
};

export const signup = async (req, res, next) => {
  try {
    const result = await authService.signup(req.body);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.body);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const refresh = async (req, res, next) => {
  try {
    const result = await authService.refreshToken(req.body.refreshToken);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const forgotPassword = async (req, res, next) => {
  try {
    await authService.forgotPassword(req.body.email);
    sendSuccess(res, "OTP sent");
  } catch (err) {
    next(err);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    await authService.resetPassword(req.body);
    sendSuccess(res, "Password updated");
  } catch (err) {
    next(err);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    await authService.changePassword(req.user.id, req.body);
    sendSuccess(res, "Password changed");
  } catch (err) {
    next(err);
  }
};
