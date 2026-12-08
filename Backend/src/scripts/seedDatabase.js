import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import "dotenv/config";
import pool from "../config/dbConnect.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, "data");
const SCHEMA_PATH = path.join(__dirname, "schema.sql");

// Simple RFC-4180 CSV parser that handles quoted fields with commas/escaped quotes
const parseCsv = (filePath) => {
  const raw = fs.readFileSync(filePath, "utf-8").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);
  }

  const [headers, ...records] = rows;
  return { headers, records };
};

const toNullable = (val) => {
  if (val === undefined || val === null || val === "" || val.toUpperCase() === "NULL") {
    return null;
  }
  return val;
};

export const ensureSchema = async () => {
  const sql = fs.readFileSync(SCHEMA_PATH, "utf-8");
  await pool.query(sql);
};

const quoteTable = (name) => (name === "user" ? '"user"' : name);

const seedTable = async (client, tableName, csvFileName, columns, transformRow) => {
  const csvPath = path.join(DATA_DIR, csvFileName);
  const { headers, records } = parseCsv(csvPath);
  const normalizedHeaders = headers.map((h) => h.toLowerCase());

  const values = records.map((rec) => {
    const rowObj = {};
    normalizedHeaders.forEach((h, idx) => {
      rowObj[h] = toNullable(rec[idx]);
    });
    return transformRow ? transformRow(rowObj) : columns.map((c) => rowObj[c]);
  });

  if (values.length === 0) return 0;

  let paramIndex = 1;
  const placeholders = values
    .map(() => `(${columns.map(() => `$${paramIndex++}`).join(", ")})`)
    .join(", ");
  const flatParams = values.flat();
  const colSql = columns.map((c) => `"${c}"`).join(", ");

  await client.query(
    `INSERT INTO ${quoteTable(tableName)} (${colSql}) VALUES ${placeholders}`,
    flatParams,
  );
  return values.length;
};

const syncSequence = async (client, tableName, pkColumn) => {
  const qualified = quoteTable(tableName);
  await client.query(
    `SELECT setval(pg_get_serial_sequence('${qualified}', '${pkColumn}'), COALESCE((SELECT MAX(${pkColumn}) FROM ${qualified}), 1), true)`,
  );
};

