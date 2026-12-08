import pool, { withTransaction } from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const TRANSACTION_DETAIL_SELECT = `
  SELECT t.tid, t.amount, t.transaction_date, t.type, t.mode,
         t.agent_id, t.buyer_id, t.seller_id, t.token_id,
         ag.commission_rate, ag.office_id AS agent_office_id,
         ag_up.name AS agent_name, ag_up.phone AS agent_phone, ag_up.profileurl AS agent_profileurl,
         buy_up.name AS buyer_name, buy_up.phone AS buyer_phone, buy_up.profileurl AS buyer_profileurl,
         sel_up.name AS seller_name, sel_up.phone AS seller_phone, sel_up.profileurl AS seller_profileurl,
         lt.price AS listing_price, lt.list_type AS listing_type,
         p.id AS property_id, p.house_no, p.description AS prop_description,
         p.locality, p.area, p.city, p.pin, p.size, p.type AS prop_type, p.bhk, p.owner_id AS prop_owner_id
  FROM transaction t
  JOIN agent ag ON ag.agent_id = t.agent_id
  JOIN "user" ag_u ON ag_u.id = ag.agent_id
  JOIN user_profile ag_up ON ag_up.user_id = ag_u.id
  JOIN "user" buy_u ON buy_u.id = t.buyer_id
  JOIN user_profile buy_up ON buy_up.user_id = buy_u.id
  JOIN "user" sel_u ON sel_u.id = t.seller_id
  JOIN user_profile sel_up ON sel_up.user_id = sel_u.id
  JOIN listing_token lt ON lt.id = t.token_id
  JOIN property p ON p.id = lt.property_id
`;

const toTransactionSummaryDTO = (row) => ({
  transactionId: Number(row.tid),
  amount: Number(row.amount),
  date: row.transaction_date,
  type: row.type,
  mode: row.mode,
  agentId: Number(row.agent_id),
  agentName: row.agent_name,
  buyerId: Number(row.buyer_id),
  buyerName: row.buyer_name,
  sellerId: Number(row.seller_id),
  sellerName: row.seller_name,
  propertyId: Number(row.property_id),
  listingPrice: Number(row.listing_price),
  listingType: row.listing_type,
  city: row.city,
});

const toTransactionDescriptionDTO = (row) => ({
  transactionId: Number(row.tid),
  amount: Number(row.amount),
  date: row.transaction_date,
  type: row.type,
  mode: row.mode,
  agent: {
    agentId: Number(row.agent_id),
    name: row.agent_name,
    phone: String(row.agent_phone),
    profileUrl: row.agent_profileurl,
    userRating: "4.5",
    commissionRate: Number(row.commission_rate),
  },
  buyer: {
    name: row.buyer_name,
    phone: String(row.buyer_phone),
    profileUrl: row.buyer_profileurl,
  },
  seller: {
    name: row.seller_name,
    phone: String(row.seller_phone),
    profileUrl: row.seller_profileurl,
  },
  property: {
    propertyId: Number(row.property_id),
    houseNo: row.house_no,
    description: null,
    locality: row.locality,
    area: row.area,
    city: row.city,
    pin: Number(row.pin),
    size: Number(row.size),
    type: row.prop_type,
    BHK: Number(row.bhk),
  },
  listing: {
    listingPrice: Number(row.listing_price),
    listingType: row.listing_type,
    city: row.city,
  },
});

