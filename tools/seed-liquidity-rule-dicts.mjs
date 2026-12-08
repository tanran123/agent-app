/**
 * 从现有 liquidity_rule.result_text 汇总流动性规则结果字典。
 *
 * 只生成 / 更新 liquidity_dictionary 和 liquidity_dictionary_item，
 * 不改规则、不改 condition_text，也不碰 QA 数据库。
 *
 * 用法：
 *   node tools/seed-liquidity-rule-dicts.mjs --dry-run
 *   node tools/seed-liquidity-rule-dicts.mjs --version HK-SA-2026.1 --jurisdiction HK
 */

import { pool, query } from "../server/src/db.js";

function argument(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const VERSION = argument("version", "HK-SA-2026.1");
const JURISDICTION = argument("jurisdiction", "HK").toUpperCase();
const DRY_RUN = process.argv.includes("--dry-run");

const DICTS = [
  { code: "DICT_LQ_RULE_STATUS", name: "流动性规则资格状态", labels: { ELIGIBLE: "合格", INELIGIBLE: "不合格", REVIEW: "待复核", NOT_APPLICABLE: "不适用" } },
  { code: "DICT_LQ_RULE_DISPOSITION", name: "流动性规则处置动作", labels: { INCLUDE: "纳入", EXCLUDE: "排除", HOLD: "暂缓", SKIP: "跳过" } },
  { code: "DICT_LQ_REASON_CODE", name: "流动性规则原因码" },
  { code: "DICT_LQ_HQLA_LEVEL", name: "HQLA 等级", labels: { LEVEL_1: "一级", LEVEL_2A: "二级 A", LEVEL_2B: "二级 B" } },
  { code: "DICT_LQ_FLOW_CATEGORY", name: "现金流入流出类别" },
  { code: "DICT_LQ_RESULT_KEY", name: "流动性规则结果键" }
];

function resultValue(text, key) {
  const match = String(text || "").match(new RegExp("(?:^|,\\s*)" + key + "\\s*:\\s*([^,]+)"));
  return match ? match[1].trim() : "";
}

function stamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
    pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
}

const rows = await query(
  "SELECT rule_id, rule_type, result_text FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? ORDER BY rule_id",
  [JURISDICTION, VERSION]
);
if (!rows.length) throw new Error("没有找到规则：" + JURISDICTION + " / " + VERSION);

const values = {
  DICT_LQ_RULE_STATUS: new Set(),
  DICT_LQ_RULE_DISPOSITION: new Set(),
  DICT_LQ_REASON_CODE: new Set(),
  DICT_LQ_HQLA_LEVEL: new Set(),
  DICT_LQ_FLOW_CATEGORY: new Set(),
  DICT_LQ_RESULT_KEY: new Set()
};
for (const row of rows) {
  const text = row.result_text || "";
  const status = resultValue(text, "status");
  const disposition = resultValue(text, "disposition");
  const reason = resultValue(text, "reason_code");
  const level = resultValue(text, "level");
  const category = resultValue(text, "category");
  const resultKey = resultValue(text, "result_key");
  if (status) values.DICT_LQ_RULE_STATUS.add(status);
  if (disposition) values.DICT_LQ_RULE_DISPOSITION.add(disposition);
  if (reason) values.DICT_LQ_REASON_CODE.add(reason);
  if (level) values.DICT_LQ_HQLA_LEVEL.add(level);
  if (category) values.DICT_LQ_FLOW_CATEGORY.add(category);
  if (resultKey) values.DICT_LQ_RESULT_KEY.add(resultKey);
}

console.log("version:", JURISDICTION, VERSION, "rules:", rows.length, "dryRun:", DRY_RUN);
for (const spec of DICTS) {
  const items = [...values[spec.code]].sort();
  console.log(spec.code, spec.name, "items:", items.length, items.slice(0, 8).join(", ") + (items.length > 8 ? " ..." : ""));
}

if (DRY_RUN) {
  await pool.end();
  process.exit(0);
}

const now = stamp();
for (const spec of DICTS) {
  const items = [...values[spec.code]].sort();
  if (!items.length) continue;
  await query(
    `INSERT INTO liquidity_dictionary
       (id, jurisdiction, rule_version, dict_code, dict_name, description, dict_type, product_code, status, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'RULE_RESULT', '', 'ACTIVE', ?)
     ON DUPLICATE KEY UPDATE
       dict_name = VALUES(dict_name), description = VALUES(description), dict_type = 'RULE_RESULT',
       status = 'ACTIVE', updated_at = VALUES(updated_at)`,
    [
      `${JURISDICTION}-liquidity-${VERSION}-dict-${spec.code}`,
      JURISDICTION, VERSION, spec.code, spec.name,
      "由脚本从现有 liquidity_rule.result_text 汇总；新增码值需走字典维护。", now
    ]
  );
  for (let index = 0; index < items.length; index += 1) {
    const code = items[index];
    const label = (spec.labels && spec.labels[code]) || code;
    await query(
      `INSERT INTO liquidity_dictionary_item
         (jurisdiction, rule_version, dict_code, item_code, item_name, description, sort_order, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
       ON DUPLICATE KEY UPDATE
         item_name = VALUES(item_name), description = VALUES(description),
         sort_order = VALUES(sort_order), status = 'ACTIVE'`,
      [JURISDICTION, VERSION, spec.code, code, label, "现有规则结果值种子", (index + 1) * 10]
    );
  }
}

const summary = await query(
  `SELECT d.dict_code, COUNT(i.id) AS n
     FROM liquidity_dictionary d
     LEFT JOIN liquidity_dictionary_item i
       ON i.jurisdiction = d.jurisdiction AND i.rule_version = d.rule_version AND i.dict_code = d.dict_code
    WHERE d.jurisdiction = ? AND d.rule_version = ? AND d.dict_type = 'RULE_RESULT'
    GROUP BY d.dict_code ORDER BY d.dict_code`,
  [JURISDICTION, VERSION]
);
console.log("seeded:", summary);
await pool.end();