export const seedDatabase = async ({ reset = false } = {}) => {
  await ensureSchema();

  const client = await pool.connect();
  try {
    const {
      rows: [{ count }],
    } = await client.query('SELECT COUNT(*) AS count FROM "user"');

    if (Number(count) > 0 && !reset) {
      console.log(`Database already has ${count} users. Skipping seed (pass --reset to re-seed).`);
      return;
    }

    await client.query("BEGIN");

    if (reset) {
      await client.query(
        'TRUNCATE TABLE refresh_token, email_otp, performance, images, notification, transaction, listing_token, agent, property, office, user_profile, "user" RESTART IDENTITY CASCADE',
      );
      console.log("Cleared existing tables.");
    }

    const counts = {};
    counts.user = await seedTable(
      client,
      "user",
      "user.csv",
      ["id", "deleted", "email", "password", "provider_id", "provider_type", "username"],
      (r) => [
        Number(r.id),
        Number(r.deleted || 0),
        r.email,
        r.password,
        r.provider_id,
        r.provider_type ? r.provider_type.toUpperCase() : "EMAIL",
        r.username,
      ],
    );

    counts.user_profile = await seedTable(
      client,
      "user_profile",
      "user_profile.csv",
      ["user_id", "area", "city", "name", "phone", "pin", "profileurl", "reg_date", "user_type"],
      (r) => [
        Number(r.user_id),
        r.area ?? "",
        r.city ?? "",
        r.name,
        Number(r.phone || 0),
        Number(r.pin || 0),
        r.profileurl,
        r.reg_date,
        r.user_type ? r.user_type.toUpperCase() : "USER",
      ],
    );

    counts.office = await seedTable(
      client,
      "office",
      "office.csv",
      ["office_id", "location", "office_name", "office_number"],
      (r) => [Number(r.office_id), r.location, r.office_name, r.office_number],
    );

    counts.property = await seedTable(
      client,
      "property",
      "property_updated.csv",
      [
        "id",
        "bhk",
        "area",
        "city",
        "description",
        "house_no",
        "locality",
        "pin",
        "size",
        "type",
        "year_built",
        "office_id",
        "owner_id",
      ],
      (r) => [
        Number(r.id),
        Number(r.bhk),
        r.area,
        r.city,
        r.description,
        r.house_no,
        r.locality,
        Number(r.pin),
        Number(r.size),
        r.type ? r.type.toUpperCase() : "FLAT",
        r.year_built ? Number(r.year_built) : null,
        Number(r.office_id),
        Number(r.owner_id),
      ],
    );

    counts.agent = await seedTable(
      client,
      "agent",
      "agent.csv",
      ["agent_id", "commission_rate", "experience", "licence_number", "status", "office_id"],
      (r) => [
        Number(r.agent_id),
        Number(r.commission_rate),
        Number(r.experience),
        r.licence_number,
        r.status ? r.status.toUpperCase() : "ACTIVE",
        Number(r.office_id),
      ],
    );

    counts.listing_token = await seedTable(
      client,
      "listing_token",
      "listing_token.csv",
      ["id", "description", "listing_date", "list_type", "price", "status", "agent_id", "property_id"],
      (r) => [
        Number(r.id),
        r.description,
        r.listing_date,
        r.list_type ? r.list_type.toUpperCase() : "SELL",
        Number(r.price),
        r.status ? r.status.toUpperCase() : "ACTIVE",
        r.agent_id ? Number(r.agent_id) : null,
        Number(r.property_id),
      ],
    );

    counts.transaction = await seedTable(
      client,
      "transaction",
      "transaction_updated.csv",
      ["tid", "amount", "mode", "transaction_date", "type", "agent_id", "buyer_id", "token_id", "seller_id"],
      (r) => [
        Number(r.tid),
        Number(r.amount),
        r.mode ? r.mode.toUpperCase() : "ONLINE",
        r.transaction_date,
        r.type ? r.type.toUpperCase() : "FULL",
        Number(r.agent_id),
        Number(r.buyer_id),
        Number(r.token_id),
        Number(r.seller_id),
      ],
    );

    counts.notification = await seedTable(
      client,
      "notification",
      "notification.csv",
      ["nid", "date", "message", "status", "time", "type", "receiver_id", "sender_id"],
      (r) => [
        Number(r.nid),
        r.date,
        r.message,
        r.status ? r.status.toUpperCase() : "UNREAD",
        r.time,
        r.type ? r.type.toUpperCase() : "GENERAL",
        Number(r.receiver_id),
        Number(r.sender_id),
      ],
    );

    counts.images = await seedTable(
      client,
      "images",
      "images.csv",
      ["image_id", "date", "url", "pid"],
      (r) => [Number(r.image_id), r.date, r.url, Number(r.pid)],
    );

    counts.performance = await seedTable(
      client,
      "performance",
      "performance.csv",
      ["track_id", "deals_left", "score", "total_sales", "deals", "user_rating", "agent_id"],
      (r) => [
        Number(r.track_id),
        Number(r.deals_left),
        Number(r.score),
        Number(r.total_sales),
        Number(r.deals),
        r.user_rating !== null ? Number(r.user_rating) : 0,
        Number(r.agent_id),
      ],
    );

    await syncSequence(client, "user", "id");
    await syncSequence(client, "property", "id");
    await syncSequence(client, "listing_token", "id");
    await syncSequence(client, "transaction", "tid");
    await syncSequence(client, "notification", "nid");
    await syncSequence(client, "images", "image_id");
    await syncSequence(client, "performance", "track_id");

    await client.query("COMMIT");
    console.log("PostgreSQL database seeded successfully:", counts);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Seeding failed:", err);
    throw err;
  } finally {
    client.release();
  }
};

// Allow direct CLI execution: node src/scripts/seedDatabase.js [--reset]
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const reset = process.argv.includes("--reset");
  seedDatabase({ reset })
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async () => {
      await pool.end().catch(() => {});
      process.exit(1);
    });
}
