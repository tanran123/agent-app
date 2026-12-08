import assert from "node:assert/strict";
import test from "node:test";
import { trialStateFor } from "../src/liquidityRuleTrialState.js";

test("四态：命中", () => assert.equal(trialStateFor({ ok: true, leaves: [] }).state, "HIT"));
test("四态：条件不成立", () => {
  const state = trialStateFor({
    ok: false,
    leaves: [{ field: "x", operator: "eq", expected: true, actual: false, ok: false, missing: false, emptyReason: "HAS_VALUE" }]
  });
  assert.equal(state.state, "CONDITION_FALSE");
  assert.match(state.reason, /条件不成立/);
});
test("四态：字段缺失", () => {
  const state = trialStateFor({
    ok: false,
    leaves: [{ field: "x", operator: "eq", expected: true, actual: undefined, ok: false, missing: true, mapped: true, emptyReason: "MISSING" }]
  });
  assert.equal(state.state, "FIELD_MISSING");
  assert.match(state.reason, /缺键/);
});
test("四态：被更高优先级遮蔽", () => {
  const state = trialStateFor({ ok: true, leaves: [] }, { ruleId: "R_HIGH", priority: 99 });
  assert.equal(state.state, "SHADOWED");
  assert.match(state.reason, /R_HIGH/);
});
