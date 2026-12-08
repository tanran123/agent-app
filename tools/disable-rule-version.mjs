// 停用一个监管版本（走与页面「停用」相同的 updateRuleVersion 分支）。
//
// 已发布版本停用时会同时把 PUBLISHED 快照置为 SUPERSEDED，并清空版本上的
// published_snapshot_id；已创建的任务仍按原发布快照复现。
//
// 用法（仓库根目录）：
//   node tools/disable-rule-version.mjs --dry-run --env-file qa/.env.qa --prefix QA_ \
//     --version HK-SA-2026.1-QADRAFT-EAD-20261208
//   node tools/disable-rule-version.mjs --env-file qa/.env.qa --prefix QA_ \
//     --version HK-SA-2026.1-QADRAFT-EAD-20261208
//
// 默认拒绝在开发库 rwa 上执行；确认要动开发库请显式加 --allow-dev。

import { argument, hasFlag, useTargetEnv } from "./lib/target-env.mjs";

const VERSION = argument("version", "");
const JURISDICTION = argument("jurisdiction", "HK");
const ENV_FILE = argument("env-file", "server/.env");
const PREFIX = argument("prefix", "");
const ACTOR = argument("actor", "disable-rule-version");
const DRY = hasFlag("dry-run");

function stateOf(row) {
  return row ? {
    status: row.status,
    configStatus: row.config_status,
    revision: row.revision,
    validatedAt: row.validated_at || "",
    publishedAt: row.published_at || "",
    publishedSnapshotId: row.published_snapshot_id || ""
  } : null;
}

async function main() {
  const target = useTargetEnv(ENV_FILE, PREFIX);
  if (!VERSION) throw new Error("缺少 --version");
  if (target.database === "rwa" && !hasFlag("allow-dev")) {
    throw new Error("拒绝在开发库 rwa 上停用版本；确认要执行请显式加 --allow-dev");
  }
  const { query, pool } = await import("../server/src/db.js");
  const { updateRuleVersion } = await import("../server/src/ruleWrite.js");
  try {
    console.log("目标环境：" + target.label + "（" + target.file + "）");
    const rows = await query(
      "SELECT * FROM rule_version WHERE version = ? AND jurisdiction = ? LIMIT 1",
      [VERSION, JURISDICTION]
    );
    const row = rows[0];
    if (!row) throw new Error("找不到版本 " + JURISDICTION + " / " + VERSION);
    console.log("版本：" + VERSION + "（" + row.id + "）");
    console.log("停用前状态：" + JSON.stringify(stateOf(row)));
    if (row.status === "disabled") {
      console.log("版本已是停用状态，跳过。");
      return;
    }
    if (DRY) {
      console.log("dry-run：计划停用 " + VERSION + "，未写库。");
      return;
    }
    await updateRuleVersion(row.id, { version: row.version, name: row.name, status: "disabled", actor: ACTOR });
    const afterRows = await query("SELECT * FROM rule_version WHERE id = ?", [row.id]);
    console.log("停用后状态：" + JSON.stringify(stateOf(afterRows[0])));
    const snapshots = await query(
      "SELECT id, snapshot_no, status FROM rule_config_snapshot WHERE rule_version_id = ? ORDER BY snapshot_no DESC",
      [row.id]
    );
    console.log("快照：" + JSON.stringify(snapshots));
    console.log("已停用：" + VERSION + "（" + row.id + "）");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("失败：" + (err && err.message ? err.message : err));
  process.exitCode = 1;
});
