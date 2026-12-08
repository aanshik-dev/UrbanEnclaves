import pool, { withTransaction } from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const LISTING_SELECT = `
  SELECT lt.id, lt.listing_date, lt.list_type, lt.price, lt.description, lt.status,
         lt.agent_id, lt.property_id,
         p.house_no, p.description AS prop_description, p.locality, p.area, p.city,
         p.pin, p.size, p.type AS prop_type, p.bhk, p.owner_id, p.office_id,
         owner_up.name AS owner_name, owner_up.phone AS owner_phone, owner_up.profileurl AS owner_profileurl,
         ag.commission_rate,
         agent_up.name AS agent_name, agent_up.phone AS agent_phone, agent_up.profileurl AS agent_profileurl,
         perf.user_rating AS agent_rating
  FROM listing_token lt
  JOIN property p ON p.id = lt.property_id
  JOIN "user" owner_u ON owner_u.id = p.owner_id
  JOIN user_profile owner_up ON owner_up.user_id = owner_u.id
  LEFT JOIN agent ag ON ag.agent_id = lt.agent_id
  LEFT JOIN "user" agent_u ON agent_u.id = ag.agent_id
  LEFT JOIN user_profile agent_up ON agent_up.user_id = agent_u.id
  LEFT JOIN performance perf ON perf.agent_id = ag.agent_id
`;

const toListingDTO = (row) => ({
  tokenId: Number(row.id),
  listingDate: row.listing_date,
  listingType: row.list_type,
  price: Number(row.price),
  description: row.description,
  status: row.status,
  property: {
    propertyId: Number(row.property_id),
    houseNo: row.house_no,
    description: row.prop_description,
    locality: row.locality,
    area: row.area,
    city: row.city,
    pin: Number(row.pin),
    size: Number(row.size),
    type: row.prop_type,
    BHK: Number(row.bhk),
  },
  owner: {
    name: row.owner_name,
    phone: String(row.owner_phone),
    profileUrl: row.owner_profileurl,
  },
  agent: row.agent_id
    ? {
        agentId: Number(row.agent_id),
        name: row.agent_name,
        phone: String(row.agent_phone),
        profileUrl: row.agent_profileurl,
        userRating: String(row.agent_rating ?? 0),
        commissionRate: Number(row.commission_rate),
      }
    : null,
});

const fetchListingByIdRaw = async (db, listingId) => {
  const { rows } = await db.query(`${LISTING_SELECT} WHERE lt.id = $1 LIMIT 1`, [listingId]);
  return rows[0] || null;
};

export const getAllListedProperties = async () => {
  const { rows } = await pool.query(LISTING_SELECT);
  return rows.map(toListingDTO);
};

export const createListingToken = async (currentUser, request) => {
  const { rows: props } = await pool.query(
    "SELECT id, owner_id FROM property WHERE id = $1 LIMIT 1",
    [request.propertyId],
  );
  if (props.length === 0) {
    throwErr(404, "Property not found");
  }

  if (Number(props[0].owner_id) !== currentUser.id) {
    throwErr(403, "Only owner can list property");
  }

  const { rows: inserted } = await pool.query(
    `INSERT INTO listing_token (listing_date, list_type, price, description, status, property_id, agent_id)
     VALUES (CURRENT_DATE, $1, $2, $3, 'ACTIVE', $4, NULL)
     RETURNING id`,
    [request.listingType, Number(request.price), request.description, Number(request.propertyId)],
  );

  const created = await fetchListingByIdRaw(pool, inserted[0].id);
  return toListingDTO(created);
};

export const getListedPropertyById = async (listingId) => {
  const row = await fetchListingByIdRaw(pool, listingId);
  if (!row) {
    throwErr(404, "Listing not found");
  }
  return toListingDTO(row);
};

export const updateListingPropertyById = async (currentUser, listingId, request) => {
  const existing = await fetchListingByIdRaw(pool, listingId);
  if (!existing) {
    throwErr(404, "Listing not found");
  }

  if (Number(existing.owner_id) !== currentUser.id) {
    throwErr(403, "You are not authorized to update this listing");
  }

  await pool.query(
    `UPDATE listing_token
     SET list_type = $1, price = $2, description = $3
     WHERE id = $4`,
    [
      request.listingType ?? existing.list_type,
      Number(request.price ?? existing.price),
      request.description ?? existing.description,
      listingId,
    ],
  );

  const updated = await fetchListingByIdRaw(pool, listingId);
  return toListingDTO(updated);
};

export const deleteListingPropertyById = async (currentUser, listingId) => {
  const existing = await fetchListingByIdRaw(pool, listingId);
  if (!existing) {
    throwErr(404, "Listing not found");
  }

  if (Number(existing.owner_id) !== currentUser.id) {
    throwErr(403, "You are not authorized to delete this listing");
  }

  await pool.query("UPDATE listing_token SET status = 'INACTIVE' WHERE id = $1", [listingId]);
};

