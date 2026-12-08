import assert from "node:assert/strict";
import test from "node:test";
import {
  createUploadStore,
  duplicateSaveOutcome,
  lineDemoFields,
  requireUpload,
  resolveSaveSource,
  UPLOAD_EXPIRED_MESSAGE
} from "../src/measureGuards.js";

function expired(fn) {
  try {
    fn();
  } catch (error) {
    return error;
  }
  assert.fail("应当抛出上传过期错误");
}

test("上传 ID 不存在时保存明确失败，不回退演示数据", () => {
  const store = createUploadStore(4);
  const error = expired(() => requireUpload(store, "UP-NOT-EXIST"));
  assert.equal(error.status, 400);
  assert.equal(error.code, "UPLOAD_EXPIRED");
  assert.equal(error.message, UPLOAD_EXPIRED_MESSAGE);
  assert.equal(UPLOAD_EXPIRED_MESSAGE, "上传已过期，请重新上传");

  const source = expired(() => resolveSaveSource({ uploadId: "UP-NOT-EXIST", demo: true }, null));
  assert.equal(source.code, "UPLOAD_EXPIRED");
});

test("上传 ID 被缓存淘汰后保存明确失败", () => {
  const store = createUploadStore(4);
  for (let i = 1; i <= 5; i += 1) store.set("UP-" + i, { at: i, pack: { id: i } });
  assert.equal(store.size, 4);
  assert.equal(store.get("UP-1"), undefined);
  const error = expired(() => requireUpload(store, "UP-1"));
  assert.equal(error.code, "UPLOAD_EXPIRED");
  assert.match(error.message, /上传已过期，请重新上传/);
  assert.ok(store.get("UP-5"));
});

test("没有上传文件且没有显式演示开关时保存拒绝", () => {
  const error = expired(() => resolveSaveSource({ name: "B1" }, null));
  assert.equal(error.status, 400);
  assert.equal(error.code, "DEMO_REQUIRES_EXPLICIT_FLAG");
  assert.deepEqual(resolveSaveSource({ demo: true }, null), { source: "demo", demo: true });
  assert.deepEqual(resolveSaveSource({ uploadId: "UP-1" }, { pack: {} }), { source: "upload", demo: false });
});

test("并发重复保存：同一 requestId 只写入一次，后到的一次返回已有批次", () => {
  const store = createUploadStore(4);
  store.set("UP-1", { at: 1, pack: { results: [] } });
  const first = resolveSaveSource({ uploadId: "UP-1", requestId: "REQ-1", name: "B1" }, store.get("UP-1"));
  const second = resolveSaveSource({ uploadId: "UP-1", requestId: "REQ-1", name: "B1" }, store.get("UP-1"));
  assert.equal(first.source, "upload");
  assert.equal(second.source, "upload");
  const duplicate = { request_id: "REQ-1", import_batch_id: "", name: "B1" };
  assert.equal(duplicateSaveOutcome({ requestId: "REQ-1", importBatchId: "", name: "B1", duplicate }).kind, "existing");
  assert.equal(duplicateSaveOutcome({ requestId: "REQ-2", importBatchId: "", name: "B1", duplicate }).kind, "name_taken");
  assert.equal(duplicateSaveOutcome({ requestId: "REQ-2", importBatchId: "", name: "B2", duplicate }).kind, "conflict");
  assert.equal(duplicateSaveOutcome({ requestId: "REQ-2", importBatchId: "", name: "B2", duplicate: null }).kind, "conflict");
});

test("逐笔结果带演示标注，正式数据不带", () => {
  assert.deepEqual(lineDemoFields(true), { demo: true, dataLabel: "演示数据" });
  assert.deepEqual(lineDemoFields(false), { demo: false, dataLabel: "" });
  assert.deepEqual(lineDemoFields(undefined), { demo: false, dataLabel: "" });
});