export const createTransaction = async (request) => {
  return withTransaction(async (client) => {
    const { rows: agents } = await client.query(
      "SELECT agent_id FROM agent WHERE agent_id = $1 LIMIT 1",
      [request.agentId],
    );
    if (agents.length === 0) throwErr(404, "Agent not found");

    const { rows: buyers } = await client.query(
      'SELECT id FROM "user" WHERE id = $1 LIMIT 1',
      [request.buyerId],
    );
    if (buyers.length === 0) throwErr(404, "User not found");

    const { rows: tokens } = await client.query(
      `SELECT lt.id, lt.list_type, lt.property_id, p.owner_id
       FROM listing_token lt
       JOIN property p ON p.id = lt.property_id
       WHERE lt.id = $1
       LIMIT 1`,
      [request.tokenId],
    );
    if (tokens.length === 0) throwErr(404, "Token not found");

    const token = tokens[0];
    const ownerId = Number(token.owner_id);

    if (ownerId === Number(request.buyerId)) {
      throwErr(400, "Buyer cannot purchase their own property");
    }

    const { rows: txRows } = await client.query(
      `INSERT INTO transaction (amount, type, mode, transaction_date, agent_id, buyer_id, seller_id, token_id)
       VALUES ($1, $2, $3, CURRENT_DATE, $4, $5, $6, $7)
       RETURNING tid`,
      [
        Number(request.amount),
        request.type,
        request.mode,
        Number(request.agentId),
        Number(request.buyerId),
        ownerId,
        Number(request.tokenId),
      ],
    );

    const { rows: perfRows } = await client.query(
      "SELECT track_id, deals, total_sales, score FROM performance WHERE agent_id = $1 LIMIT 1",
      [request.agentId],
    );
    if (perfRows.length === 0) {
      throwErr(404, "Agent Performance Not Found");
    }

    const perf = perfRows[0];
    const newScore =
      Number(perf.score) <= 95 ? Number(perf.score) + 5 : Number(perf.score);
    await client.query(
      "UPDATE performance SET deals = $1, total_sales = $2, score = $3 WHERE track_id = $4",
      [
        Number(perf.deals) + 1,
        Number(perf.total_sales) + Number(request.amount),
        newScore,
        perf.track_id,
      ],
    );

    if (token.list_type === "SELL") {
      await client.query("UPDATE property SET owner_id = $1 WHERE id = $2", [
        Number(request.buyerId),
        token.property_id,
      ]);
      await client.query(
        "UPDATE listing_token SET status = 'INACTIVE' WHERE id = $1",
        [token.id],
      );
    }

    if (token.list_type === "RENT") {
      await client.query(
        "UPDATE listing_token SET status = 'INACTIVE' WHERE id = $1",
        [token.id],
      );
    }

    const { rows: created } = await client.query(
      `${TRANSACTION_DETAIL_SELECT} WHERE t.tid = $1 LIMIT 1`,
      [txRows[0].tid],
    );
    return toTransactionDescriptionDTO(created[0]);
  });
};

export const getTransactions = async (currentUser) => {
  let rows = [];

  switch (currentUser.userType) {
    case "USER":
      ({ rows } = await pool.query(
        `${TRANSACTION_DETAIL_SELECT} WHERE t.buyer_id = $1 OR t.seller_id = $2`,
        [currentUser.id, currentUser.id],
      ));
      break;
    case "AGENT":
      ({ rows } = await pool.query(
        `${TRANSACTION_DETAIL_SELECT} WHERE t.agent_id = $1`,
        [currentUser.id],
      ));
      break;
    case "OFFICE":
      ({ rows } = await pool.query(
        `${TRANSACTION_DETAIL_SELECT} WHERE ag.office_id = $1`,
        [currentUser.id],
      ));
      break;
    case "ADMIN":
      ({ rows } = await pool.query(TRANSACTION_DETAIL_SELECT));
      break;
    default:
      throwErr(403, "Invalid user type");
  }

  return rows.map(toTransactionSummaryDTO);
};

export const getTransactionById = async (currentUser, id) => {
  const { rows } = await pool.query(
    `${TRANSACTION_DETAIL_SELECT} WHERE t.tid = $1 LIMIT 1`,
    [id],
  );
  if (rows.length === 0) {
    throwErr(404, "Transaction not found");
  }

  const row = rows[0];
  let allowed = false;

  switch (currentUser.userType) {
    case "ADMIN":
      allowed = true;
      break;
    case "AGENT":
      allowed = Number(row.agent_id) === currentUser.id;
      break;
    case "OFFICE":
      allowed = Number(row.agent_office_id) === currentUser.id;
      break;
    case "USER":
      allowed =
        Number(row.buyer_id) === currentUser.id ||
        Number(row.seller_id) === currentUser.id ||
        Number(row.prop_owner_id) === currentUser.id;
      break;
    default:
      allowed = false;
  }

  if (!allowed) {
    throwErr(403, "Access Denied");
  }

  return toTransactionDescriptionDTO(row);
};
