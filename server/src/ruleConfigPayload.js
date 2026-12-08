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

export function snapshotRuleConfigIssue(config = {}) {
  const parts = ruleConfigParts(config);
  const missing = [];
  if (!parts.rules.length) missing.push("rules");
  if (!parts.lists.length) missing.push("lists");
  if (!parts.dictionaries.length) missing.push("dictionaries");
  return { ok: !missing.length, missing };
}

export function snapshotRuleConfigMessage(issue, meta = {}) {
  const version = meta.version || "未知";
  const where = meta.snapshotId
    ? `配置快照 ${meta.snapshotId}（监管版本 ${version}）`
    : `任务 ${meta.taskId || "未知"} 没有可用的配置快照（监管版本 ${version}）`;
  const parts = [];
  if (issue && issue.missing && issue.missing.length) parts.push("缺少 " + issue.missing.join("、"));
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
