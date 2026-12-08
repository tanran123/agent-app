// 把一个监管版本复制成新的草稿版本，供迁移/测试在草稿上改动。
//
// 已发布版本只读，不能直接在其上改配置。本脚本从 --from 版本复制版本行和
// 版本级配置（规则文档、参数表、名单、EAD / CRM 配置、条款关系），生成一个
// --to 草稿版本。默认不复制流动性配置；加 --include-liquidity 会一并复制，
// 供需要创建正式任务的完整草稿使用。不复制发布快照。
//
// 用法（仓库根目录）：
//   node tools/clone-rule-version.mjs --dry-run \
//     --from HK-SA-2026.1 --to HK-SA-2026.1-QADRAFT-EAD-20261208
//   node tools/clone-rule-version.mjs \
//     --from HK-SA-2026.1 --to HK-SA-2026.1-QADRAFT-EAD-20261208
//   node tools/clone-rule-version.mjs --env-file qa/.env.qa --prefix QA_ \
//     --from HK-SA-2026.1 --to HK-SA-2026.1-QADRAFT-EAD-20261208
//
// 参数：
//   --from <版本号>        源版本（默认 HK-SA-2026.1）
//   --to <版本号>          新草稿版本号（必填）
//   --id <版本 id>         新版本 id，默认 rv-<slug(--to)>
//   --name <名称>          默认「源版本名称（EAD 迁移 QA 草稿）」
//   --jurisdiction <地区>  默认 HK
//   --env-file / --prefix  目标环境，同 migrate-hk-ead-fields.mjs
//   --include-liquidity    一并复制流动性产品/字段/规则/参数/名单（默认不复制）
//   --liquidity-from <版本> 流动性配置的来源版本，默认与 --from 相同
//   --replace-liquidity    目标版本已存在时，先删除其流动性配置再按来源重建
//   --dry-run              在事务里复制后回滚，只打印数量
//
// 可重复执行：目标版本已存在且已有配置时跳过，不会重复插入。

import { createHash } from "node:crypto";
import { argument, hasFlag, useTargetEnv } from "./lib/target-env.mjs";

const FROM = argument("from", "HK-SA-2026.1");
const TO = argument("to", "");
const ID = argument("id", "");
const NAME = argument("name", "");
const JURISDICTION = argument("jurisdiction", "HK");
const ENV_FILE = argument("env-file", "server/.env");
const PREFIX = argument("prefix", "");
const DRY = hasFlag("dry-run");
const WITH_LIQUIDITY = hasFlag("include-liquidity");
const REPLACE_LIQUIDITY = hasFlag("replace-liquidity");
const LIQUIDITY_FROM = argument("liquidity-from", FROM);
const ACTOR = argument("actor", "clone-rule-version");

// 只复制 CAR 版本级配置；流动性配置按边界要求不动。
// 流动性配置按 jurisdiction + rule_version 挂靠，与 CAR 的 rule_version_id 不同。
const LIQUIDITY_TABLES = [
  "liquidity_config_meta",
  "liquidity_product",
  "liquidity_product_field",
  "liquidity_product_group",
  "liquidity_field_group",
  "liquidity_dictionary",
  "liquidity_dictionary_item",
  "liquidity_data_standard",
  "liquidity_rule_scope",
  "liquidity_rule",
  "liquidity_param_table",
  "liquidity_param",
  "liquidity_list"
];

const VERSION_TABLES = [
  "rule_parameter_table",
  "rule_list",
  "clause_doc",
  "rule_clause_relation",
  "ead_product_config",
  "ead_product_rule",
  "crm_product_config",
  "crm_slot_column",
  "crm_eligible_type"
];

function fail(message) {
  const error = new Error(message);
  error.scriptError = true;
  return error;
}

function stamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " "
    + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
}