export const getMyListings = async (currentUser) => {
  let rows = [];

  switch (currentUser.userType) {
    case "USER": {
      ({ rows } = await pool.query(
        `${LISTING_SELECT}
         WHERE (p.owner_id = $1 AND lt.status = 'ACTIVE')
            OR lt.id IN (SELECT DISTINCT t.token_id FROM transaction t WHERE t.seller_id = $2)`,
        [currentUser.id, currentUser.id],
      ));
      break;
    }
    case "AGENT": {
      ({ rows } = await pool.query(
        `${LISTING_SELECT}
         WHERE (lt.agent_id = $1 AND lt.status = 'ACTIVE')
            OR lt.id IN (SELECT DISTINCT t.token_id FROM transaction t WHERE t.agent_id = $2)`,
        [currentUser.id, currentUser.id],
      ));
      break;
    }
    case "OFFICE": {
      ({ rows } = await pool.query(
        `${LISTING_SELECT}
         WHERE (p.office_id = $1 AND lt.status = 'ACTIVE')
            OR lt.id IN (
              SELECT DISTINCT t.token_id
              FROM transaction t
              JOIN agent ta ON ta.agent_id = t.agent_id
              WHERE ta.office_id = $2
            )`,
        [currentUser.id, currentUser.id],
      ));
      break;
    }
    case "ADMIN": {
      ({ rows } = await pool.query(
        `${LISTING_SELECT}
         WHERE lt.status = 'ACTIVE'
            OR lt.id IN (SELECT DISTINCT t.token_id FROM transaction t)`,
      ));
      break;
    }
    default:
      throwErr(403, "Invalid user type");
  }

  return rows.map(toListingDTO);
};

export const getAvailableListingsForAgent = async (currentUser) => {
  if (currentUser.userType !== "AGENT") {
    throwErr(403, "Only agents can view available listings");
  }

  const { rows } = await pool.query(
    `${LISTING_SELECT}
     WHERE lt.status = 'ACTIVE' AND lt.agent_id IS NULL`,
  );

  return rows.map(toListingDTO);
};

export const acceptListing = async (currentUser, listingId) => {
  if (currentUser.userType !== "AGENT") {
    throwErr(403, "Only agent can accept listing");
  }

  const { rows: agents } = await pool.query("SELECT agent_id FROM agent WHERE agent_id = $1 LIMIT 1", [
    currentUser.id,
  ]);
  if (agents.length === 0) {
    throwErr(404, "Agent not found");
  }

  const existing = await fetchListingByIdRaw(pool, listingId);
  if (!existing) {
    throwErr(404, "Listing not found");
  }

  if (existing.agent_id !== null) {
    throwErr(400, "Listing already assigned to another agent");
  }

  await pool.query("UPDATE listing_token SET agent_id = $1 WHERE id = $2", [currentUser.id, listingId]);
  const updated = await fetchListingByIdRaw(pool, listingId);
  return toListingDTO(updated);
};

export const leaveListing = async (currentUser, listingId) => {
  if (currentUser.userType !== "AGENT") {
    throwErr(403, "Only agent can leave listing");
  }

  const { rows: agents } = await pool.query("SELECT agent_id FROM agent WHERE agent_id = $1 LIMIT 1", [
    currentUser.id,
  ]);
  if (agents.length === 0) {
    throwErr(404, "Agent not found");
  }

  return withTransaction(async (client) => {
    const existing = await fetchListingByIdRaw(client, listingId);
    if (!existing) {
      throwErr(404, "Listing not found");
    }

    if (existing.agent_id === null) {
      throwErr(400, "Listing is not assigned to any agent");
    }

    if (Number(existing.agent_id) !== currentUser.id) {
      throwErr(403, "You are not assigned to this listing");
    }

    const { rows: txRows } = await client.query(
      "SELECT tid FROM transaction WHERE token_id = $1 LIMIT 1",
      [listingId],
    );
    if (txRows.length > 0) {
      throwErr(400, "Cannot leave a sold listing");
    }

    const { rows: perfRows } = await client.query(
      "SELECT track_id, deals_left, score FROM performance WHERE agent_id = $1 LIMIT 1",
      [currentUser.id],
    );
    if (perfRows.length === 0) {
      throwErr(404, "Agent Performance Not Found");
    }

    const perf = perfRows[0];
    const newScore = Number(perf.score) >= 5 ? Number(perf.score) - 5 : Number(perf.score);
    await client.query("UPDATE performance SET deals_left = $1, score = $2 WHERE track_id = $3", [
      Number(perf.deals_left) + 1,
      newScore,
      perf.track_id,
    ]);

    await client.query("UPDATE listing_token SET agent_id = NULL WHERE id = $1", [listingId]);

    const updated = await fetchListingByIdRaw(client, listingId);
    return toListingDTO(updated);
  });
};
