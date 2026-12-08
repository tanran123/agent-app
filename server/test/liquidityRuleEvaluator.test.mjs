import assert from "node:assert/strict";
import test from "node:test";
import { evaluateCondition, evaluateRuleState } from "../src/liquidityRuleEvaluator.js";
import { emptyReason } from "../src/liquidityRuleValues.js";

function facts(values = {}) {
  const out = {};
  for (const [key, value] of Object.entries(values)) {
    const present = value !== undefined;
    out[key] = { present, value, mapped: true, reason: emptyReason(value, present) };
  }
  return out;
}

function mapped(code, value, name = "") {
  return { present: true, value, mapped: true, name, reason: emptyReason(value, true) };
}

function unmapped(name = "") {
  return { present: false, value: undefined, mapped: false, name, reason: "NO_MAPPING" };
}

const isNull = (field) => ({ type: "condition", field, operator: "is_null" });

test("is_null：缺键、NULL、空串、空白、空数组、空对象都算空", () => {
  assert.equal(evaluateCondition(isNull("missing"), facts()).ok, true);
  for (const value of [null, "", "   ", [], {}]) {
    assert.equal(evaluateCondition(isNull("x"), facts({ x: value })).ok, true, String(value));
  }
});

test("is_null：0、false、字符串 0/false、非空数组/对象都不算空", () => {
  for (const value of [0, false, "0", "false", [0], { a: 1 }]) {
    assert.equal(evaluateCondition(isNull("x"), facts({ x: value })).ok, false, String(value));
  }
});

test("in_list：命中和未命中，以及名单不存在", () => {
  const lists = new Map([["LIST_A", { items: [{ code: "A" }, { code: "B" }] }]]);
  const condition = { type: "condition", field: "issuer_id", operator: "in_list", listId: "LIST_A" };
  const hit = evaluateCondition(condition, facts({ issuer_id: "A" }), { lists });
  assert.equal(hit.ok, true);
  const miss = evaluateCondition(condition, facts({ issuer_id: "C" }), { lists });
  assert.equal(miss.ok, false);
  assert.match(miss.leaves[0].referenceError || "", /^$/);
  const absent = evaluateCondition(condition, facts({ issuer_id: "A" }));
  assert.equal(absent.ok, false);
  assert.match(absent.leaves[0].referenceError, /名单 LIST_A 不存在/);
});

test("dictCode：字典元数据随叶子返回，不改变求值结果", () => {
  const condition = { type: "condition", field: "issuer_type", operator: "in", value: ["MDB"], dictCode: "DICT_ISSUER_TYPE" };
  const dictionaries = new Map([["DICT_ISSUER_TYPE", { title: "发行主体类型", items: [{ code: "MDB" }] }]]);
  const out = evaluateCondition(condition, facts({ issuer_type: "MDB" }), { dictionaries });
  assert.equal(out.ok, true);
  assert.equal(out.leaves[0].dictCode, "DICT_ISSUER_TYPE");
  assert.equal(out.leaves[0].dictionaryTitle, "发行主体类型");
});

test("and / or / not：三层嵌套", () => {
  const condition = {
    type: "group",
    op: "not",
    children: [{
      type: "group",
      op: "and",
      children: [
        { type: "group", op: "or", children: [
          { type: "condition", field: "a", operator: "eq", value: 1 },
          { type: "condition", field: "b", operator: "eq", value: 2 }
        ] },
        { type: "condition", field: "c", operator: "is_not_null" }
      ]
    }]
  };
  assert.equal(evaluateCondition(condition, facts({ a: 1, c: "x" })).ok, false);
  assert.equal(evaluateCondition(condition, facts({ a: 9, b: 9, c: "x" })).ok, true);
  assert.equal(evaluateCondition(condition, facts({ a: 1, c: "" })).ok, true);
});

test("遮蔽：前置命中时返回 SHADOWED", () => {
  const condition = { type: "condition", field: "a", operator: "eq", value: 1 };
  const predecessor = { id: "R_HIGH", priority: 99, condition: { type: "condition", field: "a", operator: "eq", value: 1 } };
  const result = evaluateRuleState({ condition, facts: facts({ a: 1 }), predecessors: [predecessor] });
  assert.equal(result.state, "SHADOWED");
  assert.equal(result.shadowedBy.ruleId, "R_HIGH");
  assert.match(result.reason, /R_HIGH（优先级 99）先命中/);
});

test("遮蔽：前置条件不命中时保持 HIT，解析失败记 shadowUnknown", () => {
  const condition = { type: "condition", field: "a", operator: "eq", value: 1 };
  const miss = { id: "R_MISS", priority: 90, condition: { type: "condition", field: "a", operator: "eq", value: 2 } };
  const bad = { id: "R_BAD", priority: 80, error: "条件解析失败" };
  const result = evaluateRuleState({ condition, facts: facts({ a: 1 }), predecessors: [miss, bad] });
  assert.equal(result.state, "HIT");
  assert.equal(result.shadowedBy, null);
  assert.deepEqual(result.shadowUnknown, [{ ruleId: "R_BAD", error: "条件解析失败" }]);
});

test("UNMAPPED：未映射是配置问题，不是资产不合格", () => {
  const condition = { type: "condition", field: "encumbered_flag", operator: "eq", value: true };
  const result = evaluateRuleState({
    condition,
    facts: { encumbered_flag: unmapped("是否已设押") },
    fieldNames: { encumbered_flag: "是否已设押" }
  });
  assert.equal(result.state, "FIELD_MISSING");
  assert.equal(result.issue, "UNMAPPED");
  assert.equal(result.field, "encumbered_flag");
  assert.equal(result.fieldName, "是否已设押");
  assert.match(result.reason, /未映射（配置问题）/);
});

test("EMPTY：有映射但为空是数据问题", () => {
  const condition = { type: "condition", field: "encumbered_flag", operator: "eq", value: true };
  const result = evaluateRuleState({
    condition,
    facts: { encumbered_flag: mapped("encumbered_flag", "  ", "是否已设押") }
  });
  assert.equal(result.state, "FIELD_MISSING");
  assert.equal(result.issue, "EMPTY");
  assert.equal(result.fieldName, "是否已设押");
  assert.match(result.reason, /为空字符串/);
});

test("HIT：is_null 命中空值时给出字段与 EMPTY 诊断", () => {
  const result = evaluateRuleState({
    condition: isNull("encumbered_flag"),
    facts: { encumbered_flag: mapped("encumbered_flag", "", "是否已设押") }
  });
  assert.equal(result.state, "HIT");
  assert.equal(result.issue, "EMPTY");
  assert.equal(result.fieldName, "是否已设押");
  assert.match(result.reason, /条件成立：字段 encumbered_flag 为空字符串/);
});
