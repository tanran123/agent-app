import assert from "node:assert/strict";
import test from "node:test";
import {
  ruleConfigDigest,
  ruleConfigParts,
  ruleConfigRequest,
  snapshotRuleConfigIssue,
  snapshotRuleConfigMessage
} from "../src/ruleConfigPayload.js";

const complete = {
  rules: [
    { id: "R_X", conditionJson: { type: "condition", field: "a", operator: "eq", value: 1 } }
  ],
  lists: [{ id: "LIST_X", items: [{ code: "A" }] }],
  dictionaries: [{ code: "DICT_X", items: [{ code: "A" }] }]
};

test("快照完整：payload 含 rules/lists/dictionaries", () => {
  const parts = ruleConfigParts(complete);
  assert.deepEqual(Object.keys(parts), ["rules", "lists", "dictionaries"]);
  assert.equal(parts.rules.length, 1);
  assert.equal(parts.lists.length, 1);
  assert.equal(parts.dictionaries.length, 1);
  assert.equal(snapshotRuleConfigIssue(complete).ok, true);
});

test("同一快照重复计算：三类配置 hash 稳定且与对象键顺序无关", () => {
  const first = ruleConfigDigest(complete);
  const second = ruleConfigDigest(complete);
  assert.equal(first, second);
  const reordered = {
    dictionaries: complete.dictionaries,
    lists: complete.lists,
    rules: complete.rules
  };
  assert.equal(ruleConfigDigest(reordered), first);
  assert.match(first, /^[0-9a-f]{64}$/);
});

test("正式计算请求含三类配置、来源和稳定哈希", () => {
  const request = ruleConfigRequest(complete, "SNP-1");
  assert.deepEqual(Object.keys(request), ["configSource", "snapshotId", "rules", "lists", "dictionaries", "ruleConfigHash"]);
  assert.equal(request.configSource, "snapshot");
  assert.equal(request.snapshotId, "SNP-1");
  assert.equal(request.rules.length, 1);
  assert.equal(request.lists.length, 1);
  assert.equal(request.dictionaries.length, 1);
  assert.equal(request.ruleConfigHash, ruleConfigDigest(complete));
});

test("缺 rules：阻断文案写明类别、快照和版本", () => {
  const issue = snapshotRuleConfigIssue({ ...complete, rules: [] });
  assert.deepEqual(issue.missing, ["rules"]);
  const message = snapshotRuleConfigMessage(issue, { snapshotId: "SNP-1", version: "HK-SA-2026.1" });
  assert.match(message, /缺少 rules/);
  assert.match(message, /配置快照 SNP-1/);
  assert.match(message, /HK-SA-2026\.1/);
  assert.match(message, /正式计算已阻断/);
});

test("缺 lists：阻断文案写明 lists", () => {
  const issue = snapshotRuleConfigIssue({ ...complete, lists: [] });
  assert.deepEqual(issue.missing, ["lists"]);
  assert.match(snapshotRuleConfigMessage(issue, { snapshotId: "SNP-2", version: "HK-SA-2026.1" }), /缺少 lists/);
});

test("缺 dictionaries：阻断文案写明 dictionaries", () => {
  const issue = snapshotRuleConfigIssue({ ...complete, dictionaries: [] });
  assert.deepEqual(issue.missing, ["dictionaries"]);
  assert.match(snapshotRuleConfigMessage(issue, { snapshotId: "SNP-3", version: "HK-SA-2026.1" }), /缺少 dictionaries/);
});

test("规则缺少可执行条件：单独指出规则编号", () => {
  const issue = snapshotRuleConfigIssue({
    ...complete,
    rules: [{ id: "R_OLD", condition: "(a = 1)" }]
  });
  assert.deepEqual(issue.unstructured, ["R_OLD"]);
  assert.equal(issue.ok, false);
  const message = snapshotRuleConfigMessage(issue, { snapshotId: "SNP-4", version: "HK-SA-2026.1" });
  assert.match(message, /R_OLD/);
  assert.match(message, /conditionJson/);
});

test("没有快照：文案写明任务和全部三类缺失", () => {
  const message = snapshotRuleConfigMessage(
    { missing: ["rules", "lists", "dictionaries"], unstructured: [] },
    { taskId: "TM123", version: "HK-SA-2026.1" }
  );
  assert.match(message, /任务 TM123 没有可用的配置快照/);
  assert.match(message, /缺少 rules、lists、dictionaries/);
});
