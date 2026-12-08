import pool from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const PROPERTY_SELECT = `
  SELECT p.id, p.type, p.house_no, p.locality, p.bhk, p.city, p.area,
         p.size, p.year_built, p.pin, p.description, p.owner_id, p.office_id,
         up.name AS owner_name, up.phone AS owner_phone, up.profileurl AS owner_profileurl,
         o.office_name, o.office_number, o.location AS office_location
  FROM property p
  JOIN "user" u ON u.id = p.owner_id
  JOIN user_profile up ON up.user_id = u.id
  JOIN office o ON o.office_id = p.office_id
`;

const toPropertyDTO = (row) => ({
  id: Number(row.id),
  type: row.type,
  houseNo: row.house_no,
  locality: row.locality,
  BHK: Number(row.bhk),
  city: row.city,
  area: row.area,
  size: Number(row.size),
  year_built: row.year_built !== null ? Number(row.year_built) : 0,
  pin: Number(row.pin),
  propertyType: null,
  owner: {
    name: row.owner_name,
    phone: String(row.owner_phone),
    profileUrl: row.owner_profileurl,
  },
  office: {
    officeName: row.office_name,
    officeContact: row.office_number,
    OfficeLocation: row.office_location,
    officeLocation: row.office_location,
  },
  images: [],
});

const fetchPropertyByIdRaw = async (propertyId) => {
  const { rows } = await pool.query(`${PROPERTY_SELECT} WHERE p.id = $1 LIMIT 1`, [propertyId]);
  return rows[0] || null;
};

export const addProperty = async (currentUser, request) => {
  const { rows: offices } = await pool.query(
    "SELECT office_id FROM office WHERE office_id = $1 LIMIT 1",
    [request.officeId],
  );
  if (offices.length === 0) {
    throwErr(404, "Office not found");
  }

  const bhk = request.BHK ?? request.bhk;
  const yearBuilt = request.year_built ?? request.yearBuilt ?? null;

  const { rows: inserted } = await pool.query(
    `INSERT INTO property (type, house_no, locality, bhk, city, area, size, year_built, pin, office_id, description, owner_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id`,
    [
      request.type,
      request.houseNo,
      request.locality,
      Number(bhk),
      request.city,
      request.area,
      Number(request.size),
      yearBuilt !== null ? Number(yearBuilt) : null,
      Number(request.pin),
      Number(request.officeId),
      request.description ?? null,
      currentUser.id,
    ],
  );

  const row = await fetchPropertyByIdRaw(inserted[0].id);
  return toPropertyDTO(row);
};

export const updateProperty = async (currentUser, pid, request) => {
  const existing = await fetchPropertyByIdRaw(pid);
  if (!existing) {
    throwErr(404, "Property not found");
  }

  if (Number(existing.owner_id) !== currentUser.id) {
    throwErr(403, "You are not authorized to update this property");
  }

  const officeId = request.officeId ?? existing.office_id;
  const { rows: offices } = await pool.query(
    "SELECT office_id FROM office WHERE office_id = $1 LIMIT 1",
    [officeId],
  );
  if (offices.length === 0) {
    throwErr(404, "Office not found");
  }

  const bhk = request.BHK ?? request.bhk ?? existing.bhk;
  const yearBuilt = request.year_built ?? request.yearBuilt ?? existing.year_built;

  await pool.query(
    `UPDATE property
     SET type = $1, house_no = $2, locality = $3, bhk = $4, city = $5, area = $6,
         size = $7, year_built = $8, pin = $9, office_id = $10, description = $11
     WHERE id = $12`,
    [
      request.type ?? existing.type,
      request.houseNo ?? existing.house_no,
      request.locality ?? existing.locality,
      Number(bhk),
      request.city ?? existing.city,
      request.area ?? existing.area,
      Number(request.size ?? existing.size),
      yearBuilt !== null ? Number(yearBuilt) : null,
      Number(request.pin ?? existing.pin),
      Number(officeId),
      request.description !== undefined ? request.description : existing.description,
      pid,
    ],
  );

  const updated = await fetchPropertyByIdRaw(pid);
  return toPropertyDTO(updated);
};

export const deletePropertyById = async (currentUser, pid) => {
  const existing = await fetchPropertyByIdRaw(pid);
  if (!existing) {
    throwErr(404, "Property not found");
  }

  if (Number(existing.owner_id) !== currentUser.id) {
    throwErr(403, "You are not authorized to delete this property");
  }

  const { rows: listings } = await pool.query(
    "SELECT id FROM listing_token WHERE property_id = $1 LIMIT 1",
    [pid],
  );
  if (listings.length > 0) {
    throwErr(400, "A listing is related to this property so it cannot be deleted ");
  }

  await pool.query("DELETE FROM property WHERE id = $1", [pid]);
  return "Property deleted successfully";
};

export const getPropertyById = async (pid) => {
  const row = await fetchPropertyByIdRaw(pid);
  if (!row) {
    throwErr(404, "Property not found");
  }
  return toPropertyDTO(row);
};

export const getMyProperties = async (currentUser) => {
  let rows = [];

  switch (currentUser.userType) {
    case "USER":
      ({ rows } = await pool.query(`${PROPERTY_SELECT} WHERE p.owner_id = $1`, [currentUser.id]));
      break;
    case "AGENT": {
      const { rows: agents } = await pool.query(
        "SELECT office_id FROM agent WHERE agent_id = $1 LIMIT 1",
        [currentUser.id],
      );
      if (agents.length === 0) throwErr(404, "Agent not found");
      ({ rows } = await pool.query(`${PROPERTY_SELECT} WHERE p.office_id = $1`, [agents[0].office_id]));
      break;
    }
    case "OFFICE":
      ({ rows } = await pool.query(`${PROPERTY_SELECT} WHERE p.office_id = $1`, [currentUser.id]));
      break;
    case "ADMIN":
      ({ rows } = await pool.query(PROPERTY_SELECT));
      break;
    default:
      throwErr(403, "Invalid user type");
  }

  return rows.map(toPropertyDTO);
};
