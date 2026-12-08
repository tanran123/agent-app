import assert from "node:assert/strict";
import test from "node:test";
import { conditionHash, renderConditionText, renderResultText } from "../src/liquidityRuleModel.js";
import { liquidityRulePublishIssues } from "../src/liquidityRulePublish.js";

function validFixture() {
  const condition = { type: "condition", field: "x", operator: "is_null" };
  const text = renderConditionText(condition);
  const result = { status: "REVIEW", disposition: "HOLD", reasonCode: "MISSING" };
  return {
    liquidity_rule: [{
      rule_id: "R_TEST", condition_mode: "STRUCTURED", condition_json: condition,
      condition_text: text, condition_hash: conditionHash(condition, "STRUCTURED", text),
      result_json: result, result_text: renderResultText(result), products_json: ["P1"]
    }],
    liquidity_product_field: [{ product_code: "P1", field_code: "x", data_type: "BOOLEAN", status: "ACTIVE" }],
    liquidity_list: [], liquidity_dictionary: [], liquidity_dictionary_item: [], liquidity_param: []
  };
}

test("合法结构化规则通过", () => assert.deepEqual(liquidityRulePublishIssues(validFixture()), []));
test("TEXT_FALLBACK 阻断", () => {
  const data = validFixture();
  data.liquidity_rule[0].condition_mode = "TEXT_FALLBACK";
  assert.equal(liquidityRulePublishIssues(data)[0].code, "TEXT_FALLBACK");
});
test("hash 不一致阻断", () => {
  const data = validFixture();
  data.liquidity_rule[0].condition_hash = "0".repeat(64);
  assert.equal(liquidityRulePublishIssues(data)[0].code, "HASH_MISMATCH");
});
test("条件文本不一致阻断", () => {
  const data = validFixture();
  data.liquidity_rule[0].condition_text = "(x = true)";
  assert.equal(liquidityRulePublishIssues(data)[0].code, "TEXT_MISMATCH");
});
test("名单不存在阻断", () => {
  const data = validFixture();
  data.liquidity_product_field[0].data_type = "STRING";
  const condition = { type: "condition", field: "x", operator: "in_list", listId: "L_MISSING" };
  const text = renderConditionText(condition);
  data.liquidity_rule[0].condition_json = condition;
  data.liquidity_rule[0].condition_text = text;
  data.liquidity_rule[0].condition_hash = conditionHash(condition, "STRUCTURED", text);
  assert.equal(liquidityRulePublishIssues(data)[0].code, "INVALID_LIST");
});
test("字典不存在阻断", () => {
  const data = validFixture();
  data.liquidity_product_field[0].data_type = "STRING";
  const condition = { type: "condition", field: "x", operator: "in", value: ["Y"], dictCode: "D_MISSING" };
  const text = renderConditionText(condition);
  data.liquidity_rule[0].condition_json = condition;
  data.liquidity_rule[0].condition_text = text;
  data.liquidity_rule[0].condition_hash = conditionHash(condition, "STRUCTURED", text);
  assert.equal(liquidityRulePublishIssues(data)[0].code, "INVALID_DICT");
});
test("字段不存在阻断", () => {
  const data = validFixture();
  data.liquidity_product_field = [];
  assert.equal(liquidityRulePublishIssues(data)[0].code, "INVALID_FIELD");
});
