import pool from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const formatLocalDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const ensureOfficeExists = async (officeId) => {
  const { rows } = await pool.query(
    "SELECT office_id FROM office WHERE office_id = $1 LIMIT 1",
    [officeId],
  );
  if (rows.length === 0) {
    throwErr(404, "Office not found");
  }
  return rows[0];
};

export const getDashboard = async (currentUser) => {
  await ensureOfficeExists(currentUser.id);
  const officeId = currentUser.id;
  const thirtyDaysAgo = formatLocalDate(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));

  const {
    rows: [{ totalagents }],
  } = await pool.query("SELECT COUNT(*) AS totalagents FROM agent WHERE office_id = $1", [officeId]);
  const {
    rows: [{ activeagents }],
  } = await pool.query(
    "SELECT COUNT(*) AS activeagents FROM agent WHERE office_id = $1 AND status = 'ACTIVE'",
    [officeId],
  );
  const {
    rows: [{ totalproperties }],
  } = await pool.query("SELECT COUNT(*) AS totalproperties FROM property WHERE office_id = $1", [
    officeId,
  ]);
  const {
    rows: [{ totallistings }],
  } = await pool.query(
    `SELECT COUNT(*) AS totallistings
     FROM listing_token lt
     JOIN property p ON p.id = lt.property_id
     WHERE p.office_id = $1`,
    [officeId],
  );
  const {
    rows: [{ soldlistings }],
  } = await pool.query(
    `SELECT COUNT(*) AS soldlistings
     FROM listing_token lt
     JOIN property p ON p.id = lt.property_id
     WHERE p.office_id = $1 AND lt.status = 'INACTIVE' AND lt.list_type = 'SELL'`,
    [officeId],
  );
  const {
    rows: [{ rentedlistings }],
  } = await pool.query(
    `SELECT COUNT(*) AS rentedlistings
     FROM listing_token lt
     JOIN property p ON p.id = lt.property_id
     WHERE p.office_id = $1 AND lt.status = 'INACTIVE' AND lt.list_type = 'RENT'`,
    [officeId],
  );
  const {
    rows: [{ selllistings }],
  } = await pool.query(
    `SELECT COUNT(*) AS selllistings
     FROM listing_token lt
     JOIN property p ON p.id = lt.property_id
     WHERE p.office_id = $1 AND lt.list_type = 'SELL'`,
    [officeId],
  );
  const {
    rows: [{ rentlistings }],
  } = await pool.query(
    `SELECT COUNT(*) AS rentlistings
     FROM listing_token lt
     JOIN property p ON p.id = lt.property_id
     WHERE p.office_id = $1 AND lt.list_type = 'RENT'`,
    [officeId],
  );
  const {
    rows: [{ totaldeals }],
  } = await pool.query(
    `SELECT COUNT(*) AS totaldeals
     FROM transaction t
     JOIN agent a ON a.agent_id = t.agent_id
     WHERE a.office_id = $1`,
    [officeId],
  );
  const {
    rows: [{ totalrevenue }],
  } = await pool.query(
    `SELECT COALESCE(SUM(t.amount), 0) AS totalrevenue
     FROM transaction t
     JOIN agent a ON a.agent_id = t.agent_id
     WHERE a.office_id = $1`,
    [officeId],
  );
  const {
    rows: [{ monthlyrevenue }],
  } = await pool.query(
    `SELECT COALESCE(SUM(t.amount), 0) AS monthlyrevenue
     FROM transaction t
     JOIN agent a ON a.agent_id = t.agent_id
     WHERE a.office_id = $1 AND t.transaction_date >= $2`,
    [officeId, thirtyDaysAgo],
  );

  const activeInSell = Number(selllistings);
  const activeInRent = Number(rentlistings);

  return {
    totalAgents: Number(totalagents),
    activeAgents: Number(activeagents),
    totalProperties: Number(totalproperties),
    totalListings: Number(totallistings),
    activeListings: activeInSell + activeInRent,
    soldListings: Number(soldlistings),
    rentedListings: Number(rentedlistings),
    activeInSell,
    activeInRent,
    totalDeals: Number(totaldeals),
    totalRevenue: Number(totalrevenue),
    monthlyRevenue: Number(monthlyrevenue),
  };
};

export const getAgents = async (currentUser) => {
  await ensureOfficeExists(currentUser.id);
  const { rows } = await pool.query(
    `SELECT a.agent_id, u.username, up.phone, a.status
     FROM agent a
     JOIN "user" u ON u.id = a.agent_id
     JOIN user_profile up ON up.user_id = u.id
     WHERE a.office_id = $1`,
    [currentUser.id],
  );

  return rows.map((r) => ({
    agentId: Number(r.agent_id),
    name: r.username,
    totalDeals: null,
    score: null,
    phone: Number(r.phone),
    status: r.status,
    rating: 0.0,
  }));
};

export const getTopAgents = async (currentUser) => {
  if (currentUser.userType !== "OFFICE") {
    throwErr(403, "Only office can access");
  }

  const { rows } = await pool.query(
    `SELECT a.agent_id, up.name, p.deals AS total_deals, p.score, up.phone, a.status, p.user_rating AS rating
     FROM agent a
     JOIN "user" u ON u.id = a.agent_id
     JOIN user_profile up ON up.user_id = u.id
     JOIN performance p ON p.agent_id = a.agent_id
     WHERE a.office_id = $1
     ORDER BY p.score DESC, p.user_rating DESC
     LIMIT 5`,
    [currentUser.id],
  );

  return rows.map((r) => ({
    agentId: Number(r.agent_id),
    name: r.name,
    totalDeals: Number(r.total_deals ?? 0),
    score: Number(r.score ?? 0),
    phone: Number(r.phone),
    status: r.status,
    rating: Number(r.rating ?? 0),
  }));
};
