import pool from "../config/dbConnect.js";
import throwErr from "../utils/throwErr.js";

const formatLocalDate = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const getBestPropertySold = async (agentId) => {
  const { rows } = await pool.query(
    `SELECT p.id AS property_id, p.house_no, p.description, p.locality, p.area,
            p.city, p.pin, p.size, p.type, p.bhk,
            lt.price AS listing_price, lt.list_type AS listing_type
     FROM transaction t
     JOIN listing_token lt ON lt.id = t.token_id
     JOIN property p ON p.id = lt.property_id
     WHERE t.agent_id = $1
     ORDER BY t.amount DESC
     LIMIT 1`,
    [agentId],
  );

  if (rows.length === 0) return null;
  const r = rows[0];

  return {
    propertyDetail: {
      propertyId: Number(r.property_id),
      houseNo: r.house_no,
      description: r.description,
      locality: r.locality,
      area: r.area,
      city: r.city,
      pin: Number(r.pin),
      size: Number(r.size),
      type: r.type,
      BHK: Number(r.bhk),
    },
    listingDetail: {
      listingPrice: Number(r.listing_price),
      listingType: r.listing_type,
      city: null,
    },
  };
};

const fetchAgentById = async (agentId) => {
  const { rows } = await pool.query(
    `SELECT a.agent_id, a.commission_rate, a.experience, a.licence_number, a.status, a.office_id,
            u.email, up.name, up.phone, up.profileurl
     FROM agent a
     JOIN "user" u ON u.id = a.agent_id
     JOIN user_profile up ON up.user_id = u.id
     WHERE a.agent_id = $1
     LIMIT 1`,
    [agentId],
  );
  return rows[0] || null;
};

const buildAgentPerformanceDTO = async (agentRow) => {
  const {
    rows: [{ activedeals }],
  } = await pool.query(
    "SELECT COUNT(*) AS activedeals FROM listing_token WHERE agent_id = $1 AND status = 'ACTIVE'",
    [agentRow.agent_id],
  );

  const { rows: perfRows } = await pool.query(
    "SELECT deals, total_sales, score, user_rating, deals_left FROM performance WHERE agent_id = $1 LIMIT 1",
    [agentRow.agent_id],
  );
  if (perfRows.length === 0) {
    throwErr(404, "Performance not found");
  }
  const perf = perfRows[0];

  return {
    agentId: Number(agentRow.agent_id),
    agentName: agentRow.name,
    agentStatus: agentRow.status,
    profileUrl: agentRow.profileurl,
    phone: String(agentRow.phone),
    email: agentRow.email,
    experience: String(agentRow.experience),
    commissionRate: String(agentRow.commission_rate),
    total_deals: Number(perf.deals),
    totalSales: Number(perf.total_sales),
    score: Number(perf.score),
    user_rating: Number(perf.user_rating ?? 0),
    deals_left: Number(perf.deals_left),
    activeDeals: Number(activedeals),
  };
};

export const getMyDashboard = async (currentUser) => {
  const agent = await fetchAgentById(currentUser.id);
  if (!agent) {
    throwErr(404, "Agent not found");
  }

  const now = new Date();
  const monthStart = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1));

  const {
    rows: [{ totallistings }],
  } = await pool.query("SELECT COUNT(*) AS totallistings FROM listing_token WHERE agent_id = $1", [
    agent.agent_id,
  ]);
  const {
    rows: [{ activelistings }],
  } = await pool.query(
    "SELECT COUNT(*) AS activelistings FROM listing_token WHERE agent_id = $1 AND status = 'ACTIVE'",
    [agent.agent_id],
  );
  const {
    rows: [{ soldlistings }],
  } = await pool.query(
    "SELECT COUNT(*) AS soldlistings FROM listing_token WHERE agent_id = $1 AND status = 'INACTIVE'",
    [agent.agent_id],
  );
  const {
    rows: [{ totaldeals }],
  } = await pool.query("SELECT COUNT(*) AS totaldeals FROM transaction WHERE agent_id = $1", [
    agent.agent_id,
  ]);
  const {
    rows: [{ monthlydeals }],
  } = await pool.query(
    "SELECT COUNT(*) AS monthlydeals FROM transaction WHERE agent_id = $1 AND transaction_date >= $2",
    [agent.agent_id, monthStart],
  );
  const {
    rows: [{ totalrevenue }],
  } = await pool.query(
    "SELECT COALESCE(SUM(amount), 0) AS totalrevenue FROM transaction WHERE agent_id = $1",
    [agent.agent_id],
  );
  const {
    rows: [{ monthlyrevenue }],
  } = await pool.query(
    "SELECT COALESCE(SUM(amount), 0) AS monthlyrevenue FROM transaction WHERE agent_id = $1 AND transaction_date >= $2",
    [agent.agent_id, monthStart],
  );

  const totalRevNum = Number(totalrevenue || 0);
  const monthlyRevNum = Number(monthlyrevenue || 0);
  const commissionRate = Number(agent.commission_rate);
  const totalDealsNum = Number(totaldeals || 0);

  const { rows: perfRows } = await pool.query(
    "SELECT score, user_rating FROM performance WHERE agent_id = $1 LIMIT 1",
    [agent.agent_id],
  );
  const perf = perfRows[0] || null;

  return {
    totalListings: Number(totallistings),
    activeListings: Number(activelistings),
    soldListings: Number(soldlistings),
    rating: perf ? Number(perf.user_rating ?? 0) : 0,
    performanceScore: perf ? Number(perf.score ?? 0) : 0,
    totalDeals: totalDealsNum,
    dealsThisMonth: Number(monthlydeals),
    totalRevenue: totalRevNum,
    monthlyRevenue: monthlyRevNum,
    totalCommission: (totalRevNum * commissionRate) / 100,
    monthlyCommission: (monthlyRevNum * commissionRate) / 100,
    avgDealValue: totalDealsNum === 0 ? 0 : totalRevNum / totalDealsNum,
    commissionRate,
    bestPropertySold: await getBestPropertySold(agent.agent_id),
  };
};

export const getMyPerformance = async (currentUser) => {
  const agent = await fetchAgentById(currentUser.id);
  if (!agent) {
    throwErr(404, "Agent not found");
  }
  return buildAgentPerformanceDTO(agent);
};

export const getAgentPerformance = async (currentUser, agentId) => {
  const agent = await fetchAgentById(agentId);
  if (!agent) {
    throwErr(404, "Agent not found");
  }

  if (currentUser.userType === "OFFICE" && Number(agent.office_id) !== currentUser.id) {
    throwErr(403, "Access denied");
  }

  return buildAgentPerformanceDTO(agent);
};

export const getAllPerformance = async (currentUser) => {
  let rows = [];
  if (currentUser.userType === "ADMIN") {
    ({ rows } = await pool.query(
      `SELECT a.agent_id, a.commission_rate, a.experience, a.licence_number, a.status, a.office_id,
              u.email, up.name, up.phone, up.profileurl
       FROM agent a
       JOIN "user" u ON u.id = a.agent_id
       JOIN user_profile up ON up.user_id = u.id`,
    ));
  } else {
    ({ rows } = await pool.query(
      `SELECT a.agent_id, a.commission_rate, a.experience, a.licence_number, a.status, a.office_id,
              u.email, up.name, up.phone, up.profileurl
       FROM agent a
       JOIN "user" u ON u.id = a.agent_id
       JOIN user_profile up ON up.user_id = u.id
       WHERE a.office_id = $1`,
      [currentUser.id],
    ));
  }

  return Promise.all(rows.map(buildAgentPerformanceDTO));
};
