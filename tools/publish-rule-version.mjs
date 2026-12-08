// 发布一个监管版本（默认拒绝开发库 rwa），并输出发布前后的状态、门禁与快照。
//
// 用法（仓库根目录）：
//   node tools/publish-rule-version.mjs --dry-run --env-file qa/.env.qa --prefix QA_ \
//     --version HK-SA-2026.1-QADRAFT-EAD-20261208
//   node tools/publish-rule-version.mjs --env-file qa/.env.qa --prefix QA_ \
//     --version HK-SA-2026.1-QADRAFT-EAD-20261208 --compare-version HK-SA-2026.1
//
// 参数：
//   --version <版本号>            要发布的版本（必填）
//   --jurisdiction <地区>         默认 HK
//   --env-file / --prefix         目标环境，同 migrate-hk-ead-fields.mjs
//   --actor <操作人>              默认 publish-rule-version
//   --compare-version <版本号>    发布前后校验该版本未被影响（可选）
//   --dry-run                     只做发布前检查与计划，不写库
//   --allow-dev                   显式允许在库名 rwa 上发布（默认拒绝）
//
// 发布前硬性检查：readEadConfig 0 条问题、validateRuleVersion ok 且 errors=0。
// 任一不满足直接退出，不强发。

import { argument, hasFlag, useTargetEnv } from "./lib/target-env.mjs";

const VERSION = argument("version", "");
const JURISDICTION = argument("jurisdiction", "HK");
const ENV_FILE = argument("env-file", "server/.env");
const PREFIX = argument("prefix", "");
const ACTOR = argument("actor", "publish-rule-version");
const COMPARE_VERSION = argument("compare-version", "");
const DRY = hasFlag("dry-run");

function stateOf(row) {
  if (!row) return null;
  return {
    status: row.status,
    configStatus: row.config_status,
    revision: row.revision,
    validatedAt: row.validated_at || "",
    publishedAt: row.published_at || "",
    publishedSnapshotId: row.published_snapshot_id || ""
  };
}

