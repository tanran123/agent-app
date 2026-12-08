/**
 * 流动性规则条件盘点：只读扫描 liquidity_rule，不改数据。
 * 输出 rule-inventory.csv，用于一期迁移前确认可结构化率。
 *
 * 用法：node tools/audit-liquidity-rule-conditions.mjs [--version HK-SA-2026.1] [--jurisdiction HK]
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pool, query } from "../server/src/db.js";
import { parseConditionText } from "../server/src/liquidityRuleModel.js";

function argument(name, fallback) {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const VERSION = argument("version", "HK-SA-2026.1");
const JURISDICTION = argument("jurisdiction", "HK").toUpperCase();

function csv(value) {
  return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
}

function walk(node, out) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node.children)) {
    node.children.forEach((child) => walk(child, out));
    return;
  }
  out.push(node);
}

const [rules, fields, lists, dicts] = await Promise.all([
  query("SELECT rule_id, package_id, rule_type, condition_text, products_json FROM liquidity_rule WHERE jurisdiction = ? AND rule_version = ? ORDER BY package_id, rule_id", [JURISDICTION, VERSION]),
  query("SELECT product_code, field_code FROM liquidity_product_field WHERE jurisdiction = ? AND rule_version = ?", [JURISDICTION, VERSION]),
  query("SELECT list_id FROM liquidity_list WHERE jurisdiction = ? AND rule_version = ?", [JURISDICTION, VERSION]),
  query("SELECT dict_code FROM liquidity_dictionary WHERE jurisdiction = ? AND rule_version = ?", [JURISDICTION, VERSION])
]);
const fieldSet = new Set(fields.map((row) => row.field_code));
const listSet = new Set(lists.map((row) => row.list_id));
const dictSet = new Set(dicts.map((row) => row.dict_code));

const rows = [];
const literalListRules = [];
const nullCheckRules = [];
const unknownFields = [];
let structured = 0;
let fallback = 0;

for (const rule of rules) {
  const parsed = parseConditionText(rule.condition_text);
  const atoms = [];
  if (parsed.ok) walk(parsed.condition, atoms);
  const fieldsUsed = [...new Set(atoms.map((node) => node.field).filter(Boolean))];
  const fieldProblems = fieldsUsed.filter((field) => !fieldSet.has(field));
  const literalLists = atoms.filter((node) => node.literalList).map((node) => node.field);
  const nullChecks = atoms.filter((node) => node.operator === "is_null" || node.operator === "is_not_null").map((node) => node.field);
  if (literalLists.length) literalListRules.push({ ruleId: rule.rule_id, fields: literalLists });
  if (nullChecks.length) nullCheckRules.push({ ruleId: rule.rule_id, fields: nullChecks });
  if (fieldProblems.length) unknownFields.push({ ruleId: rule.rule_id, fields: fieldProblems });
  if (parsed.ok) structured += 1; else fallback += 1;
  rows.push({
    rule_id: rule.rule_id,
    package_id: rule.package_id,
    rule_type: rule.rule_type,
    condition_text: rule.condition_text || "",
    parse_status: parsed.ok ? "STRUCTURED" : "TEXT_FALLBACK",
    parse_error: parsed.ok ? "" : parsed.error,
    atom_count: atoms.length,
    field_count: fieldsUsed.length,
    fields: fieldsUsed.join("|"),
    literal_list_fields: literalLists.join("|"),
    null_check_fields: nullChecks.join("|"),
    unknown_fields: fieldProblems.join("|"),
    list_refs_known: atoms.filter((node) => node.listId).every((node) => listSet.has(node.listId)) ? "yes" : "no",
    dict_refs_known: atoms.filter((node) => node.dictCode).every((node) => dictSet.has(node.dictCode)) ? "yes" : "no"
  });
}

const headers = Object.keys(rows[0] || {});
const csvText = [headers.map(csv).join(","), ...rows.map((row) => headers.map((key) => csv(row[key])).join(","))].join("\n");
const outDir = join(process.cwd(), "output", "design", "liquidity-rule-editor-20261207");
mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, "rule-inventory.csv");
writeFileSync(outFile, csvText + "\n", "utf8");

console.log(JSON.stringify({
  version: VERSION,
  jurisdiction: JURISDICTION,
  total: rows.length,
  structured,
  fallback,
  literalListRules,
  nullCheckRules,
  unknownFields,
  output: outFile
}, null, 2));
await pool.end();
