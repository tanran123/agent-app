// 香港资本充足率 EAD 标准字段与绑定迁移（可重复执行）。
//
// 背景：EAD 规则按产品标准字段绑定。若产品注册缺 EAD 字段、金额列不是必填、
// 或规则仍绑在旧字段名上，readEadConfig 会报「未绑定/没有数据来源」，发布门禁不通过。
//
// 本脚本把某个 HK 监管版本一次性改成目标形态：
//   1. 产品注册补齐 EAD_CALC 分组与 EAD 标准字段；
//      LOAN 增加 EAD_ON_BAL_AMT（required=true，模板列必填）；
//      OFF_BALANCE 的 EAD_OFF_BAL_AMT 设为 required=true（模板列必填）；
//      其余表内产品用暴露金额（exposure_amount），EAD 字段保持非必填。
//   2. EAD 规则重新绑定到有数据来源的标准字段，并同步公式、结构化公式与字段来源：
//      LOAN            EAD = EAD_ON_BAL_AMT
//      其余表内产品     EAD = exposure_amount（没有映射时退回 EAD_AMT）
//      OFF_BALANCE     EAD = exposure_amount + EAD_OFF_BAL_AMT × CCF（CCF=0.2）
//      字段存在但没有数据来源时，按未绑定保存（stdField=""、unbound=true），不编造来源。
//   3. 只在草稿版本上执行；已发布版本直接拒绝。没有差异的产品/文档全部 SKIP，不产生新修订。
//
// 用法（仓库根目录）：
//   node tools/migrate-hk-ead-fields.mjs --dry-run
//   node tools/migrate-hk-ead-fields.mjs --dry-run --env-file qa/.env.qa --prefix QA_ \
//     --version HK-SA-2026.1-QADRAFT-EAD-20261208
//   node tools/migrate-hk-ead-fields.mjs --env-file qa/.env.qa --prefix QA_ \
//     --version HK-SA-2026.1-QADRAFT-EAD-20261208
//
// 参数：
//   --version <版本号>     默认 HK-SA-2026.1
//   --jurisdiction <地区>  默认 HK
//   --env-file <文件>      默认 server/.env
//   --prefix <前缀>        例如 QA_，读 QA_MYSQL_* 并映射成 MYSQL_*
//   --dry-run              只打印计划，不写库
//
// 只改产品注册与 EAD 配置，不动数据映射、流动性规则、监管条款和业务数据。

import { createRequire } from "node:module";
import { join } from "node:path";
import { ROOT, argument, hasFlag, useTargetEnv } from "./lib/target-env.mjs";

const require = createRequire(import.meta.url);
const FormulaEngine = require(join(ROOT, "server/lib/formula.cjs"));
const { validateProductRegistry } = require(join(ROOT, "server/lib/ruleset-validator.cjs"));

const VERSION = argument("version", "HK-SA-2026.1");
const JURISDICTION = argument("jurisdiction", "HK");
const ENV_FILE = argument("env-file", "server/.env");
const PREFIX = argument("prefix", "");
const DRY = hasFlag("dry-run");
const ACTOR = "migrate-hk-ead";

const AMOUNT_UNITS = new Set(["HKD", "CNY", "USD", "MOP", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "SGD", "TWD"]);

const EAD_GROUP = {
  group_id: "EAD_CALC",
  label: "EAD 计算",
  label_en: "EAD Calculation",
  description: "表内/表外 EAD 计算使用的基础金额与信用转换系数",
  order: 15
};