async function main() {
  const target = useTargetEnv(ENV_FILE, PREFIX);
  if (!VERSION) throw new Error("缺少 --version");
  if (target.database === "rwa" && !hasFlag("allow-dev")) {
    throw new Error("拒绝在开发库 rwa 上发布；确认要发布请显式加 --allow-dev");
  }
  const { query } = await import("../server/src/db.js");
  const { readEadConfig } = await import("../server/src/eadConfig.js");
  const { validateRuleVersion, publishRuleVersion, ruleVersionOverview } = await import("../server/src/ruleGovernance.js");
  const { resolveVersionRef } = await import("../server/src/ruleVersion.js");
  const { pool } = await import("../server/src/db.js");

  try {
    console.log("目标环境：" + target.label + "（" + target.file + "）");
    const rows = await query(
      "SELECT * FROM rule_version WHERE version = ? AND jurisdiction = ? LIMIT 1",
      [VERSION, JURISDICTION]
    );
    const row = rows[0];
    if (!row) throw new Error("找不到版本 " + JURISDICTION + " / " + VERSION);
    console.log("版本：" + VERSION + "（" + row.id + "）");
    console.log("发布前版本状态：" + JSON.stringify(stateOf(row)));

    const eadBefore = await readEadConfig({ version: VERSION, jurisdiction: JURISDICTION });
    const gateBefore = await validateRuleVersion(row.id);
    console.log("发布前 readEadConfig 问题：" + eadBefore.issues.length + " 条");
    eadBefore.issues.slice(0, 10).forEach((text, index) => console.log("  " + (index + 1) + ". " + text));
    console.log("发布前门禁：ok=" + gateBefore.ok + " errors=" + gateBefore.errors.length + " warnings=" + gateBefore.warnings.length);
    gateBefore.errors.slice(0, 10).forEach((text, index) => console.log("  E" + (index + 1) + " " + text));

    if (row.status !== "draft") throw new Error("版本当前是 " + row.status + "，只有草稿版本可以发布");
    if (eadBefore.issues.length || !gateBefore.ok || gateBefore.errors.length) {
      console.error("发布前检查未通过，停止发布（不强发）。");
      process.exitCode = 2;
      return;
    }

    let compareBefore = null;
    if (COMPARE_VERSION) {
      const compareRows = await query(
        "SELECT * FROM rule_version WHERE version = ? AND jurisdiction = ? LIMIT 1",
        [COMPARE_VERSION, JURISDICTION]
      );
      compareBefore = stateOf(compareRows[0]);
      const snapshots = await query(
        "SELECT id, snapshot_no, config_hash, status FROM rule_config_snapshot WHERE rule_version_id = ? ORDER BY snapshot_no DESC",
        [compareRows[0] ? compareRows[0].id : ""]
      );
      console.log("对照版本 " + COMPARE_VERSION + " 发布前：" + JSON.stringify(compareBefore) + " · snapshots=" + JSON.stringify(snapshots));
      if (!compareRows[0]) throw new Error("找不到对照版本 " + COMPARE_VERSION);
    }

    if (DRY) {
      console.log("dry-run：发布前检查全部通过，计划发布 " + VERSION + "，未写库。");
      return;
    }

    const result = await publishRuleVersion(row.id, ACTOR);
    const afterRows = await query("SELECT * FROM rule_version WHERE id = ?", [row.id]);
    const after = afterRows[0];
    console.log("发布后版本状态：" + JSON.stringify(stateOf(after)));
    const snapshots = await query(
      "SELECT id, snapshot_no, config_hash, status, created_by, created_at FROM rule_config_snapshot WHERE rule_version_id = ? ORDER BY snapshot_no DESC",
      [row.id]
    );
    snapshots.forEach((snapshot) => console.log("快照：" + JSON.stringify(snapshot)));
    const published = snapshots.find((snapshot) => snapshot.id === after.published_snapshot_id);
    if (published) {
      const counts = await query(
        "SELECT object_type, COUNT(*) AS n FROM rule_config_snapshot_item WHERE snapshot_id = ? GROUP BY object_type ORDER BY object_type",
        [published.id]
      );
      console.log("快照条目：" + counts.map((item) => item.object_type + "=" + item.n).join("，"));
    }

    // 发布后验证
    const eadAfter = await readEadConfig({ version: VERSION, jurisdiction: JURISDICTION });
    const resolved = await resolveVersionRef(VERSION, JURISDICTION);
    const overview = await ruleVersionOverview(row.id);
    const checks = [
      ["状态已发布", after.status === "published" && after.config_status === "PUBLISHED"],
      ["版本可被字符串解析", resolved === row.id],
      ["EAD 配置读取正常", eadAfter.issues.length === 0],
      ["门禁仍 ok", overview.validation.ok === true && overview.validation.errors.length === 0],
      ["发布快照已写入", !!published && !!after.published_snapshot_id]
    ];
    if (COMPARE_VERSION) {
      const compareRows = await query(
        "SELECT * FROM rule_version WHERE version = ? AND jurisdiction = ? LIMIT 1",
        [COMPARE_VERSION, JURISDICTION]
      );
      const compareAfter = stateOf(compareRows[0]);
      const snapshotsAfter = await query(
        "SELECT id, snapshot_no, config_hash, status FROM rule_config_snapshot WHERE rule_version_id = ? ORDER BY snapshot_no DESC",
        [compareRows[0] ? compareRows[0].id : ""]
      );
      console.log("对照版本 " + COMPARE_VERSION + " 发布后：" + JSON.stringify(compareAfter) + " · snapshots=" + JSON.stringify(snapshotsAfter));
      checks.push(["对照版本未被改动", JSON.stringify(compareBefore) === JSON.stringify(compareAfter), "before/after 状态一致"]);
    }
    checks.forEach(([name, ok, detail]) => console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "：" + detail : "")));
    if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
    console.log("发布完成：" + VERSION + " → " + after.status + " · revision " + after.revision + " · snapshot " + after.published_snapshot_id);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("失败：" + (err && err.message ? err.message : err));
  process.exitCode = 1;
});
