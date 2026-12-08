import pool from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const formatLocalDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getFromDate = (type, now) => {
  const d = new Date(now);
  switch (type) {
    case "WEEKLY":
      d.setDate(d.getDate() - 70);
      return formatLocalDate(d);
    case "MONTHLY":
      d.setMonth(d.getMonth() - 10);
      return formatLocalDate(d);
    case "YEARLY":
      d.setFullYear(d.getFullYear() - 10);
      return formatLocalDate(d);
    default:
      d.setMonth(d.getMonth() - 6);
      return formatLocalDate(d);
  }
};

const getChartData = async (userType, userId, type, from, to) => {
  let labelExpr;
  if (type === "WEEKLY") {
    labelExpr =
      userType === "OFFICE"
        ? "CONCAT('Week ', EXTRACT(YEAR FROM t.transaction_date)::int, '-W', EXTRACT(WEEK FROM t.transaction_date)::int)"
        : "CONCAT('Week ', EXTRACT(YEAR FROM t.transaction_date)::int, '-', EXTRACT(WEEK FROM t.transaction_date)::int)";
  } else if (type === "MONTHLY") {
    labelExpr =
      "CONCAT(EXTRACT(YEAR FROM t.transaction_date)::int, '-', EXTRACT(MONTH FROM t.transaction_date)::int)";
  } else if (type === "YEARLY") {
    labelExpr = "CAST(EXTRACT(YEAR FROM t.transaction_date)::int AS TEXT)";
  } else {
    throwErr(400, "Invalid type");
  }

  let whereClause = "WHERE t.transaction_date BETWEEN $1 AND $2";
  let joinClause = "";
  const params = [from, to];

  if (userType === "ADMIN") {
    // no extra filter
  } else if (userType === "AGENT") {
    whereClause += " AND t.agent_id = $3";
    params.push(userId);
  } else if (userType === "OFFICE") {
    joinClause = "JOIN agent a ON a.agent_id = t.agent_id";
    whereClause += " AND a.office_id = $3";
    params.push(userId);
  } else {
    throwErr(403, "Invalid user type");
  }

  const { rows } = await pool.query(
    `SELECT ${labelExpr} AS label, SUM(t.amount * 1.0) AS revenue
     FROM transaction t
     ${joinClause}
     ${whereClause}
     GROUP BY ${labelExpr}
     ORDER BY ${labelExpr}`,
    params,
  );

  return rows.map((r) => ({
    label: String(r.label),
    revenue: Number(r.revenue),
  }));
};

export const getRevenueAnalytics = async (currentUser, rawType = "MONTHLY") => {
  const type = String(rawType || "MONTHLY").toUpperCase();
  const now = new Date();
  const to = formatLocalDate(now);
  const from = getFromDate(type, now);

  const chart = await getChartData(currentUser.userType, currentUser.id, type, from, to);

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
    chart,
  };
};
