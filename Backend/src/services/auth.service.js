import crypto from "crypto";
import bcrypt from "bcryptjs";
import pool, { withTransaction } from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";
import { generateToken } from "../utils/jwt.js";
import * as otpService from "./otp.service.js";

const createOrUpdateRefreshToken = async (userId) => {
  const token = crypto.randomUUID();
  const days = Number(process.env.REFRESH_TOKEN_DAYS || 7);
  const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const { rows: existing } = await pool.query(
    "SELECT id FROM refresh_token WHERE user_id = $1 LIMIT 1",
    [userId],
  );
  if (existing.length > 0) {
    await pool.query("UPDATE refresh_token SET token = $1, expiry_date = $2 WHERE id = $3", [
      token,
      expiryDate,
      existing[0].id,
    ]);
  } else {
    await pool.query("INSERT INTO refresh_token (token, expiry_date, user_id) VALUES ($1, $2, $3)", [
      token,
      expiryDate,
      userId,
    ]);
  }

  return token;
};

export const sendSignupOtp = async (email) => {
  if (!email) throwErr(400, "Email is required");

  const { rows: existing } = await pool.query('SELECT id FROM "user" WHERE email = $1 LIMIT 1', [email]);
  if (existing.length > 0) {
    throwErr(400, "Email already registered");
  }

  await otpService.sendOtp(email);
};

export const signup = async ({ username, password, email, otp, userType }) => {
  if (!username || !password || !email || !otp) {
    throwErr(400, "All signup fields are required");
  }

  const { rows: existingUsername } = await pool.query(
    'SELECT id FROM "user" WHERE username = $1 LIMIT 1',
    [username],
  );
  if (existingUsername.length > 0) {
    throwErr(400, "User already exists");
  }

  await otpService.verifyOtp(email, otp);

  const requestedType = String(userType || "").toUpperCase();
  if (requestedType !== "USER" && requestedType !== "AGENT") {
    throwErr(400, "Invalid signup role");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  return withTransaction(async (client) => {
    const { rows: userRows } = await client.query(
      `INSERT INTO "user" (username, password, email, provider_id, provider_type, deleted)
       VALUES ($1, $2, $3, NULL, 'EMAIL', 0)
       RETURNING id`,
      [username, hashedPassword, email],
    );
    const userId = Number(userRows[0].id);

    await client.query(
      `INSERT INTO user_profile (user_id, name, phone, profileurl, area, city, pin, reg_date, user_type)
       VALUES ($1, $2, 0, NULL, '', '', 0, CURRENT_DATE, $3)`,
      [userId, username, requestedType],
    );

    if (requestedType === "AGENT") {
      const { rows: offices } = await client.query("SELECT office_id FROM office");
      if (offices.length === 0) {
        throwErr(500, "No office available");
      }
      const randomOffice = offices[Math.floor(Math.random() * offices.length)];

      await client.query(
        `INSERT INTO agent (agent_id, commission_rate, licence_number, experience, status, office_id)
         VALUES ($1, 2.5, $2, 0, 'ACTIVE', $3)`,
        [userId, `LIC-${userId}`, randomOffice.office_id],
      );

      await client.query(
        `INSERT INTO performance (deals, total_sales, score, user_rating, deals_left, agent_id)
         VALUES (0, 0, 0, 0, 0, $1)`,
        [userId],
      );
    }

    return {
      id: userId,
      username,
    };
  });
};

export const login = async ({ username, password, userType }) => {
  if (!username || !password) {
    throwErr(400, "Username and password are required");
  }

  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.password, u.email, u.deleted, up.user_type
     FROM "user" u
     LEFT JOIN user_profile up ON up.user_id = u.id
     WHERE (u.username = $1 OR u.email = $2) AND u.deleted = 0
     LIMIT 1`,
    [username, username],
  );

  if (rows.length === 0) {
    throwErr(401, "Bad credentials");
  }

  const user = rows[0];
  if (!user.password || !(await bcrypt.compare(password, user.password))) {
    throwErr(401, "Bad credentials");
  }

  if (!user.user_type) {
    throwErr(500, "Profile not found");
  }

  if (user.user_type === "AGENT") {
    const { rows: agentRows } = await pool.query(
      "SELECT status FROM agent WHERE agent_id = $1 LIMIT 1",
      [user.id],
    );
    if (agentRows.length === 0) {
      throwErr(404, "Agent not found");
    }
    if (agentRows[0].status !== "ACTIVE") {
      throwErr(403, "Agent not activated by admin");
    }
  }

  if (user.user_type !== userType) {
    throwErr(403, `Invalid login type. You are not ${userType}`);
  }

  const jwtToken = generateToken(user);
  const refresh = await createOrUpdateRefreshToken(user.id);

  return {
    jwt: jwtToken,
    refresh,
    username: user.username,
    id: Number(user.id),
  };
};

export const refreshToken = async (token) => {
  if (!token) {
    throwErr(400, "Refresh token is required");
  }

  const { rows } = await pool.query(
    `SELECT rt.id AS rt_id, rt.expiry_date, u.id, u.username, u.deleted
     FROM refresh_token rt
     JOIN "user" u ON u.id = rt.user_id
     WHERE rt.token = $1
     LIMIT 1`,
    [token],
  );

  if (rows.length === 0) {
    throwErr(401, "Invalid Refresh Token");
  }

  const record = rows[0];
  if (new Date(record.expiry_date) < new Date()) {
    throwErr(401, "Refresh Token Expired");
  }

  if (record.deleted) {
    throwErr(401, "User is deleted");
  }

  await pool.query("DELETE FROM refresh_token WHERE id = $1", [record.rt_id]);

  const newRefresh = await createOrUpdateRefreshToken(record.id);
  const accessToken = generateToken(record);

  return {
    jwt: accessToken,
    refresh: newRefresh,
    username: record.username,
    id: Number(record.id),
  };
};

export const forgotPassword = async (email) => {
  const { rows } = await pool.query(
    'SELECT id FROM "user" WHERE email = $1 AND deleted = 0 LIMIT 1',
    [email],
  );
  if (rows.length === 0) {
    throwErr(404, "User not found");
  }

  await otpService.sendOtp(email);
};

export const resetPassword = async ({ email, otp, newPassword, confirmPassword }) => {
  if (newPassword !== confirmPassword) {
    throwErr(400, "Password mismatch");
  }

  const { rows } = await pool.query(
    'SELECT id FROM "user" WHERE email = $1 AND deleted = 0 LIMIT 1',
    [email],
  );
  if (rows.length === 0) {
    throwErr(404, "User not found");
  }

  await otpService.verifyOtp(email, otp);
  const hashed = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE "user" SET password = $1 WHERE id = $2', [hashed, rows[0].id]);
};

export const changePassword = async (userId, { oldPassword, newPassword, confirmPassword }) => {
  const { rows } = await pool.query(
    'SELECT id, password FROM "user" WHERE id = $1 AND deleted = 0 LIMIT 1',
    [userId],
  );
  if (rows.length === 0) {
    throwErr(404, "User not found");
  }

  const user = rows[0];
  if (!user.password || !(await bcrypt.compare(oldPassword, user.password))) {
    throwErr(400, "Old password incorrect");
  }

  if (newPassword !== confirmPassword) {
    throwErr(400, "Password mismatch");
  }

  if (await bcrypt.compare(newPassword, user.password)) {
    throwErr(400, "New password must be different");
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  await pool.query('UPDATE "user" SET password = $1 WHERE id = $2', [hashed, user.id]);
};
