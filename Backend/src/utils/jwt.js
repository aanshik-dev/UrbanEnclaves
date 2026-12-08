import jwt from "jsonwebtoken";

const getJwtSecret = () => {
  return process.env.JWT_SECRET || "urban_enclaves_dev_secret_key_change_me_min_32_chars_long";
};

export const generateToken = (user) => {
  return jwt.sign(
    {
      userId: String(user.id),
    },
    getJwtSecret(),
    {
      subject: user.username,
      expiresIn: process.env.JWT_EXPIRES_IN || "100m",
    },
  );
};

export const verifyAccessToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};