const EAD_FIELDS = {
  EAD_ON_BAL_AMT: {
    name: "EAD_ON_BAL_AMT",
    label: "表内EAD基础金额",
    label_en: "On-balance EAD Base Amount",
    type: "number",
    unit: "HKD",
    group: "EAD_CALC",
    required: false,
    status: "ACTIVE",
    input_mode: "manual",
    default_value: "",
    precision: null,
    scale: null,
    format: "",
    dictionary: "",
    enum_values: [],
    aliases: [],
    source_hint: "EAD_ON_BAL_AMT",
    standard_code: "STD_EAD_ON_BAL_AMT",
    description: "EAD 计算使用的表内余额或已提用金额；由产品数据准备提供，可在字段映射中绑定源字段。",
    description_en: "On-balance balance or drawn amount used in the EAD calculation.",
    meaning: "EAD 计算使用的表内余额或已提用金额"
  },
  EAD_OFF_BAL_AMT: {
    name: "EAD_OFF_BAL_AMT",
    label: "表外EAD基础金额",
    label_en: "Off-balance EAD Base Amount",
    type: "number",
    unit: "HKD",
    group: "EAD_CALC",
    required: false,
    status: "ACTIVE",
    input_mode: "manual",
    default_value: "",
    precision: null,
    scale: null,
    format: "",
    dictionary: "",
    enum_values: [],
    aliases: [],
    source_hint: "EAD_OFF_BAL_AMT",
    standard_code: "STD_EAD_OFF_BAL_AMT",
    description: "EAD 计算使用的表外授信总额度或未提用承诺金额；由产品数据准备提供，可在字段映射中绑定源字段。",
    description_en: "Off-balance credit limit or undrawn commitment amount used in the EAD calculation.",
    meaning: "EAD 计算使用的表外授信总额度或未提用承诺金额"
  },
  EAD_CCF_RATE: {
    name: "EAD_CCF_RATE",
    label: "信用转换系数EAD",
    label_en: "Credit Conversion Factor (EAD)",
    type: "number",
    unit: "%",
    group: "EAD_CALC",
    required: false,
    status: "ACTIVE",
    input_mode: "manual",
    default_value: "",
    precision: null,
    scale: null,
    format: "",
    dictionary: "",
    enum_values: [],
    aliases: [],
    source_hint: "EAD_CCF_RATE",
    standard_code: "STD_EAD_CCF_RATE",
    description: "按附表6确定的信用转换系数；表外 EAD 规则可用规则级 CCF 覆盖。",
    description_en: "Credit conversion factor under Schedule 6; an off-balance EAD rule may override it with its own CCF.",
    meaning: "按附表6确定的信用转换系数"
  }
};

const PRODUCT_SPECS = {
  LOAN: {
    fields: ["EAD_ON_BAL_AMT"],
    overrides: {
      EAD_ON_BAL_AMT: {
        required: true,
        aliases: ["EAD_AMT"],
        source_hint: "EAD_AMT",
        description: "EAD 计算使用的表内余额或已提用金额；工作簿取 EAD_AMT 列，模板取「表内EAD基础金额」列。",
        description_en: "On-balance balance or drawn amount used in the EAD calculation; sourced from workbook EAD_AMT or template EAD_ON_BAL_AMT."
      }
    },
    formula: (product) => "EAD = " + tokenOf(product, ["EAD_ON_BAL_AMT"]),
    condition: "表内 EAD 取表内 EAD 基础金额（余额/已提用金额）；基础金额由产品数据准备提供。"
  },
  BOND: { fields: ["EAD_ON_BAL_AMT", "EAD_OFF_BAL_AMT", "EAD_CCF_RATE"] },
  INTERBANK: { fields: ["EAD_ON_BAL_AMT", "EAD_OFF_BAL_AMT", "EAD_CCF_RATE"] },
  SFT: { fields: ["EAD_ON_BAL_AMT", "EAD_OFF_BAL_AMT", "EAD_CCF_RATE"] },
  DERIVATIVE: { fields: ["EAD_ON_BAL_AMT", "EAD_OFF_BAL_AMT", "EAD_CCF_RATE"] },
  EQUITY: { fields: ["EAD_ON_BAL_AMT", "EAD_OFF_BAL_AMT", "EAD_CCF_RATE"] },
  TREASURY: { fields: ["EAD_ON_BAL_AMT", "EAD_OFF_BAL_AMT", "EAD_CCF_RATE"] },
  OFF_BALANCE: {
    fields: ["EAD_ON_BAL_AMT", "EAD_OFF_BAL_AMT", "EAD_CCF_RATE"],
    overrides: {
      EAD_OFF_BAL_AMT: {
        required: true,
        description: "表外原始敞口金额（表外业务 EAD 计算的基础金额）"
      }
    }
  }
};

const ON_CONDITION = "表内 EAD 取表内 EAD 基础金额（余额/已提用金额）；基础金额由产品数据准备提供。";
const OFF_CONDITION = "表外 EAD = 表内基础金额（已提用）+ 表外基础金额（授信总额度）× 规则 CCF；基础金额由产品数据准备提供。";
const OFF_CCF = 0.2;

function fail(message) {
  const error = new Error(message);
  error.scriptError = true;
  return error;
}

function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + stable(value[key])).join(",") + "}";
  }
  return JSON.stringify(value === undefined ? null : value);
}

