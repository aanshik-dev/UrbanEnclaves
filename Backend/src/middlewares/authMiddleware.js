import pool from "../config/dbConnect.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { sendError } from "../utils/apiResponse.js";

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return sendError(res, 401, "Authentication Required", "UNAUTHORIZED");
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return sendError(res, 401, "Token expired or invalid", "UNAUTHORIZED");
  }

  try {
    const decoded = verifyAccessToken(token);
    const username = decoded.sub;
    if (!username) {
      return sendError(res, 401, "Token expired or invalid", "UNAUTHORIZED");
    }

    const { rows } = await pool.query(
      `SELECT u.id, u.username, u.email, u.deleted, u.provider_type, u.provider_id,
              up.name, up.phone, up.profileurl, up.area, up.city, up.pin, up.reg_date, up.user_type
       FROM "user" u
       LEFT JOIN user_profile up ON up.user_id = u.id
       WHERE u.username = $1 AND u.deleted = 0
       LIMIT 1`,
      [username],
    );

    if (rows.length === 0) {
      return sendError(res, 401, "Token expired or invalid", "UNAUTHORIZED");
    }

    const row = rows[0];
    req.user = {
      id: Number(row.id),
      username: row.username,
      email: row.email,
      deleted: Boolean(row.deleted),
      userType: row.user_type,
      profile: {
        name: row.name,
        phone: Number(row.phone || 0),
        profileUrl: row.profileurl,
        area: row.area,
        city: row.city,
        pin: Number(row.pin || 0),
        regDate: row.reg_date,
        userType: row.user_type,
      },
    };

    next();
  } catch {
    return sendError(res, 401, "Token expired or invalid", "UNAUTHORIZED");
  }
};

export default verifyToken;
