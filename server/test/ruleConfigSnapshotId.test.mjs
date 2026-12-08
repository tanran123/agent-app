import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { ruleConfigSnapshotId } from "../src/ruleSnapshotId.js";

// 本次 QA 草稿的真实 id（33 字符），正是触发 VARCHAR(40) 溢出的长度。
const DRAFT_ID = "rv-hk-2026-1-qadraft-ead-20261208";
const HASH = createHash("sha1").update(DRAFT_ID).digest("hex").slice(0, 8);

test("草稿版本 id 生成的快照 id 不超过 40 字符", () => {
  assert.equal(DRAFT_ID.length, 33);
  for (const no of [1, 2, 9, 10, 99, 100, 9999, 2147483647]) {
    const id = ruleConfigSnapshotId(DRAFT_ID, no, "A1B2");
    const prefixLength = Math.min(20, 21 - String(no).length);
    assert.ok(id.length <= 40, id + " 长度 " + id.length);
    assert.ok(id.startsWith("SNP-" + DRAFT_ID.slice(0, prefixLength)), id + " 前缀 " + prefixLength);
    assert.ok(id.includes("-" + HASH + "-"), id);
  }
});

test("默认随机后缀也不会超过 40 字符", () => {
  for (let index = 0; index < 200; index += 1) {
    const id = ruleConfigSnapshotId(DRAFT_ID, 1);
    assert.ok(id.length <= 40, id + " 长度 " + id.length);
  }
});

test("同一版本的快照 id 唯一", () => {
  const ids = new Set();
  for (let no = 1; no <= 200; no += 1) ids.add(ruleConfigSnapshotId(DRAFT_ID, no, "A1B2"));
  for (let index = 0; index < 200; index += 1) ids.add(ruleConfigSnapshotId(DRAFT_ID, 1));
  assert.equal(ids.size, 400);
});

test("不同版本 id 用哈希区分", () => {
  const other = "rv-hk-2026-1-qadraft-ead-20261209";
  const left = ruleConfigSnapshotId(DRAFT_ID, 1, "A1B2");
  const right = ruleConfigSnapshotId(other, 1, "A1B2");
  assert.notEqual(left, right);
  assert.ok(left.includes(HASH));
  assert.ok(!right.includes(HASH) || other === DRAFT_ID);
});

test("超过 40 字符直接抛错，不静默截断", () => {
  assert.throws(
    () => ruleConfigSnapshotId(DRAFT_ID, "9".repeat(30), "A1B2"),
    /超过 40 字符/
  );
});