function slug(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function shortHash(value) {
  return createHash("sha1").update(String(value)).digest("hex").slice(0, 8);
}

/** 目标文档 id 保持「地区-kind-名称-文档版本-版本号」的既有形态。 */
function targetDocId(row, targetVersion) {
  const suffix = "-" + FROM;
  const base = row.id && row.id.endsWith(suffix)
    ? row.id.slice(0, -suffix.length) + "-" + targetVersion
    : [row.jurisdiction, row.kind, row.name, row.doc_version, targetVersion].join("-");
  if (base.length <= 120) return base;
  const compact = [row.jurisdiction, row.kind, row.name.slice(0, 20), row.doc_version, shortHash(row.id), targetVersion].join("-");
  return compact.slice(0, 120);
}

async function columnsOf(conn, table) {
  const [rows] = await conn.query("SHOW COLUMNS FROM `" + table + "`");
  // 自增列由数据库生成，复制时不能带原值。
  return new Set(rows.filter((row) => !/auto_increment/i.test(row.Extra || "")).map((row) => row.Field));
}

async function insertRow(conn, table, row, columns) {
  const cols = Object.keys(row).filter((key) => columns.has(key));
  const sql = "INSERT INTO `" + table + "` (" + cols.map((key) => "`" + key + "`").join(", ")
    + ") VALUES (" + cols.map(() => "?").join(", ") + ")";
  const values = cols.map((key) => {
    const value = row[key];
    return value !== null && typeof value === "object" ? JSON.stringify(value) : value;
  });
  await conn.query(sql, values);
}

/** 流动性表的主键是全局 id，且通常内嵌版本号；把版本段替换掉，没有版本段则补哈希。 */
function targetLiquidityId(id, targetVersion, sourceVersion) {
  const text = String(id || "");
  if (sourceVersion && text.includes(sourceVersion)) return text.split(sourceVersion).join(targetVersion);
  const next = text + "-" + shortHash(targetVersion);
  return next.length <= 180 ? next : text.slice(0, 160) + "-" + shortHash(next);
}

function transformLiquidity(table, row, context, columns) {
  const next = { ...row };
  const set = (key, value) => {
    if (columns.has(key)) next[key] = value;
  };
  next.rule_version = context.to;
  if (columns.has("id")) next.id = targetLiquidityId(row.id, context.to, context.liquidityFrom);
  set("updated_at", context.now);
  set("updated_by", ACTOR);
  return next;
}

function transform(table, row, context, columns) {
  const next = { ...row };
  const set = (key, value) => {
    if (columns.has(key)) next[key] = value;
  };
  if (table === "rule_document") {
    next.id = targetDocId(row, context.to);
    context.docIdMap.set(row.id, next.id);
    next.rule_version = context.to;
    set("rule_version_id", context.id);
    set("revision", 1);
    set("updated_at", context.now);
    set("updated_by", ACTOR);
  } else if (table === "rule_parameter_table" || table === "rule_list") {
    // 参数表/名单的 id 是全局主键，复制到新版本时加版本后缀。
    const nextId = row.id + "-" + context.to;
    next.id = nextId.length <= 120 ? nextId : row.id.slice(0, 60) + "-" + shortHash(nextId);
    set("rule_version_id", context.id);
    set("revision", 1);
    set("updated_at", context.now);
    set("updated_by", ACTOR);
  } else if (table === "clause_doc") {
    // 条款主键仍是全局唯一的；复制到草稿时换一个可追溯的新 id。
    next.id = (row.id + "-" + shortHash(row.id + context.to)).slice(0, 32);
    context.clauseIdMap.set(row.id, next.id);
    set("rule_version_id", context.id);
    set("revision", 1);
    set("updated_at", context.now);
    set("updated_by", ACTOR);
  } else if (table === "rule_clause_relation") {
    // clause_id / rule_document_id 指向复制后重新生成的主键，按映射改写。
    if (context.clauseIdMap.has(row.clause_id)) next.clause_id = context.clauseIdMap.get(row.clause_id);
    if (context.docIdMap.has(row.rule_document_id)) next.rule_document_id = context.docIdMap.get(row.rule_document_id);
    set("rule_version_id", context.id);
    set("revision", 1);
  } else {
    set("rule_version_id", context.id);
    if (columns.has("version") && table === "ead_product_config") next.version = context.to;
    set("revision", 1);
    set("updated_at", context.now);
    set("updated_by", ACTOR);
  }
  return next;
}

async function main() {
  const target = useTargetEnv(ENV_FILE, PREFIX);
  if (!TO) throw fail("缺少 --to，例如 --to HK-SA-2026.1-QADRAFT-EAD-20261208");
  if (TO === FROM) throw fail("--to 不能与 --from 相同");
  if (!/QADRAFT|DRAFT/i.test(TO)) {
    throw fail("新版本号建议带 QADRAFT/DRAFT 标识：" + TO);
  }
  const targetId = ID || "rv-" + slug(TO);
  const name = NAME || null;
  const { pool } = await import("../server/src/db.js");
  const conn = await pool.getConnection();
  let committed = false;
  try {
    const [sourceRows] = await conn.query(
      "SELECT * FROM rule_version WHERE jurisdiction = ? AND version = ? LIMIT 1",
      [JURISDICTION, FROM]
    );
    const source = sourceRows[0];
    if (!source) throw fail("源版本不存在：" + JURISDICTION + " / " + FROM + "（" + target.label + "）");
    console.log("目标环境：" + target.label + "（" + target.file + "）" + (DRY ? " · dry-run，事务内回滚" : ""));
    console.log("源版本：" + source.version + "（" + source.id + "，" + source.status + "）");

    const [existingRows] = await conn.query(
      "SELECT * FROM rule_version WHERE jurisdiction = ? AND version = ? LIMIT 1",
      [JURISDICTION, TO]
    );
    const existing = existingRows[0];
    let newId = targetId;
    let liquidityOnly = false;
    if (existing) {
      if (existing.status !== "draft") throw fail("目标版本 " + TO + " 已存在且状态是 " + existing.status + "，不覆盖");
      const [docCount] = await conn.query("SELECT COUNT(*) AS n FROM rule_document WHERE rule_version_id = ?", [existing.id]);
      if (Number(docCount[0].n) > 0) {
        if (WITH_LIQUIDITY && REPLACE_LIQUIDITY) {
          newId = existing.id;
          liquidityOnly = true;
          console.log("目标版本已存在，仅刷新流动性配置：" + existing.version + "（" + existing.id + "）");
        } else {
          console.log("目标版本已存在且有配置：" + existing.version + "（" + existing.id + "），跳过复制");
          return;
        }
      } else {
        newId = existing.id;
        console.log("目标版本已存在但为空，补齐复制：" + existing.version + "（" + existing.id + "）");
      }
    } else {
      const [idRows] = await conn.query("SELECT id FROM rule_version WHERE id = ?", [targetId]);
      if (idRows[0]) throw fail("版本 id 已被占用：" + targetId + "，请用 --id 指定其它 id");
      console.log("新版本：" + TO + "（" + targetId + "，draft）");
    }

    await conn.beginTransaction();
    const now = stamp();
    const context = { to: TO, id: newId, now, liquidityFrom: LIQUIDITY_FROM, docIdMap: new Map(), clauseIdMap: new Map() };

    if (!existing) {
      const versionColumns = await columnsOf(conn, "rule_version");
      const row = { ...source };
      row.id = newId;
      row.version = TO;
      row.name = name || (source.name + "（EAD 迁移 QA 草稿）");
      row.status = "draft";
      row.config_status = "CONFIGURING";
      row.source_version_id = source.id;
      row.revision = 1;
      row.published_at = "";
      row.validated_at = "";
      row.published_snapshot_id = "";
      row.created_by = ACTOR;
      row.updated_by = ACTOR;
      row.created_at = now;
      row.updated_at = now;
      row.changelog = "从 " + source.version + " 复制，用于 EAD 迁移验证；不改动已发布版本。";
      await insertRow(conn, "rule_version", row, versionColumns);
      console.log("  rule_version：1 行");
    }

    if (!liquidityOnly) {
    // 规则文档：优先按 rule_version_id，兼容仅以 rule_version 字符串挂靠的历史行。
    const [docRows] = await conn.query(
      "SELECT * FROM rule_document WHERE rule_version_id = ? OR (jurisdiction = ? AND rule_version = ?)",
      [source.id, JURISDICTION, FROM]
    );
    const docColumns = await columnsOf(conn, "rule_document");
    const [targetDocs] = await conn.query("SELECT COUNT(*) AS n FROM rule_document WHERE rule_version_id = ?", [newId]);
    if (Number(targetDocs[0].n) > 0) {
      console.log("  rule_document：" + targetDocs[0].n + " 行已存在，跳过");
    } else {
      for (const row of docRows) await insertRow(conn, "rule_document", transform("rule_document", row, context, docColumns), docColumns);
      console.log("  rule_document：" + docRows.length + " 行（" + Array.from(new Set(docRows.map((row) => row.kind))).join("、") + "）");
    }

    for (const table of VERSION_TABLES) {
      const columns = await columnsOf(conn, table);
      const [rows] = await conn.query("SELECT * FROM `" + table + "` WHERE rule_version_id = ?", [source.id]);
      const [countRows] = await conn.query("SELECT COUNT(*) AS n FROM `" + table + "` WHERE rule_version_id = ?", [newId]);
      if (Number(countRows[0].n) > 0) {
        console.log("  " + table + "：" + countRows[0].n + " 行已存在，跳过");
        continue;
      }
      for (const row of rows) await insertRow(conn, table, transform(table, row, context, columns), columns);
      console.log("  " + table + "：" + rows.length + " 行");
    }
    }

    if (WITH_LIQUIDITY) {
      if (REPLACE_LIQUIDITY) {
        for (const table of LIQUIDITY_TABLES) {
          await conn.query("DELETE FROM `" + table + "` WHERE jurisdiction = ? AND rule_version = ?", [JURISDICTION, TO]);
        }
        console.log("  已清空目标版本的流动性配置，准备从 " + LIQUIDITY_FROM + " 重建");
      }
      for (const table of LIQUIDITY_TABLES) {
        const columns = await columnsOf(conn, table);
        const [rows] = await conn.query(
          "SELECT * FROM `" + table + "` WHERE jurisdiction = ? AND rule_version = ?",
          [JURISDICTION, LIQUIDITY_FROM]
        );
        const [countRows] = await conn.query(
          "SELECT COUNT(*) AS n FROM `" + table + "` WHERE jurisdiction = ? AND rule_version = ?",
          [JURISDICTION, TO]
        );
        if (Number(countRows[0].n) > 0) {
          console.log("  " + table + "：" + countRows[0].n + " 行已存在，跳过");
          continue;
        }
        for (const row of rows) {
          await insertRow(conn, table, transformLiquidity(table, row, context, columns), columns);
        }
        console.log("  " + table + "：" + rows.length + " 行");
      }
    }

    if (DRY) {
      await conn.rollback();
      console.log("dry-run 完成：事务已回滚，未写库。");
    } else {
      await conn.commit();
      committed = true;
      console.log("已创建草稿版本：" + TO + "（" + newId + "）");
    }
  } catch (err) {
    if (!committed) {
      try { await conn.rollback(); } catch { /* 事务可能还没开始 */ }
    }
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("失败：" + (err && err.message ? err.message : err));
  process.exitCode = 1;
});
