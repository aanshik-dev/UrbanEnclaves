import { sendError } from "../utils/apiResponse.js";

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.userType)) {
      return sendError(res, 403, "Access Denied", "FORBIDDEN");
    }
    next();
  };
};

export default authorizeRoles;