function same(left, right) {
  return stable(left) === stable(right);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function fieldSpecOf(family, name) {
  const base = EAD_FIELDS[name];
  const override = (PRODUCT_SPECS[family].overrides || {})[name] || {};
  return Object.assign(clone(base), clone(override));
}

/** 确保产品注册里的 EAD 分组和字段齐全；只覆盖 spec 里的键，保留已有扩展属性。 */
function ensureFields(entry, family, changes) {
  const spec = PRODUCT_SPECS[family];
  if (!Array.isArray(entry.standard_field_groups)) entry.standard_field_groups = [];
  let group = entry.standard_field_groups.find((item) => item && item.group_id === EAD_GROUP.group_id);
  if (!group) {
    group = clone(EAD_GROUP);
    entry.standard_field_groups.push(group);
    changes.push(family + "：新增标准字段分组 " + EAD_GROUP.group_id);
  } else {
    Object.entries(EAD_GROUP).forEach(([key, value]) => {
      if (!same(group[key], value)) {
        group[key] = clone(value);
        changes.push(family + "：分组 " + EAD_GROUP.group_id + " 更新 " + key);
      }
    });
  }
  if (!Array.isArray(entry.standard_fields)) entry.standard_fields = [];
  spec.fields.forEach((name) => {
    const next = fieldSpecOf(family, name);
    const index = entry.standard_fields.findIndex((field) => field && field.name === name);
    if (index < 0) {
      entry.standard_fields.push(next);
      changes.push(family + "：新增标准字段 " + name + (next.required ? "（必填）" : ""));
      return;
    }
    const current = entry.standard_fields[index];
    Object.entries(next).forEach(([key, value]) => {
      if (!same(current[key], value)) {
        current[key] = clone(value);
        changes.push(family + "：字段 " + name + " 更新 " + key + " → " + JSON.stringify(value));
      }
    });
  });
  const count = entry.standard_fields.filter((field) => field && field.group === EAD_GROUP.group_id).length;
  if (group.field_count !== count) {
    group.field_count = count;
    changes.push(family + "：分组 " + EAD_GROUP.group_id + " 字段数 → " + count);
  }
}

/** dry-run 时产品注册还没落库，把计划中的字段覆盖到内存里的产品目录，保证规则目标能算出来。 */
function overlayPlannedFields(products, body) {
  (body.product_mappings || []).forEach((entry) => {
    const product = (products || []).find((item) => item.code === entry.product_family);
    if (!product) return;
    (entry.standard_fields || []).forEach((field) => {
      if (!field || !field.name) return;
      const existing = (product.fields || []).find((item) => item.code === field.name || item.name === field.name);
      const next = {
        code: field.name,
        name: field.label || field.name,
        stdField: existing ? existing.stdField : field.name,
        type: field.type || "string",
        unit: field.unit || "",
        required: !!field.required,
        status: field.status || "ACTIVE",
        inputMode: field.input_mode || "manual",
        sharedDefaults: field.shared_defaults === true,
        defaultValue: field.default_value || ""
      };
      if (existing) Object.assign(existing, next);
      else {
        if (!Array.isArray(product.fields)) product.fields = [];
        product.fields.push(next);
      }
    });
  });
}

function isAmountField(field) {
  const type = String((field && field.type) || "");
  const unit = String((field && field.unit) || "").toUpperCase();
  return type === "number" && AMOUNT_UNITS.has(unit);
}

function defaultedField(field) {
  return !!field && (field.inputMode === "default" || field.sharedDefaults === true || String(field.defaultValue || "") !== "");
}

/** 与 server/src/eadConfig.js 的 fieldSource 同口径：金额列只认必填且无默认值。 */
function sourceKindOf(field) {
  if (!field || String(field.status || "ACTIVE") === "DISABLED") return "";
  const required = field.required === true;
  if (isAmountField(field)) return required && !defaultedField(field) ? "required" : "";
  if (required) return "required";
  return defaultedField(field) ? "default" : "";
}

function fieldByToken(product, token) {
  return (product.fields || []).find((field) => (
    field.name === token || field.code === token || field.stdField === token
  ));
}

/** 公式里该写哪个名字：优先 stdField，没有映射时退回字段名。 */
function tokenOf(product, candidates) {
  for (const name of candidates) {
    const field = (product.fields || []).find((item) => item.stdField === name || item.code === name || item.name === name);
    if (field) return field.stdField || field.code;
  }
  return "";
}

function exposureToken(product) {
  return tokenOf(product, ["exposure_amount", "EAD_AMT"]);
}

function aliasOf(product) {
  const map = { CCF: "CCF" };
  (product.fields || []).forEach((field) => {
    const key = field.stdField || field.code;
    if (!key) return;
    if (field.name) map[field.name] = key;
    if (field.code) map[field.code] = key;
    map[key] = key;
  });
  return map;
}

function targetRule(product, family) {
  let formula;
  let condition = ON_CONDITION;
  let ccf = null;
  if (family === "LOAN") {
    const onBal = tokenOf(product, ["EAD_ON_BAL_AMT"]);
    if (!onBal) throw fail(family + "：缺少标准字段 EAD_ON_BAL_AMT，无法生成 EAD 公式");
    formula = "EAD = " + onBal;
  } else if (family === "OFF_BALANCE") {
    const exposure = exposureToken(product);
    const offBal = tokenOf(product, ["EAD_OFF_BAL_AMT"]);
    if (!exposure || !offBal) throw fail(family + "：缺少 exposure_amount / EAD_OFF_BAL_AMT，无法生成 EAD 公式");
    formula = "EAD = " + exposure + " + " + offBal + " × CCF";
    condition = OFF_CONDITION;
    ccf = OFF_CCF;
  } else {
    const exposure = exposureToken(product);
    if (!exposure) throw fail(family + "：缺少 exposure_amount / EAD_AMT，无法生成 EAD 公式");
    formula = "EAD = " + exposure;
  }
  const side = family === "OFF_BALANCE" ? "off" : "on";
  const allowed = ["EAD"];
  (product.fields || []).forEach((field) => {
    if (field.name) allowed.push(field.name);
    if (field.code) allowed.push(field.code);
    if (field.stdField) allowed.push(field.stdField);
  });
  if (side === "off") allowed.push("CCF");
  const result = FormulaEngine.validate(formula, Array.from(new Set(allowed)), {
    resultField: "EAD",
    allowCcf: side === "off",
    alias: aliasOf(product)
  });
  if (!result.ok) throw fail(family + "：公式没通过校验（" + formula + "）：" + result.errors.join(" "));
  const fields = result.fields.filter((name) => name !== "CCF").map((name) => {
    const field = fieldByToken(product, name);
    const kind = sourceKindOf(field);
    if (!field) return { name, code: null, stdField: "", unbound: true, source_kind: "none" };
    if (!kind) return { name: field.name, code: field.code, stdField: "", unbound: true, source_kind: "none" };
    return { name: field.name, code: field.code, stdField: field.stdField || field.code, source_kind: kind };
  });
  return {
    formula,
    condition,
    ccf,
    fields,
    structured: result.structured,
    side
  };
}

function sameNumber(left, right) {
  if (left == null && right == null) return true;
  if (left == null || right == null) return false;
  return Number(left) === Number(right);
}

function ruleChanged(rule, target) {
  if (!rule) return true;
  return String(rule.formula || "") !== target.formula
    || !same(rule.fields || [], target.fields)
    || !same(rule.structured || null, target.structured)
    || (rule.condition || "") !== target.condition
    || !sameNumber(rule.ccf, target.ccf);
}

async function main() {
  const target = useTargetEnv(ENV_FILE, PREFIX);
  if (!VERSION) throw fail("缺少 --version");
  const { query } = await import("../server/src/db.js");
  const { readEadConfig } = await import("../server/src/eadConfig.js");
  const { ruleDocuments, ruleDocument, saveRuleDocument } = await import("../server/src/ruleDocs.js");
  const { recordRevision } = await import("../server/src/configAudit.js");

  try {
    const rows = await query(
      "SELECT id, status, config_status FROM rule_version WHERE version = ? AND jurisdiction = ? LIMIT 1",
      [VERSION, JURISDICTION]
    );
    const version = rows[0];
    if (!version) throw fail("找不到监管版本 " + JURISDICTION + " / " + VERSION + "（目标库 " + target.label + "）");
    if (version.status !== "draft") {
      throw fail("版本 " + VERSION + " 当前是 " + version.status + "，只允许迁移草稿版本；已发布版本不得改动");
    }
    console.log("目标环境：" + target.label + "（" + target.file + "）");
    console.log("监管版本：" + VERSION + "（" + version.id + "，" + version.status + "）" + (DRY ? " · dry-run，不写库" : ""));

    // ---------- 1. 产品注册：补 EAD 分组与标准字段 ----------
    const metas = await ruleDocuments({ jurisdiction: JURISDICTION, version: VERSION, kind: "product_registry" });
    if (!metas.length) throw fail("版本里没有产品注册文档 product_registry");
    const meta = metas[0];
    const doc = await ruleDocument(meta.id);
    const body = typeof doc.body === "string" ? JSON.parse(doc.body) : clone(doc.body);
    const next = clone(body);
    const changes = [];
    (next.product_mappings || []).forEach((entry) => {
      const family = entry && entry.product_family;
      if (!family || !PRODUCT_SPECS[family]) return;
      ensureFields(entry, family, changes);
    });
    const structural = validateProductRegistry(next);
    if (structural.length) {
      throw fail("产品注册结构校验没通过：" + structural.slice(0, 8).join("；"));
    }
    const registryChanged = !same(body, next);
    if (registryChanged) {
      changes.forEach((text) => console.log("  [产品注册] " + text));
      if (!DRY) {
        await saveRuleDocument(doc.id, { body: next, baseRevision: doc.revision, actor: ACTOR });
        console.log("  [产品注册] 已保存 " + doc.id + "（revision " + doc.revision + " → " + (doc.revision + 1) + "）");
      } else {
        console.log("  [产品注册] 计划更新 " + doc.id + "（revision " + doc.revision + "）");
      }
    } else {
      console.log("  [产品注册] SKIP 标准字段已是目标形态");
    }

    // ---------- 2. EAD 规则：重新绑定并同步公式 ----------
    const config = await readEadConfig({ version: VERSION, jurisdiction: JURISDICTION });
    if (DRY && registryChanged) overlayPlannedFields(config.products, next);
    const updates = [];
    let skipped = 0;
    const productByCode = new Map((config.products || []).map((product) => [product.code, product]));
    Object.keys(PRODUCT_SPECS).forEach((family) => {
      const product = productByCode.get(family);
      if (!product) {
        console.log("  [EAD 规则] " + family + "：SKIP 当前版本没有该产品");
        skipped += 1;
        return;
      }
      if (!product.rules || !product.rules.length) {
        console.log("  [EAD 规则] " + family + "：SKIP 没有已保存的 EAD 规则（先在产品页配置）");
        skipped += 1;
        return;
      }
      const rule = product.rules[0];
      const targetRuleSpec = targetRule(product, family);
      const unbound = targetRuleSpec.fields.filter((field) => field.unbound).map((field) => field.stdField || field.name);
      if (!ruleChanged(rule, targetRuleSpec)) {
        console.log("  [EAD 规则] " + family + " " + rule.id + "：SKIP 已绑定 " + targetRuleSpec.formula);
        skipped += 1;
        return;
      }
      updates.push({ family, product, rule, target: targetRuleSpec, unbound });
      console.log("  [EAD 规则] " + family + " " + rule.id + "：UPDATE " + targetRuleSpec.formula
        + (unbound.length ? "（未绑定：" + unbound.join("、") + "）" : ""));
    });

    if (updates.length && !DRY) {
      for (const item of updates) {
        await query(
          `UPDATE ead_product_rule
              SET condition_text = ?, formula = ?, fields_json = ?, structured_json = ?, ccf = ?, revision = revision + 1
            WHERE rule_version_id = ? AND id = ?`,
          [
            item.target.condition,
            item.target.formula,
            JSON.stringify(item.target.fields),
            JSON.stringify(item.target.structured),
            item.target.ccf,
            version.id,
            item.rule.id
          ]
        );
      }
      await recordRevision({
        ruleVersionId: version.id,
        objectType: "ead_config",
        objectKey: "all",
        action: "UPDATE",
        before: { products: updates.map((item) => ({ code: item.family, formula: item.rule.formula })) },
        after: { products: updates.map((item) => ({ code: item.family, formula: item.target.formula })) },
        actor: ACTOR
      });
      console.log("  [EAD 规则] 已写入 " + updates.length + " 个产品，并记录 1 条 ead_config 修订");
    } else if (updates.length) {
      console.log("  [EAD 规则] 计划写入 " + updates.length + " 个产品（dry-run 未落库）");
    }

    // ---------- 3. 结论 ----------
    const after = DRY ? null : await readEadConfig({ version: VERSION, jurisdiction: JURISDICTION });
    console.log("合计：文档 " + (registryChanged ? "UPDATE" : "SKIP") + " · 规则 UPDATE " + updates.length + " / SKIP " + skipped);
    if (after) {
      console.log("迁移后 readEadConfig 问题：" + after.issues.length + " 条");
      after.issues.slice(0, 10).forEach((text, index) => console.log("  " + (index + 1) + ". " + text));
    }
    if (DRY) console.log("dry-run 完成：以上为计划，未写库。");
  } finally {
    const { pool } = await import("../server/src/db.js");
    await pool.end();
  }
}

main().catch((err) => {
  console.error("失败：" + (err && err.message ? err.message : err));
  process.exitCode = 1;
});
