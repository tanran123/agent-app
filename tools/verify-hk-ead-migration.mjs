// EAD 迁移结果的只读验收。
//
// 用法（仓库根目录）：
//   node tools/verify-hk-ead-migration.mjs --dry-run
//   node tools/verify-hk-ead-migration.mjs --env-file qa/.env.qa --prefix QA_ \
//     --version HK-SA-2026.1-QADRAFT-EAD-20261208
//
// 检查项：
//   1. readEadConfig 的问题数为 0；
//   2. validateRuleVersion 发布门禁 ok=true；
//   3. LOAN 有 EAD_ON_BAL_AMT 标准字段，且规则绑定到有数据来源的 stdField；
//   4. OFF_BALANCE 的 EAD_OFF_BAL_AMT 是必填列，且出现在模板必填字段中；
//   5. 目标版本是草稿，源版本（--source-version）仍是只读已发布版本。
//
// 只读，不写库；任何一项失败返回非 0。

import { argument, useTargetEnv } from "./lib/target-env.mjs";

const VERSION = argument("version", "HK-SA-2026.1");
const SOURCE_VERSION = argument("source-version", "");
const JURISDICTION = argument("jurisdiction", "HK");
const ENV_FILE = argument("env-file", "server/.env");
const PREFIX = argument("prefix", "");

const results = [];

function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || "" });
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "：" + detail : ""));
}

async function main() {
  const target = useTargetEnv(ENV_FILE, PREFIX);
  const { query } = await import("../server/src/db.js");
  const { readEadConfig } = await import("../server/src/eadConfig.js");
  const { validateRuleVersion } = await import("../server/src/ruleGovernance.js");
  const { buildMeasureSchema } = await import("../server/src/measureSchema.js");

  try {
    console.log("目标环境：" + target.label + "（" + target.file + "）");
    const rows = await query(
      "SELECT id, version, status, source_version_id FROM rule_version WHERE version = ? AND jurisdiction = ? LIMIT 1",
      [VERSION, JURISDICTION]
    );
    const version = rows[0];
    check("版本存在", !!version, JURISDICTION + " / " + VERSION);
    if (!version) return;
    console.log("版本：" + version.version + "（" + version.id + "，" + version.status + "，来源 " + (version.source_version_id || "—") + "）");
    check("目标版本是草稿", version.status === "draft", "status=" + version.status);

    if (SOURCE_VERSION) {
      const sourceRows = await query(
        "SELECT id, version, status, revision FROM rule_version WHERE version = ? AND jurisdiction = ? LIMIT 1",
        [SOURCE_VERSION, JURISDICTION]
      );
      const source = sourceRows[0];
      check("源版本仍是已发布只读版本", !!source && source.status === "published", source ? source.version + " · " + source.status + " · revision " + source.revision : "找不到 " + SOURCE_VERSION);
      if (source) {
        const sourceConfig = await readEadConfig({ version: SOURCE_VERSION, jurisdiction: JURISDICTION });
        console.log("源版本 readEadConfig 问题：" + sourceConfig.issues.length + " 条（未改动即符合预期）");
      }
    }

    const config = await readEadConfig({ version: VERSION, jurisdiction: JURISDICTION });
    check("readEadConfig 问题为 0", config.issues.length === 0, config.issues.length + " 条");
    config.issues.slice(0, 10).forEach((text) => console.log("      - " + text));

    const gate = await validateRuleVersion(version.id);
    check("validateRuleVersion 门禁 ok", gate.ok === true, "errors=" + gate.errors.length + " warnings=" + gate.warnings.length);
    gate.errors.slice(0, 10).forEach((text) => console.log("      - " + text));
    const eadModule = (gate.modules || []).find((item) => item.key === "ead");
    check("EAD 模块状态 ok", !!eadModule && eadModule.status === "ok", eadModule ? eadModule.status : "缺少 EAD 模块");

    const loan = (config.products || []).find((item) => item.code === "LOAN");
    const loanField = loan && (loan.fields || []).find((field) => field.code === "EAD_ON_BAL_AMT" || field.name === "EAD_ON_BAL_AMT");
    check("LOAN 有 EAD_ON_BAL_AMT 标准字段", !!loanField, loanField ? "required=" + loanField.required + " stdField=" + (loanField.stdField || "") : "缺失");
    const loanRule = loan && (loan.rules || [])[0];
    const loanBinding = loanRule && (loanRule.fields || []).find((field) => field.stdField === "EAD_ON_BAL_AMT" && field.unbound !== true);
    check("LOAN EAD 规则绑定 EAD_ON_BAL_AMT", !!loanBinding, loanRule ? loanRule.formula + " · " + JSON.stringify(loanRule.fields) : "没有规则");

    const offBalance = (config.products || []).find((item) => item.code === "OFF_BALANCE");
    const offField = offBalance && (offBalance.fields || []).find((field) => field.code === "EAD_OFF_BAL_AMT" || field.name === "EAD_OFF_BAL_AMT");
    check("OFF_BALANCE EAD_OFF_BAL_AMT 为必填", !!offField && offField.required === true, offField ? "required=" + offField.required : "缺失");

    const schema = await buildMeasureSchema({ version: VERSION, jurisdiction: JURISDICTION });
    const schemaProduct = (schema.products || []).find((item) => item.code === "OFF_BALANCE");
    const templateField = schemaProduct && (schemaProduct.templateFields || []).find((field) => field.fieldCode === "EAD_OFF_BAL_AMT");
    check("OFF_BALANCE 模板列 EAD_OFF_BAL_AMT 必填", !!templateField && templateField.required === true, templateField ? "required=" + templateField.required : "模板里没有该列");
  } finally {
    const { pool } = await import("../server/src/db.js");
    await pool.end();
  }
}

main()
  .then(() => {
    const failed = results.filter((item) => !item.ok);
    console.log("\n" + (failed.length ? "未通过：" + failed.length + " 项" : "全部通过：" + results.length + " 项"));
    if (failed.length) process.exitCode = 1;
  })
  .catch((err) => {
    console.error("失败：" + (err && err.message ? err.message : err));
    process.exitCode = 1;
  });
