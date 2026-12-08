/** 快照规则配置的计算请求契约：纯函数，不读库。 */

import { createHash } from "node:crypto";

function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map((item) => stableJson(item)).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + stableJson(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

/** 计算请求里传递的规则配置契约：只包含这三类，保持快照原顺序。 */
export function ruleConfigParts(config = {}) {
  return {
    rules: Array.isArray(config.rules) ? config.rules : [],
    lists: Array.isArray(config.lists) ? config.lists : [],
    dictionaries: Array.isArray(config.dictionaries) ? config.dictionaries : []
  };
}

/** 同一快照重复计算时，三类配置的规范化 JSON 哈希必须稳定。 */
export function ruleConfigDigest(config = {}) {
  return createHash("sha256").update(stableJson(ruleConfigParts(config))).digest("hex");
}

function executableCondition(rule) {
  if (!rule || typeof rule !== "object") return false;
  if (rule.conditionJson && typeof rule.conditionJson === "object") return true;
  return !!rule.condition && typeof rule.condition === "object";
}

export function snapshotRuleConfigIssue(config = {}) {
  const parts = ruleConfigParts(config);
  const missing = [];
  if (!parts.rules.length) missing.push("rules");
  if (!parts.lists.length) missing.push("lists");
  if (!parts.dictionaries.length) missing.push("dictionaries");
  const unstructured = parts.rules
    .filter((rule) => !executableCondition(rule))
    .map((rule) => String((rule && rule.id) || ""));
  return { ok: !missing.length && !unstructured.length, missing, unstructured };
}

export function snapshotRuleConfigMessage(issue, meta = {}) {
  const version = meta.version || "未知";
  const where = meta.snapshotId
    ? `配置快照 ${meta.snapshotId}（监管版本 ${version}）`
    : `任务 ${meta.taskId || "未知"} 没有可用的配置快照（监管版本 ${version}）`;
  const parts = [];
  if (issue && issue.missing && issue.missing.length) parts.push("缺少 " + issue.missing.join("、"));
  if (issue && issue.unstructured && issue.unstructured.length) {
    parts.push("规则 " + issue.unstructured.slice(0, 8).join("、") + " 缺少可执行的结构化条件 conditionJson");
  }
  return where + (parts.length ? "，" + parts.join("；") : "") + "；正式计算已阻断。";
}

/** 正式计算请求里的规则配置段。 */
export function ruleConfigRequest(config = {}, snapshotId = "") {
  const parts = ruleConfigParts(config);
  return {
    configSource: "snapshot",
    snapshotId,
    rules: parts.rules,
    lists: parts.lists,
    dictionaries: parts.dictionaries,
    ruleConfigHash: ruleConfigDigest(config)
  };
}
