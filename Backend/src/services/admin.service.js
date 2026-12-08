import pool from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const formatLocalDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getTopAgentsList = async () => {
  const { rows } = await pool.query(
    `SELECT a.agent_id, up.name, p.deals AS total_deals, p.score, up.phone, a.status, p.user_rating AS rating
     FROM agent a
     JOIN "user" u ON u.id = a.agent_id
     JOIN user_profile up ON up.user_id = u.id
     JOIN performance p ON p.agent_id = a.agent_id
     ORDER BY p.score DESC, p.user_rating DESC
     LIMIT 5`,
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

export const getDashboard = async () => {
  const { rows: recentRows } = await pool.query(
    `SELECT t.tid, t.amount, t.transaction_date, t.type, t.mode,
            buy_up.name AS buyer_name, sel_up.name AS seller_name, p.city AS property_city
     FROM transaction t
     JOIN user_profile buy_up ON buy_up.user_id = t.buyer_id
     JOIN user_profile sel_up ON sel_up.user_id = t.seller_id
     JOIN listing_token lt ON lt.id = t.token_id
     JOIN property p ON p.id = lt.property_id
     ORDER BY t.transaction_date DESC
     LIMIT 5`,
  );

  const recentTransactions = recentRows.map((t) => ({
    transactionId: Number(t.tid),
    amount: Number(t.amount),
    date: t.transaction_date,
    buyerName: t.buyer_name,
    sellerName: t.seller_name,
    propertyCity: t.property_city,
    type: t.type,
    mode: t.mode,
  }));

  const {
    rows: [{ totalusers }],
  } = await pool.query('SELECT COUNT(*) AS totalusers FROM "user"');
  const {
    rows: [{ totalagents }],
  } = await pool.query(
    `SELECT COUNT(*) AS totalagents
     FROM "user" u
     JOIN user_profile up ON up.user_id = u.id
     WHERE up.user_type = 'AGENT'`,
  );
  const {
    rows: [{ totalproperties }],
  } = await pool.query("SELECT COUNT(*) AS totalproperties FROM property");
  const {
    rows: [{ activelistings }],
  } = await pool.query("SELECT COUNT(*) AS activelistings FROM listing_token WHERE status = 'ACTIVE'");
  const {
    rows: [{ soldlistings }],
  } = await pool.query(
    "SELECT COUNT(*) AS soldlistings FROM listing_token WHERE list_type = 'SELL' AND status = 'INACTIVE'",
  );
  const {
    rows: [{ rentedlistings }],
  } = await pool.query(
    "SELECT COUNT(*) AS rentedlistings FROM listing_token WHERE list_type = 'RENT' AND status = 'INACTIVE'",
  );
  const {
    rows: [{ activeinsold }],
  } = await pool.query(
    "SELECT COUNT(*) AS activeinsold FROM listing_token WHERE list_type = 'SELL' AND status = 'ACTIVE'",
  );
  const {
    rows: [{ activeinrent }],
  } = await pool.query(
    "SELECT COUNT(*) AS activeinrent FROM listing_token WHERE list_type = 'RENT' AND status = 'ACTIVE'",
  );
  const {
    rows: [{ totalrevenue }],
  } = await pool.query("SELECT COALESCE(SUM(amount), 0) AS totalrevenue FROM transaction");

  return {
    totalUsers: Number(totalusers),
    totalAgents: Number(totalagents),
    totalProperties: Number(totalproperties),
    activeListings: Number(activelistings),
    soldListings: Number(soldlistings),
    rentedListings: Number(rentedlistings),
    activeInSold: Number(activeinsold),
    activeInRent: Number(activeinrent),
    totalRevenue: Number(totalrevenue),
    agents: await getTopAgentsList(),
    recentTransactions,
  };
};

export const activateAgent = async (agentId) => {
  const res = await pool.query("UPDATE agent SET status = 'ACTIVE' WHERE agent_id = $1", [agentId]);
  if (res.rowCount === 0) {
    throwErr(404, "Agent not found");
  }
};

export const deactivateAgent = async (agentId) => {
  const res = await pool.query("UPDATE agent SET status = 'INACTIVE' WHERE agent_id = $1", [agentId]);
  if (res.rowCount === 0) {
    throwErr(404, "Agent not found");
  }
};

export const getRevenueAnalytics = async () => {
  const now = new Date();
  const thirtyDaysAgo = formatLocalDate(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
  const sevenDaysAgo = formatLocalDate(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000));

  const {
    rows: [{ totalrevenue }],
  } = await pool.query("SELECT COALESCE(SUM(amount), 0) AS totalrevenue FROM transaction");
  const {
    rows: [{ monthlyrevenue }],
  } = await pool.query(
    "SELECT COALESCE(SUM(amount), 0) AS monthlyrevenue FROM transaction WHERE transaction_date >= $1",
    [thirtyDaysAgo],
  );
  const {
    rows: [{ weeklyrevenue }],
  } = await pool.query(
    "SELECT COALESCE(SUM(amount), 0) AS weeklyrevenue FROM transaction WHERE transaction_date >= $1",
    [sevenDaysAgo],
  );
  const {
    rows: [{ revenuefromsell }],
  } = await pool.query(
    `SELECT COALESCE(SUM(t.amount), 0) AS revenuefromsell
     FROM transaction t
     JOIN listing_token lt ON lt.id = t.token_id
     WHERE lt.list_type = 'SELL'`,
  );
  const {
    rows: [{ revenuefromrent }],
  } = await pool.query(
    `SELECT COALESCE(SUM(t.amount), 0) AS revenuefromrent
     FROM transaction t
     JOIN listing_token lt ON lt.id = t.token_id
     WHERE lt.list_type = 'RENT'`,
  );

  return {
    totalRevenue: Number(totalrevenue),
    monthlyRevenue: Number(monthlyrevenue),
    weeklyRevenue: Number(weeklyrevenue),
    revenueFromSell: Number(revenuefromsell),
    revenueFromRent: Number(revenuefromrent),
  };
};

export const getDealsAnalytics = async () => {
  const now = new Date();
  const today = formatLocalDate(now);
  const sevenDaysAgo = formatLocalDate(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000));
  const thirtyDaysAgo = formatLocalDate(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));

  const {
    rows: [{ totaltransactions }],
  } = await pool.query("SELECT COUNT(*) AS totaltransactions FROM transaction");
  const {
    rows: [{ fullpayments }],
  } = await pool.query("SELECT COUNT(*) AS fullpayments FROM transaction WHERE type = 'FULL'");
  const {
    rows: [{ advancepayments }],
  } = await pool.query("SELECT COUNT(*) AS advancepayments FROM transaction WHERE type = 'ADVANCE'");
  const {
    rows: [{ selldeals }],
  } = await pool.query(
    `SELECT COUNT(*) AS selldeals
     FROM transaction t
     JOIN listing_token lt ON lt.id = t.token_id
     WHERE lt.list_type = 'SELL'`,
  );
  const {
    rows: [{ rentdeals }],
  } = await pool.query(
    `SELECT COUNT(*) AS rentdeals
     FROM transaction t
     JOIN listing_token lt ON lt.id = t.token_id
     WHERE lt.list_type = 'RENT'`,
  );
  const {
    rows: [{ todaydeals }],
  } = await pool.query("SELECT COUNT(*) AS todaydeals FROM transaction WHERE transaction_date >= $1", [
    today,
  ]);
  const {
    rows: [{ weeklydeals }],
  } = await pool.query("SELECT COUNT(*) AS weeklydeals FROM transaction WHERE transaction_date >= $1", [
    sevenDaysAgo,
  ]);
  const {
    rows: [{ monthlydeals }],
  } = await pool.query("SELECT COUNT(*) AS monthlydeals FROM transaction WHERE transaction_date >= $1", [
    thirtyDaysAgo,
  ]);
  const {
    rows: [{ totalamount }],
  } = await pool.query("SELECT COALESCE(SUM(amount), 0) AS totalamount FROM transaction");
  const {
    rows: [{ averagedealamount }],
  } = await pool.query("SELECT COALESCE(AVG(amount), 0) AS averagedealamount FROM transaction");

  return {
    totalTransactions: Number(totaltransactions),
    fullPayments: Number(fullpayments),
    advancePayments: Number(advancepayments),
    sellDeals: Number(selldeals),
    rentDeals: Number(rentdeals),
    todayDeals: Number(todaydeals),
    weeklyDeals: Number(weeklydeals),
    monthlyDeals: Number(monthlydeals),
    totalAmount: Number(totalamount),
    averageDealAmount: Number(averagedealamount),
  };
};

export const getTopAgents = async () => {
  return getTopAgentsList();
};

export const runQuery = async (sql) => {
  if (!sql || !sql.trim()) {
    throwErr(400, "Query cannot be empty");
  }

  let cleanSql = sql.trim();
  if (cleanSql.endsWith(";")) {
    cleanSql = cleanSql.slice(0, -1).trim();
  }

  if (!cleanSql.toLowerCase().startsWith("select")) {
    throwErr(400, "Only SELECT queries allowed");
  }

  if (cleanSql.includes(";")) {
    throwErr(400, "Multiple SQL statements are not allowed");
  }

  try {
    const result = await pool.query(cleanSql);
    const rows = result.rows || [];
    const columns =
      rows.length > 0
        ? Object.keys(rows[0])
        : result.fields
          ? result.fields.map((f) => f.name)
          : [];

    return {
      success: true,
      message: "Query executed successfully",
      columns,
      data: rows,
    };
  } catch (err) {
    return {
      success: false,
      message: `Query execution failed: ${err.message}`,
      columns: [],
      data: [],
    };
  }
};
