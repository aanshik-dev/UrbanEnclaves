import pool from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const toUserProfileDTO = (row) => ({
  userId: Number(row.id),
  username: row.username,
  email: row.email,
  name: row.name,
  phone: Number(row.phone || 0),
  profileUrl: row.profileurl,
  deleated: Boolean(row.deleted),
  area: row.area || "",
  city: row.city || "",
  pin: Number(row.pin || 0),
  regDate: row.reg_date,
  userType: row.user_type,
});

const fetchUserWithProfileById = async (id) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.email, u.deleted,
            up.name, up.phone, up.profileurl, up.area, up.city, up.pin, up.reg_date, up.user_type
     FROM "user" u
     JOIN user_profile up ON up.user_id = u.id
     WHERE u.id = $1
     LIMIT 1`,
    [id],
  );
  return rows[0] || null;
};

export const getUserById = async (id) => {
  const row = await fetchUserWithProfileById(id);
  if (!row || row.deleted) {
    throwErr(404, "User not found");
  }
  return toUserProfileDTO(row);
};

export const getCurrentUserProfile = async (currentUser) => {
  const row = await fetchUserWithProfileById(currentUser.id);
  if (!row) {
    throwErr(404, "User not found");
  }
  if (row.deleted) {
    throwErr(400, "User is deleted");
  }
  return toUserProfileDTO(row);
};

export const createOrUpdateProfile = async (currentUser, dto) => {
  const row = await fetchUserWithProfileById(currentUser.id);
  if (!row) {
    throwErr(404, "Profile not found");
  }
  if (row.deleted) {
    throwErr(400, "User is deleted");
  }

  const profileUrl = dto.profileURL !== undefined ? dto.profileURL : dto.profileUrl ?? row.profileurl;

  await pool.query(
    `UPDATE user_profile
     SET name = $1, phone = $2, profileurl = $3, area = $4, city = $5, pin = $6
     WHERE user_id = $7`,
    [
      dto.name ?? row.name,
      Number(dto.phone ?? row.phone ?? 0),
      profileUrl,
      dto.area ?? row.area ?? "",
      dto.city ?? row.city ?? "",
      Number(dto.pin ?? row.pin ?? 0),
      currentUser.id,
    ],
  );

  const updated = await fetchUserWithProfileById(currentUser.id);
  return toUserProfileDTO(updated);
};

export const softDeleteCurrentUser = async (currentUser) => {
  await pool.query('UPDATE "user" SET deleted = 1 WHERE id = $1', [currentUser.id]);
};
