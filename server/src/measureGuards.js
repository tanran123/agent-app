export const UPLOAD_EXPIRED_MESSAGE = "上传已过期，请重新上传";

export function uploadExpiredError(message = UPLOAD_EXPIRED_MESSAGE) {
  const error = new Error(message);
  error.status = 400;
  error.code = "UPLOAD_EXPIRED";
  return error;
}

export function demoRequiredError() {
  const error = new Error("请先上传工作簿；如需使用演示数据，请显式开启演示模式");
  error.status = 400;
  error.code = "DEMO_REQUIRES_EXPLICIT_FLAG";
  return error;
}

export function createUploadStore(limit = 4) {
  const items = new Map();
  function evictOldest() {
    if (items.size <= limit) return;
    const oldest = [...items.entries()].sort(
      (a, b) => Number((a[1] && a[1].at) || 0) - Number((b[1] && b[1].at) || 0)
    )[0];
    if (oldest) items.delete(oldest[0]);
  }
  return {
    get(uploadId) {
      return items.get(String(uploadId || ""));
    },
    set(uploadId, item) {
      const id = String(uploadId || "");
      items.set(id, item);
      evictOldest();
      return items.get(id);
    },
    delete(uploadId) {
      return items.delete(String(uploadId || ""));
    },
    clear() {
      items.clear();
    },
    get size() {
      return items.size;
    }
  };
}

export function requireUpload(store, uploadId) {
  const id = String(uploadId || "");
  if (!id) return null;
  const item = store.get(id);
  if (!item) throw uploadExpiredError();
  return item;
}

export function resolveSaveSource(input = {}, uploaded = null) {
  const uploadId = String((input && input.uploadId) || "");
  if (uploadId && !uploaded) throw uploadExpiredError();
  if (uploaded) return { source: "upload", demo: false };
  if (!input || input.demo !== true) throw demoRequiredError();
  return { source: "demo", demo: true };
}

export function duplicateSaveOutcome({ requestId = "", importBatchId = "", name = "", duplicate = null } = {}) {
  if (duplicate && requestId && duplicate.request_id === requestId) return { kind: "existing" };
  if (duplicate && importBatchId && duplicate.import_batch_id === importBatchId) return { kind: "existing" };
  if (duplicate && name && duplicate.name === name) return { kind: "name_taken" };
  return { kind: "conflict" };
}

export function lineDemoFields(demo) {
  return demo === true ? { demo: true, dataLabel: "演示数据" } : { demo: false, dataLabel: "" };
}
