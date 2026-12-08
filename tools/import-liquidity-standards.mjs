/**
 * 把流动性数据标准和字段绑定从一个库复制到另一个库。
 *
 * 只写 liquidity_data_standard 和 liquidity_product_field.standard_code：
 * - 标准按 (jurisdiction, rule_version, standard_code) upsert；
 * - 字段绑定按 (jurisdiction, rule_version, product_code, field_code) 更新 standard_code；
 * - 不增删产品，不改参数表、名单、规则或其他列。
 *
 * 用法：
 *   node tools/import-liquidity-standards.mjs --from rwa --to rwa_qa --dry-run
 *   node tools/import-liquidity-standards.mjs --from rwa --to rwa_qa
 */
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "server", "package.json"));
const mysql = require("mysql2/promise");
const envFile = join(root, "server", ".env");
if (existsSync(envFile)) {
  readFileSync(envFile, "utf8").split("\n").forEach((line) => {
    const text = line.trim();
    if (!text || text.startsWith("#")) return;
    const eq = text.indexOf("=");
    if (eq < 0) return;
    const key = text.slice(0, eq).trim();
    if (process.env[key] == null || process.env[key] === "") process.env[key] = text.slice(eq + 1).trim();
  });
}

const args = process.argv.slice(2);
function arg(name, fallback = "") {
  const at = args.indexOf("--" + name);
  return at >= 0 && args[at + 1] && !args[at + 1].startsWith("--") ? args[at + 1] : fallback;
}
const dryRun = args.includes("--dry-run");
const fromDb = arg("from", process.env.LIQUIDITY_SOURCE_DATABASE || "rwa");
const toDb = arg("to", process.env.LIQUIDITY_TARGET_DATABASE || "rwa_qa");
const jurisdiction = String(arg("jurisdiction", "HK")).toUpperCase();
const version = arg("version", "HK-SA-2026.1");
for (const name of [fromDb, toDb]) {
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error("库名只能是字母、数字和下划线：" + name);
}
if (fromDb === toDb) throw new Error("来源库和目标库不能相同");

const conn = await mysql.createConnection({
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  charset: "utf8mb4",
  dateStrings: true,
  supportBigNumbers: true
});

const jsonText = (value) => {
  if (value == null) return null;
  return typeof value === "string" ? value : JSON.stringify(value);
};

async function use(db) {
  await conn.query("USE `" + db + "`");
}

async function counts(db) {
  await use(db);
  const [standards] = await conn.query(
    "SELECT COUNT(*) AS n FROM liquidity_data_standard WHERE jurisdiction = ? AND rule_version = ?",
    [jurisdiction, version]
  );
  const [fields] = await conn.query(
    "SELECT COUNT(*) AS n, SUM(standard_code <> '') AS bound FROM liquidity_product_field WHERE jurisdiction = ? AND rule_version = ?",
    [jurisdiction, version]
  );
  const [products] = await conn.query(
    "SELECT COUNT(*) AS n, SUM(status = 'LIVE') AS live FROM liquidity_product WHERE jurisdiction = ? AND rule_version = ?",
    [jurisdiction, version]
  );
  return {
    standards: Number(standards[0].n) || 0,
    fields: Number(fields[0].n) || 0,
    bound: Number(fields[0].bound) || 0,
    products: Number(products[0].n) || 0,
    live: Number(products[0].live) || 0
  };
}

try {
  const before = await counts(toDb);

  await use(fromDb);
  const [standards] = await conn.query(
    `SELECT id, jurisdiction, rule_version, standard_code, name, label, label_en, data_type, value_type,
            dictionary, options_json, unit, precision_digits, nullable, missing_policy, description,
            aliases_json, status, sort_order, updated_at
       FROM liquidity_data_standard
      WHERE jurisdiction = ? AND rule_version = ?
      ORDER BY standard_code`,
    [jurisdiction, version]
  );
  const [fields] = await conn.query(
    `SELECT jurisdiction, rule_version, product_code, field_code, standard_code
       FROM liquidity_product_field
      WHERE jurisdiction = ? AND rule_version = ? AND standard_code <> ''
      ORDER BY product_code, field_code`,
    [jurisdiction, version]
  );

  await use(toDb);
  const [existingFields] = await conn.query(
    `SELECT product_code, field_code
       FROM liquidity_product_field
      WHERE jurisdiction = ? AND rule_version = ?`,
    [jurisdiction, version]
  );
  const targetKeys = new Set(existingFields.map((row) => row.product_code + "\n" + row.field_code));
  const missingFields = fields.filter((row) => !targetKeys.has(row.product_code + "\n" + row.field_code));

  console.log(JSON.stringify({
    mode: dryRun ? "dry-run" : "apply",
    source: { database: fromDb, standards: standards.length, bindings: fields.length },
    targetBefore: before,
    missingTargetFields: missingFields.length
  }, null, 2));

  if (missingFields.length) {
    console.error("目标库缺少字段行，未写入：" + missingFields.slice(0, 10).map((row) => row.product_code + "." + row.field_code).join("、"));
    process.exitCode = 1;
  } else if (!dryRun) {
    await conn.beginTransaction();
    try {
      for (const row of standards) {
        await conn.query(
          `INSERT INTO liquidity_data_standard
             (id, jurisdiction, rule_version, standard_code, name, label, label_en, data_type, value_type,
              dictionary, options_json, unit, precision_digits, nullable, missing_policy, description,
              aliases_json, status, sort_order, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             name = VALUES(name), label = VALUES(label), label_en = VALUES(label_en),
             data_type = VALUES(data_type), value_type = VALUES(value_type), dictionary = VALUES(dictionary),
             options_json = VALUES(options_json), unit = VALUES(unit), precision_digits = VALUES(precision_digits),
             nullable = VALUES(nullable), missing_policy = VALUES(missing_policy), description = VALUES(description),
             aliases_json = VALUES(aliases_json), status = VALUES(status), sort_order = VALUES(sort_order),
             updated_at = VALUES(updated_at)`,
          [
            row.id, row.jurisdiction, row.rule_version, row.standard_code, row.name, row.label, row.label_en,
            row.data_type, row.value_type, row.dictionary, jsonText(row.options_json), row.unit,
            row.precision_digits, row.nullable, row.missing_policy, row.description,
            jsonText(row.aliases_json), row.status, row.sort_order, row.updated_at
          ]
        );
      }
      for (const row of fields) {
        await conn.query(
          `UPDATE liquidity_product_field
              SET standard_code = ?
            WHERE jurisdiction = ? AND rule_version = ? AND product_code = ? AND field_code = ?`,
          [row.standard_code, row.jurisdiction, row.rule_version, row.product_code, row.field_code]
        );
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    }
  }

  const after = await counts(toDb);
  console.log(JSON.stringify({ targetAfter: after, changed: {
    standards: after.standards - before.standards,
    bound: after.bound - before.bound
  } }, null, 2));
} finally {
  await conn.end();
}
