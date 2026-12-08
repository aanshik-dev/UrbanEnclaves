import crypto from "crypto";
import pool from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";
import { sendOtpEmail } from "./email.service.js";

const generateOtp = () => {
  return String(crypto.randomInt(100000, 1000000));
};

export const sendOtp = async (email) => {
  const otp = generateOtp();
  const expiryTime = new Date(Date.now() + 5 * 60 * 1000);

  await pool.query(
    "INSERT INTO email_otp (email, otp, expiry_time, verified) VALUES ($1, $2, $3, 0)",
    [email, otp, expiryTime],
  );

  await sendOtpEmail(email, otp);
};

export const verifyOtp = async (email, otp) => {
  const { rows } = await pool.query(
    `SELECT id, otp, expiry_time, verified
     FROM email_otp
     WHERE email = $1
     ORDER BY expiry_time DESC
     LIMIT 1`,
    [email],
  );

  if (rows.length === 0) {
    throwErr(400, "OTP not found");
  }

  const record = rows[0];
  if (record.verified) {
    throwErr(400, "OTP already verified");
  }

  if (new Date(record.expiry_time) < new Date()) {
    throwErr(400, "OTP expired");
  }

  if (String(record.otp) !== String(otp)) {
    throwErr(400, "Invalid OTP");
  }

  await pool.query("DELETE FROM email_otp WHERE id = $1", [record.id]);
  return true;
};
