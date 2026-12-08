import pg from "pg";

const { Pool, types } = pg;

// Keep DATE columns (OID 1082) as 'YYYY-MM-DD' strings to match Spring Boot LocalDate
types.setTypeParser(1082, (val) => val);
// Parse INT8 / BIGINT (OID 20) as JS Number (all IDs & counts fit safely within 53-bit integer range)
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
// Parse FLOAT4 (OID 700), FLOAT8 (OID 701), NUMERIC (OID 1700) as JS Number
types.setTypeParser(700, (val) => (val === null ? null : Number(val)));
types.setTypeParser(701, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));

const buildPoolConfig = () => {
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    const parsed = new URL(databaseUrl);
    const sslMode = parsed.searchParams.get("sslmode") || parsed.searchParams.get("ssl-mode");
    const useSsl =
      process.env.DB_SSL === "true" ||
      (sslMode && sslMode.toLowerCase() !== "disable" && sslMode.toLowerCase() !== "false");

    const config = {
      host: parsed.hostname,
      port: Number(parsed.port || 5432),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname && parsed.pathname !== "/" ? parsed.pathname.slice(1) : "postgres",
      max: 10,
    };

    if (useSsl) {
      config.ssl = { rejectUnauthorized: false };
    }

    return config;
  }

  const config = {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "postgres",
    max: 10,
  };

  if (process.env.DB_SSL === "true") {
    config.ssl = { rejectUnauthorized: false };
  }

  return config;
};

export const getDbName = () => {
  if (process.env.DATABASE_URL?.trim()) {
    const parsed = new URL(process.env.DATABASE_URL.trim());
    return parsed.pathname && parsed.pathname !== "/" ? parsed.pathname.slice(1) : "postgres";
  }
  return process.env.DB_NAME || "postgres";
};

const pool = new Pool(buildPoolConfig());

export const dbConnect = async () => {
  try {
    const client = await pool.connect();
    await client.query("SELECT 1");
    client.release();
    console.log(`Database Connected: PostgreSQL (${getDbName()})`);
  } catch (err) {
    console.error("Database connection failed:", err.message);
    process.exit(1);
  }
};

export const withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

export default pool;
