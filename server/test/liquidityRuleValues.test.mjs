import assert from "node:assert/strict";
import test from "node:test";
import {
  EMPTY_REASON, emptyReason, fieldState, isEmptyValue, isNotEmptyValue
} from "../src/liquidityRuleValues.js";

function expectEmpty(value, reason, present = true) {
  assert.equal(emptyReason(value, present), reason);
  assert.equal(isEmptyValue(value, present), true);
  assert.equal(isNotEmptyValue(value, present), false);
}

function expectValue(value) {
  assert.equal(emptyReason(value, true), EMPTY_REASON.HAS_VALUE);
  assert.equal(isEmptyValue(value, true), false);
  assert.equal(isNotEmptyValue(value, true), true);
}

test("键缺失算空", () => expectEmpty(undefined, EMPTY_REASON.MISSING, false));
test("NULL 算空", () => expectEmpty(null, EMPTY_REASON.NULL));
test("undefined 算空", () => expectEmpty(undefined, EMPTY_REASON.NULL));
test("空字符串算空", () => expectEmpty("", EMPTY_REASON.EMPTY_STRING));
test("纯空格算空", () => expectEmpty("   \t\n", EMPTY_REASON.EMPTY_STRING));
test("空数组算空", () => expectEmpty([], EMPTY_REASON.EMPTY_ARRAY));
test("空对象算空", () => expectEmpty({}, EMPTY_REASON.EMPTY_OBJECT));
test("数字 0 算有值", () => expectValue(0));
test("布尔 false 算有值", () => expectValue(false));
test("字符串 0 算有值", () => expectValue("0"));
test("字符串 false 算有值", () => expectValue("false"));
test("非空字符串算有值", () => expectValue("x"));
test("非空数组算有值", () => expectValue([null]));
test("非空对象算有值", () => expectValue({ a: null }));
test("true 算有值", () => expectValue(true));
test("fieldState 三态", () => {
  assert.equal(fieldState(false, undefined, false), "UNMAPPED");
  assert.equal(fieldState(true, null, true), "EMPTY");
  assert.equal(fieldState(true, false, true), "HAS_VALUE");
  assert.equal(fieldState(true, 0, true), "HAS_VALUE");
});
